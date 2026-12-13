import { handleApiRequest } from "./api.js";
import { parseConfig } from "./config.js";
import { handleRedirect } from "./redirect.js";
import { renderIndexPage } from "./ui.js";
import { corsHeaders, htmlResponse, jsonResponse } from "./utils.js";

export default {
  async fetch(request, env, ctx) {
    const config = parseConfig(env);

    try {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(config),
        });
      }

      const url = new URL(request.url);

      if (request.method === "POST" && (url.pathname === "/" || url.pathname === "/api")) {
        return await handleApiRequest(request, env, config);
      }

      if (request.method === "GET" || request.method === "HEAD") {
        if (url.pathname === "/") {
          return htmlResponse(renderIndexPage(config), 200, {
            "Cache-Control": "no-store",
          });
        }
        return await handleRedirect(request, env, ctx, config);
      }

      return jsonResponse({ status: 405, error: "Method Not Allowed" }, 405, config);
    } catch (error) {
      console.error("Unhandled worker error:", error);
      return jsonResponse({ status: 500, error: "Internal Server Error" }, 500, config);
    }
  },
};
