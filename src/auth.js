async function sha256Bytes(text) {
  const encoded = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(digest);
}

/**
 * Constant-time string comparison via fixed-length SHA-256 digests.
 * Uses crypto.subtle.timingSafeEqual on Cloudflare Workers and falls back
 * to constant-time XOR in runtimes (like Node 24) where it is absent.
 */
export async function timingSafeEqualString(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);

  if (typeof crypto?.subtle?.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(hashA, hashB);
  }

  let diff = 0;
  for (let i = 0; i < hashA.length; i++) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

export function extractToken(request, body = null) {
  const authHeader = request.headers.get("Authorization");
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim() !== "") {
      return match[1].trim();
    }
  }

  const apiKeyHeader = request.headers.get("X-API-Key");
  if (typeof apiKeyHeader === "string" && apiKeyHeader.trim() !== "") {
    return apiKeyHeader.trim();
  }

  if (body && typeof body === "object") {
    if (typeof body.token === "string" && body.token.trim() !== "") {
      return body.token.trim();
    }
    if (typeof body.password === "string" && body.password.trim() !== "") {
      return body.password.trim();
    }
  }

  return null;
}

/**
 * Authenticates an API request against env.API_TOKEN.
 * Fails closed (503) if API_TOKEN is unset unless allowUnauthenticated is true.
 */
export async function authenticateRequest(request, env, config, body = null) {
  const expectedToken =
    typeof env?.API_TOKEN === "string" ? env.API_TOKEN.trim() : "";

  if (expectedToken === "") {
    if (config.allowUnauthenticated) {
      return { ok: true };
    }
    return {
      ok: false,
      status: 503,
      error: "Server misconfigured: API_TOKEN secret is not set.",
    };
  }

  const provided = extractToken(request, body);
  if (!provided) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized: Missing API token.",
    };
  }

  const matched = await timingSafeEqualString(provided, expectedToken);
  if (!matched) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized: Invalid API token.",
    };
  }

  return { ok: true };
}
