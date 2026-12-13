const ALLOWED_REDIRECT_STATUSES = new Set([301, 302, 307, 308]);

function parseBool(value, defaultValue) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value !== "string") {
    return defaultValue;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false;
  }
  return defaultValue;
}

function parseIntClamped(value, defaultValue, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return defaultValue;
  }
  return Math.min(max, Math.max(min, parsed));
}

function parseRedirectStatus(value) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return ALLOWED_REDIRECT_STATUSES.has(parsed) ? parsed : 302;
}

/**
 * Parses Cloudflare Worker environment variables into runtime config.
 * @param {Record<string, unknown>} env
 */
export function parseConfig(env = {}) {
  const corsOrigin =
    typeof env.CORS_ORIGIN === "string" && env.CORS_ORIGIN.trim() !== ""
      ? env.CORS_ORIGIN.trim()
      : "*";

  return {
    resultPage: parseBool(env.RESULT_PAGE, false),
    cors: parseBool(env.CORS, true),
    corsOrigin,
    uniqueLink: parseBool(env.UNIQUE_LINK, false),
    customLink: parseBool(env.CUSTOM_LINK, true),
    overwriteKv: parseBool(env.OVERWRITE_KV, false),
    snapchatMode: parseBool(env.SNAPCHAT_MODE, false),
    visitCount: parseBool(env.VISIT_COUNT, true),
    loadKv: parseBool(env.LOAD_KV, true),
    randomKeyLength: parseIntClamped(env.RANDOM_KEY_LENGTH, 6, 4, 32),
    redirectStatus: parseRedirectStatus(env.REDIRECT_STATUS),
    allowUnauthenticated: parseBool(env.ALLOW_UNAUTHENTICATED, false),
  };
}
