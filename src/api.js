import { authenticateRequest } from "./auth.js";
import {
  deleteLink,
  findUniqueLinkKey,
  getLink,
  getVisitCount,
  listAllLinks,
  putLink,
  putUniqueLinkIndex,
  saveRandomLink,
  updateLink,
} from "./kv.js";
import {
  isInternalKey,
  isValidHttpUrl,
  jsonResponse,
  parseSingleSegmentPath,
  validateCustomKey,
} from "./utils.js";

function isSelfRedirect(requestUrl, targetUrl, key) {
  try {
    const reqOrigin = new URL(requestUrl).origin;
    const target = new URL(targetUrl);
    if (target.origin !== reqOrigin) {
      return false;
    }
    const parsed = parseSingleSegmentPath(target.pathname);
    return !parsed.empty && !parsed.multiSegment && !parsed.invalidEncoding && parsed.key === key;
  } catch {
    return false;
  }
}

function normalizeManualKey(rawKey) {
  if (typeof rawKey !== "string" || rawKey.trim() === "") {
    return { valid: false, error: "Error: Key is required." };
  }
  const key = rawKey.trim();
  if (isInternalKey(key)) {
    return { valid: false, error: "Error: Key uses a reserved internal format." };
  }
  return { valid: true, key };
}

async function handleAdd(body, request, env, config) {
  const rawUrl = body.url;
  if (!isValidHttpUrl(rawUrl)) {
    return jsonResponse(
      {
        status: 400,
        url: typeof rawUrl === "string" ? rawUrl : "",
        error: "Error: Url illegal.",
      },
      400,
      config
    );
  }

  const normalizedUrl = rawUrl.trim();
  const hasCustomKey = typeof body.key === "string" && body.key.trim() !== "";

  try {
    let createdKey;

    if (hasCustomKey) {
      if (!config.customLink) {
        return jsonResponse(
          { status: 403, error: "Error: Custom key is disabled." },
          403,
          config
        );
      }

      const keyCheck = validateCustomKey(body.key);
      if (!keyCheck.valid) {
        return jsonResponse(
          { status: 400, key: body.key.trim(), error: keyCheck.error },
          400,
          config
        );
      }

      const customKey = keyCheck.key;
      if (isSelfRedirect(request.url, normalizedUrl, customKey)) {
        return jsonResponse(
          { status: 400, key: customKey, error: "Error: Self-redirect loop is not allowed." },
          400,
          config
        );
      }

      const existing = await getLink(env.LINKS, customKey);
      const allowOverwrite = config.overwriteKv || body.overwrite === true;
      if (existing !== null && !allowOverwrite) {
        return jsonResponse(
          { status: 409, key: customKey, error: "Error: Specific key existed." },
          409,
          config
        );
      }

      await putLink(env.LINKS, customKey, normalizedUrl);
      if (config.uniqueLink) {
        await putUniqueLinkIndex(env.LINKS, normalizedUrl, customKey);
      }
      createdKey = customKey;
    } else if (config.uniqueLink) {
      const existingKey = await findUniqueLinkKey(env.LINKS, normalizedUrl);
      if (existingKey) {
        createdKey = existingKey;
      } else {
        createdKey = await saveRandomLink(env.LINKS, normalizedUrl, {
          length: config.randomKeyLength,
        });
        await putUniqueLinkIndex(env.LINKS, normalizedUrl, createdKey);
      }
    } else {
      createdKey = await saveRandomLink(env.LINKS, normalizedUrl, {
        length: config.randomKeyLength,
      });
    }

    return jsonResponse(
      { status: 200, key: createdKey, url: normalizedUrl, error: "" },
      200,
      config
    );
  } catch (error) {
    console.error("KV write error during add:", error);
    return jsonResponse(
      { status: 500, key: "", error: "Error: Failed to write to KV." },
      500,
      config
    );
  }
}

async function handleUpdate(body, request, env, config) {
  const keyCheck = normalizeManualKey(body.key);
  if (!keyCheck.valid) {
    return jsonResponse({ status: 400, error: keyCheck.error }, 400, config);
  }

  const rawUrl = body.url;
  if (!isValidHttpUrl(rawUrl)) {
    return jsonResponse(
      {
        status: 400,
        url: typeof rawUrl === "string" ? rawUrl : "",
        error: "Error: Url illegal.",
      },
      400,
      config
    );
  }

  const oldKey = keyCheck.key;
  const normalizedUrl = rawUrl.trim();
  const rawNewKey = typeof body.new_key === "string" ? body.new_key.trim() : "";

  let targetKey = oldKey;
  if (rawNewKey !== "" && rawNewKey !== oldKey) {
    if (!config.customLink) {
      return jsonResponse(
        { status: 403, error: "Error: Custom key is disabled." },
        403,
        config
      );
    }
    const newKeyCheck = validateCustomKey(rawNewKey);
    if (!newKeyCheck.valid) {
      return jsonResponse(
        { status: 400, key: rawNewKey, error: newKeyCheck.error },
        400,
        config
      );
    }
    targetKey = newKeyCheck.key;
  }

  if (isSelfRedirect(request.url, normalizedUrl, targetKey)) {
    return jsonResponse(
      { status: 400, key: targetKey, error: "Error: Self-redirect loop is not allowed." },
      400,
      config
    );
  }

  try {
    const oldUrl = await getLink(env.LINKS, oldKey);
    if (oldUrl === null) {
      return jsonResponse(
        { status: 404, key: oldKey, error: "Error: Key not exist." },
        404,
        config
      );
    }

    if (targetKey !== oldKey) {
      const existingTarget = await getLink(env.LINKS, targetKey);
      const allowOverwrite = config.overwriteKv || body.overwrite === true;
      if (existingTarget !== null && !allowOverwrite) {
        return jsonResponse(
          { status: 409, key: targetKey, error: "Error: Specific key existed." },
          409,
          config
        );
      }
    }

    await updateLink(env.LINKS, {
      oldKey,
      newKey: targetKey,
      oldUrl,
      newUrl: normalizedUrl,
      preserveCount: config.visitCount,
      uniqueLink: config.uniqueLink,
    });

    return jsonResponse(
      { status: 200, key: targetKey, old_key: oldKey, url: normalizedUrl, error: "" },
      200,
      config
    );
  } catch (error) {
    console.error("KV update error during update:", error);
    return jsonResponse(
      { status: 500, key: oldKey, error: "Error: Failed to update KV." },
      500,
      config
    );
  }
}

async function handleDel(body, env, config) {
  const keyCheck = normalizeManualKey(body.key);
  if (!keyCheck.valid) {
    return jsonResponse({ status: 400, error: keyCheck.error }, 400, config);
  }

  try {
    await deleteLink(env.LINKS, keyCheck.key, {
      deleteCount: config.visitCount,
      uniqueLink: config.uniqueLink,
    });
    return jsonResponse({ status: 200, key: keyCheck.key, error: "" }, 200, config);
  } catch (error) {
    console.error("KV delete error during del:", error);
    return jsonResponse(
      { status: 500, key: keyCheck.key, error: "Error: Failed to delete from KV." },
      500,
      config
    );
  }
}

async function handleQry(body, env, config) {
  const keyCheck = normalizeManualKey(body.key);
  if (!keyCheck.valid) {
    return jsonResponse({ status: 400, error: keyCheck.error }, 400, config);
  }

  try {
    const value = await getLink(env.LINKS, keyCheck.key);
    if (value === null) {
      return jsonResponse(
        { status: 404, key: keyCheck.key, error: "Error: Key not exist." },
        404,
        config
      );
    }

    const payload = {
      status: 200,
      error: "",
      key: keyCheck.key,
      url: value,
    };

    if (config.visitCount) {
      payload.count = await getVisitCount(env.LINKS, keyCheck.key);
    }

    return jsonResponse(payload, 200, config);
  } catch (error) {
    console.error("KV read error during qry:", error);
    return jsonResponse(
      { status: 500, key: keyCheck.key, error: "Error: Failed to query KV." },
      500,
      config
    );
  }
}

async function handleQryAll(env, config) {
  if (!config.loadKv) {
    return jsonResponse(
      { status: 403, error: "Error: Config.load_kv false." },
      403,
      config
    );
  }

  try {
    const kvlist = await listAllLinks(env.LINKS, { includeCount: config.visitCount });
    return jsonResponse({ status: 200, error: "", kvlist }, 200, config);
  } catch (error) {
    console.error("KV list error during qryall:", error);
    return jsonResponse(
      { status: 500, error: "Error: Load keyList failed." },
      500,
      config
    );
  }
}

export async function handleApiRequest(request, env, config) {
  if (!env?.LINKS) {
    return jsonResponse(
      { status: 500, error: "Server misconfigured: LINKS KV namespace is not bound." },
      500,
      config
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ status: 400, error: "Error: Invalid JSON body." }, 400, config);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(
      { status: 400, error: "Error: Request body must be a JSON object." },
      400,
      config
    );
  }

  const auth = await authenticateRequest(request, env, config, body);
  if (!auth.ok) {
    return jsonResponse({ status: auth.status, error: auth.error }, auth.status, config);
  }

  switch (body.cmd) {
    case "add":
      return handleAdd(body, request, env, config);
    case "update":
      return handleUpdate(body, request, env, config);
    case "del":
      return handleDel(body, env, config);
    case "qry":
      return handleQry(body, env, config);
    case "qryall":
      return handleQryAll(env, config);
    default:
      return jsonResponse(
        { status: 400, error: "Error: Unsupported cmd. Expected add, update, del, qry, or qryall." },
        400,
        config
      );
  }
}
