export const KEY_ALPHABET = "ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678";
export const RESERVED_KEYS = new Set(["api", "favicon.ico", "robots.txt", "health", "healthz"]);
export const LEGACY_SHA512_RE = /^[0-9a-f]{128}$/;
export const HASH_PREFIX = "__hash__:";
export const COUNT_SUFFIX = "-count";

const CUSTOM_KEY_RE = /^[A-Za-z0-9._~-]+$/;
const MAX_URL_LENGTH = 8192;
const MAX_KEY_LENGTH = 128;

export function corsHeaders(config) {
  if (!config?.cors) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": config.corsOrigin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
    "Access-Control-Max-Age": "86400",
  };
}

export function jsonResponse(payload, status = 200, config = null) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(config),
    },
  });
}

export function htmlResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      ...extraHeaders,
    },
  });
}

export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function isValidHttpUrl(value) {
  if (typeof value !== "string") {
    return false;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LENGTH) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isInternalKey(name) {
  if (typeof name !== "string") {
    return false;
  }
  return (
    name.endsWith(COUNT_SUFFIX) ||
    name.startsWith(HASH_PREFIX) ||
    LEGACY_SHA512_RE.test(name)
  );
}

export function validateCustomKey(rawKey) {
  if (typeof rawKey !== "string") {
    return { valid: false, error: "Error: Key must be a string." };
  }
  const key = rawKey.trim();
  if (key.length === 0 || key.length > MAX_KEY_LENGTH) {
    return { valid: false, error: "Error: Key length must be between 1 and 128 characters." };
  }
  if (!CUSTOM_KEY_RE.test(key)) {
    return { valid: false, error: "Error: Key contains unsupported characters." };
  }
  if (RESERVED_KEYS.has(key.toLowerCase())) {
    return { valid: false, error: "Error: Key is reserved." };
  }
  if (isInternalKey(key)) {
    return { valid: false, error: "Error: Key uses a reserved internal format." };
  }
  return { valid: true, key };
}

/**
 * Generates an unbiased random short key using Web Crypto.
 * @param {number} length
 */
export function generateRandomKey(length = 6) {
  const alphabetLen = KEY_ALPHABET.length;
  const maxUnbiased = Math.floor(0x100000000 / alphabetLen) * alphabetLen;
  let result = "";
  const buf = new Uint32Array(1);

  while (result.length < length) {
    crypto.getRandomValues(buf);
    const val = buf[0];
    if (val < maxUnbiased) {
      result += KEY_ALPHABET[val % alphabetLen];
    }
  }
  return result;
}

export async function sha512Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-512", bytes);
  const hashArray = Array.from(new Uint8Array(digest));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Safely appends incoming query parameters onto an existing target URL.
 * @param {string} targetUrl
 * @param {string} incomingSearch
 */
export function mergeUrlParams(targetUrl, incomingSearch) {
  if (!incomingSearch || incomingSearch === "?") {
    return targetUrl;
  }
  const url = new URL(targetUrl);
  const extra = new URLSearchParams(incomingSearch);
  for (const [key, value] of extra.entries()) {
    url.searchParams.append(key, value);
  }
  return url.toString();
}

/**
 * Parses `/<key>` or `/<key>/` into a single decoded key segment.
 * @param {string} pathname
 */
export function parseSingleSegmentPath(pathname) {
  const trimmed = pathname.replace(/^\/+/, "").replace(/\/$/, "");
  if (trimmed === "") {
    return { empty: true };
  }
  if (trimmed.includes("/")) {
    return { multiSegment: true };
  }
  try {
    return { key: decodeURIComponent(trimmed) };
  } catch {
    return { invalidEncoding: true };
  }
}
