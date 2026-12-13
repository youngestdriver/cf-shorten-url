import { deleteLink, getLink, incrementVisitCount } from "./kv.js";
import { render404Page, renderResultPage } from "./ui.js";
import {
  htmlResponse,
  isInternalKey,
  jsonResponse,
  mergeUrlParams,
  parseSingleSegmentPath,
} from "./utils.js";

function scheduleBackground(ctx, promise) {
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(promise);
  } else {
    promise.catch(() => {});
  }
}

export async function handleRedirect(request, env, ctx, config) {
  const requestUrl = new URL(request.url);

  if (requestUrl.pathname === "/healthz" || requestUrl.pathname === "/health") {
    return jsonResponse({ status: "ok" }, 200, config);
  }
  if (requestUrl.pathname === "/favicon.ico") {
    return new Response(null, { status: 204 });
  }
  if (requestUrl.pathname === "/robots.txt") {
    return new Response("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const parsed = parseSingleSegmentPath(requestUrl.pathname);
  if (parsed.invalidEncoding) {
    return new Response("Bad Request: Malformed URL encoding.", { status: 400 });
  }
  if (parsed.empty || parsed.multiSegment || isInternalKey(parsed.key)) {
    return htmlResponse(render404Page(), 404);
  }

  if (!env?.LINKS) {
    return jsonResponse(
      { status: 500, error: "Server misconfigured: LINKS KV namespace is not bound." },
      500,
      config
    );
  }

  const key = parsed.key;
  const targetUrl = await getLink(env.LINKS, key);
  if (targetUrl === null) {
    return htmlResponse(render404Page(), 404);
  }

  // Only actual GET visits trigger visit counting or one-time link deletion (skip HEAD probes).
  if (request.method === "GET") {
    if (config.visitCount && !config.snapchatMode) {
      scheduleBackground(ctx, incrementVisitCount(env.LINKS, key));
    }

    if (config.snapchatMode) {
      try {
        await deleteLink(env.LINKS, key, {
          deleteCount: config.visitCount,
          uniqueLink: config.uniqueLink,
          existingUrl: targetUrl,
        });
      } catch (error) {
        console.error(`Failed to delete snapchat-mode key "${key}":`, error);
      }
    }
  }

  let finalUrl;
  try {
    finalUrl = mergeUrlParams(targetUrl, requestUrl.search);
  } catch {
    return htmlResponse(render404Page(), 404);
  }

  if (config.resultPage) {
    return htmlResponse(renderResultPage(finalUrl), 200, { "Cache-Control": "no-store" });
  }

  return new Response(null, {
    status: config.redirectStatus,
    headers: {
      Location: finalUrl,
      "Cache-Control": "no-store",
    },
  });
}
