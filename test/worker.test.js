import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { saveRandomLink } from "../src/kv.js";
import { sha512Hex } from "../src/utils.js";
import { MockKV } from "./mock-kv.js";

const TEST_TOKEN = "super-secret-test-token-123";

function createCtx() {
  const pending = [];
  return {
    waitUntil(promise) {
      pending.push(Promise.resolve(promise));
    },
    async flush() {
      await Promise.all(pending);
    },
  };
}

function makeEnv(kv = new MockKV(), overrides = {}) {
  return {
    LINKS: kv,
    API_TOKEN: TEST_TOKEN,
    ...overrides,
  };
}

async function postApi(payload, env, { path = "/api", headers = {} } = {}) {
  const ctx = createCtx();
  const request = new Request(`https://short.example.com${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TEST_TOKEN}`,
      ...headers,
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
  });
  const response = await worker.fetch(request, env, ctx);
  await ctx.flush();
  return response;
}

test("system routes: healthz, favicon, robots, OPTIONS, and homepage", async () => {
  const env = makeEnv();
  const ctx = createCtx();

  const healthResp = await worker.fetch(new Request("https://short.example.com/healthz"), env, ctx);
  assert.equal(healthResp.status, 200);
  assert.deepEqual(await healthResp.json(), { status: "ok" });

  const favResp = await worker.fetch(new Request("https://short.example.com/favicon.ico"), env, ctx);
  assert.equal(favResp.status, 204);

  const robotsResp = await worker.fetch(new Request("https://short.example.com/robots.txt"), env, ctx);
  assert.equal(robotsResp.status, 200);
  assert.match(await robotsResp.text(), /Disallow: \//);

  const optResp = await worker.fetch(
    new Request("https://short.example.com/api", { method: "OPTIONS" }),
    env,
    ctx
  );
  assert.equal(optResp.status, 204);
  assert.equal(optResp.headers.get("Access-Control-Allow-Origin"), "*");

  const homeResp = await worker.fetch(new Request("https://short.example.com/"), env, ctx);
  assert.equal(homeResp.status, 200);
  const homeHtml = await homeResp.text();
  assert.match(homeHtml, /URL Shortener/);
  assert.match(homeHtml, /edit-modal/);
  assert.match(homeHtml, /修改/);
  assert.doesNotMatch(homeHtml, /crazypeace\.github\.io/);
});

test("authentication fails closed without API_TOKEN and supports Bearer, X-API-Key, and body token", async () => {
  const kv = new MockKV();

  // Fail closed when API_TOKEN is missing
  const unconfiguredResp = await postApi(
    { cmd: "qryall" },
    { LINKS: kv },
    { headers: { Authorization: "" } }
  );
  assert.equal(unconfiguredResp.status, 503);

  // Explicit opt-in for unauthenticated mode
  const openResp = await postApi(
    { cmd: "qryall" },
    { LINKS: kv, ALLOW_UNAUTHENTICATED: "true" },
    { headers: { Authorization: "" } }
  );
  assert.equal(openResp.status, 200);

  const env = makeEnv(kv);

  // Missing token -> 401
  const missingResp = await worker.fetch(
    new Request("https://short.example.com/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: "qryall" }),
    }),
    env,
    createCtx()
  );
  assert.equal(missingResp.status, 401);

  // Wrong token -> 401
  const wrongResp = await postApi(
    { cmd: "qryall" },
    env,
    { headers: { Authorization: "Bearer wrong-token" } }
  );
  assert.equal(wrongResp.status, 401);

  // X-API-Key header -> 200
  const xApiKeyResp = await worker.fetch(
    new Request("https://short.example.com/", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": TEST_TOKEN },
      body: JSON.stringify({ cmd: "qryall" }),
    }),
    env,
    createCtx()
  );
  assert.equal(xApiKeyResp.status, 200);

  // Body token -> 200
  const bodyTokenResp = await worker.fetch(
    new Request("https://short.example.com/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cmd: "qryall", token: TEST_TOKEN }),
    }),
    env,
    createCtx()
  );
  assert.equal(bodyTokenResp.status, 200);
});

test("add command: random key (no 'undefined' bug), custom key, validation, overwrite, and error handling", async () => {
  const kv = new MockKV();
  const env = makeEnv(kv);

  // Missing `key` field should generate random key, NOT "undefined"
  const randomResp = await postApi(
    { cmd: "add", url: "https://example.com/path?a=1#frag" },
    env
  );
  assert.equal(randomResp.status, 200);
  const randomData = await randomResp.json();
  assert.equal(randomData.status, 200);
  assert.notEqual(randomData.key, "undefined");
  assert.equal(randomData.key.length, 6);
  assert.equal(await kv.get(randomData.key), "https://example.com/path?a=1#frag");

  // Custom key creation
  const customResp = await postApi(
    { cmd: "add", url: "https://scripts.example.com/init.sh", key: "agent" },
    env
  );
  assert.equal(customResp.status, 200);
  assert.equal((await customResp.json()).key, "agent");

  // Duplicate custom key rejected with 409 when overwrite disabled
  const dupResp = await postApi(
    { cmd: "add", url: "https://other.example.com", key: "agent" },
    env
  );
  assert.equal(dupResp.status, 409);

  // Overwrite allowed when body.overwrite is true
  const overwriteResp = await postApi(
    { cmd: "add", url: "https://scripts.example.com/v2.sh", key: "agent", overwrite: true },
    env
  );
  assert.equal(overwriteResp.status, 200);
  assert.equal(await kv.get("agent"), "https://scripts.example.com/v2.sh");

  // Reject dangerous / invalid URLs and safely JSON-encode quotes
  const badUrlResp = await postApi(
    { cmd: "add", url: 'javascript:alert("xss")' },
    env
  );
  assert.equal(badUrlResp.status, 400);
  assert.match(badUrlResp.headers.get("Content-Type"), /^application\/json/);
  const badUrlData = await badUrlResp.json();
  assert.equal(badUrlData.url, 'javascript:alert("xss")');

  // Reject reserved keys and internal suffixes
  for (const reserved of ["api", "favicon.ico", "healthz", "foo-count"]) {
    const res = await postApi({ cmd: "add", url: "https://example.com", key: reserved }, env);
    assert.equal(res.status, 400, `Expected 400 for reserved key ${reserved}`);
  }

  // Reject self-redirect loop
  const loopResp = await postApi(
    { cmd: "add", url: "https://short.example.com/selfloop", key: "selfloop" },
    env
  );
  assert.equal(loopResp.status, 400);

  // Malformed JSON and unknown cmd return 400 JSON (never fall through)
  const badJsonResp = await postApi("{not-json", env);
  assert.equal(badJsonResp.status, 400);

  const unknownCmdResp = await postApi({ cmd: "noop" }, env);
  assert.equal(unknownCmdResp.status, 400);

  // KV write failure returns 500 JSON cleanly
  kv.failWrites = true;
  const quotaResp = await postApi({ cmd: "add", url: "https://example.com/quota" }, env);
  assert.equal(quotaResp.status, 500);
  assert.equal((await quotaResp.json()).status, 500);
});

test("saveRandomLink handles collisions cleanly and throws after maxRetries", async () => {
  const kv = new MockKV();
  const created = await saveRandomLink(kv, "https://example.com/1", { length: 6, maxRetries: 5 });
  assert.equal(created.length, 6);

  const alwaysCollideKv = {
    async get() {
      return "https://already-taken.example.com";
    },
    async put() {
      throw new Error("Should not put when colliding");
    },
  };
  await assert.rejects(
    () => saveRandomLink(alwaysCollideKv, "https://example.com/2", { length: 6, maxRetries: 3 }),
    /Exhausted random key collision retries/
  );
});

test("qry, qryall pagination, legacy KV format, and del with unique_link cleanup", async () => {
  const kv = new MockKV({
    agent: "https://scripts.example.com/agents-init.sh",
    "agent-count": "42",
  });

  // Add >1005 entries to verify cursor pagination beyond 1000 keys
  for (let i = 0; i < 1005; i++) {
    kv.store.set(`k${String(i).padStart(4, "0")}`, `https://example.com/${i}`);
  }

  const env = makeEnv(kv, { UNIQUE_LINK: "true" });

  // Query legacy entry + count
  const qryResp = await postApi({ cmd: "qry", key: "agent" }, env);
  assert.equal(qryResp.status, 200);
  assert.deepEqual(await qryResp.json(), {
    status: 200,
    error: "",
    key: "agent",
    url: "https://scripts.example.com/agents-init.sh",
    count: 42,
  });

  // List all across pagination pages, excluding `-count`
  const allResp = await postApi({ cmd: "qryall" }, env);
  assert.equal(allResp.status, 200);
  const allData = await allResp.json();
  assert.equal(allData.kvlist.length, 1006);
  assert.ok(!allData.kvlist.some((item) => item.key.endsWith("-count")));

  // Unique link deduplication + cleanup on del
  const u1 = await postApi({ cmd: "add", url: "https://unique.example.com/item" }, env);
  const u1Data = await u1.json();
  const u2 = await postApi({ cmd: "add", url: "https://unique.example.com/item" }, env);
  const u2Data = await u2.json();
  assert.equal(u1Data.key, u2Data.key);

  const hash = await sha512Hex("https://unique.example.com/item");
  assert.equal(await kv.get(`__hash__:${hash}`), u1Data.key);

  const delResp = await postApi({ cmd: "del", key: u1Data.key }, env);
  assert.equal(delResp.status, 200);
  assert.equal(await kv.get(u1Data.key), null);
  assert.equal(await kv.get(`__hash__:${hash}`), null);

  // Re-adding after del should create a fresh valid key
  const u3 = await postApi({ cmd: "add", url: "https://unique.example.com/item" }, env);
  const u3Data = await u3.json();
  assert.equal(u3Data.status, 200);
  assert.equal(await kv.get(u3Data.key), "https://unique.example.com/item");
});

test("redirect behavior: query merging, async visit count resilience, HEAD safety, snapchat mode, and XSS-safe result page", async () => {
  const kv = new MockKV({
    docs: "https://example.com/docs?lang=zh",
    "docs-count": "5",
    xss: 'https://example.com/?q="><script>alert(1)</script>',
  });

  const env = makeEnv(kv);

  // HEAD request must redirect without incrementing visit count
  const headCtx = createCtx();
  const headResp = await worker.fetch(
    new Request("https://short.example.com/docs", { method: "HEAD" }),
    env,
    headCtx
  );
  await headCtx.flush();
  assert.equal(headResp.status, 302);
  assert.equal(await kv.get("docs-count"), "5");

  // GET request merges query params safely without `??` and increments count via waitUntil
  const getCtx = createCtx();
  const getResp = await worker.fetch(
    new Request("https://short.example.com/docs?tab=api&v=2"),
    env,
    getCtx
  );
  await getCtx.flush();
  assert.equal(getResp.status, 302);
  assert.equal(getResp.headers.get("Cache-Control"), "no-store");
  assert.equal(getResp.headers.get("Location"), "https://example.com/docs?lang=zh&tab=api&v=2");
  assert.equal(await kv.get("docs-count"), "6");

  // Redirect must still succeed when KV writes fail (e.g. daily write quota exhausted)
  kv.failWrites = true;
  const quotaCtx = createCtx();
  const quotaRedirect = await worker.fetch(
    new Request("https://short.example.com/docs"),
    env,
    quotaCtx
  );
  await quotaCtx.flush();
  assert.equal(quotaRedirect.status, 302);
  kv.failWrites = false;

  // result_page escapes HTML properly
  const resultResp = await worker.fetch(
    new Request("https://short.example.com/xss"),
    makeEnv(kv, { RESULT_PAGE: "true", VISIT_COUNT: "false" }),
    createCtx()
  );
  assert.equal(resultResp.status, 200);
  const resultHtml = await resultResp.text();
  assert.doesNotMatch(resultHtml, /<script>alert\(1\)<\/script>/);
  assert.match(resultHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  // snapchat_mode deletes on first GET, not on HEAD
  const snapKv = new MockKV({ once: "https://example.com/secret" });
  const snapEnv = makeEnv(snapKv, { SNAPCHAT_MODE: "true" });

  const snapHead = await worker.fetch(
    new Request("https://short.example.com/once", { method: "HEAD" }),
    snapEnv,
    createCtx()
  );
  assert.equal(snapHead.status, 302);
  assert.equal(await snapKv.get("once"), "https://example.com/secret");

  const snapGet1 = await worker.fetch(
    new Request("https://short.example.com/once"),
    snapEnv,
    createCtx()
  );
  assert.equal(snapGet1.status, 302);

  const snapGet2 = await worker.fetch(
    new Request("https://short.example.com/once"),
    snapEnv,
    createCtx()
  );
  assert.equal(snapGet2.status, 404);

  // Malformed percent encoding -> 400; multi-segment -> 404
  const badPathResp = await worker.fetch(
    new Request("https://short.example.com/%E0%A4%A"),
    env,
    createCtx()
  );
  assert.equal(badPathResp.status, 400);

  const multiSegResp = await worker.fetch(
    new Request("https://short.example.com/a/b"),
    env,
    createCtx()
  );
  assert.equal(multiSegResp.status, 404);
});

test("update command: updates URL in place, renames key while preserving count, updates unique_link index, and validates inputs", async () => {
  const kv = new MockKV();
  const env = makeEnv(kv, { UNIQUE_LINK: "true" });

  // Seed link with visit count
  await postApi({ cmd: "add", key: "oldkey", url: "https://example.com/v1" }, env);
  await kv.put("oldkey-count", "15");
  const v1Hash = await sha512Hex("https://example.com/v1");
  assert.equal(await kv.get(`__hash__:${v1Hash}`), "oldkey");

  // 1. In-place URL update preserves count and rotates unique_link index
  const inPlaceResp = await postApi(
    { cmd: "update", key: "oldkey", url: "https://example.com/v2" },
    env
  );
  assert.equal(inPlaceResp.status, 200);
  assert.deepEqual(await inPlaceResp.json(), {
    status: 200,
    key: "oldkey",
    old_key: "oldkey",
    url: "https://example.com/v2",
    error: "",
  });
  assert.equal(await kv.get("oldkey"), "https://example.com/v2");
  assert.equal(await kv.get("oldkey-count"), "15");
  assert.equal(await kv.get(`__hash__:${v1Hash}`), null);
  const v2Hash = await sha512Hex("https://example.com/v2");
  assert.equal(await kv.get(`__hash__:${v2Hash}`), "oldkey");

  // 2. Rename key migrates count and removes old key
  const renameResp = await postApi(
    { cmd: "update", key: "oldkey", new_key: "newkey", url: "https://example.com/v3" },
    env
  );
  assert.equal(renameResp.status, 200);
  assert.deepEqual(await renameResp.json(), {
    status: 200,
    key: "newkey",
    old_key: "oldkey",
    url: "https://example.com/v3",
    error: "",
  });
  assert.equal(await kv.get("oldkey"), null);
  assert.equal(await kv.get("oldkey-count"), null);
  assert.equal(await kv.get("newkey"), "https://example.com/v3");
  assert.equal(await kv.get("newkey-count"), "15");
  const v3Hash = await sha512Hex("https://example.com/v3");
  assert.equal(await kv.get(`__hash__:${v2Hash}`), null);
  assert.equal(await kv.get(`__hash__:${v3Hash}`), "newkey");

  // 3. Non-existent source key -> 404
  const missingResp = await postApi(
    { cmd: "update", key: "does-not-exist", url: "https://example.com/x" },
    env
  );
  assert.equal(missingResp.status, 404);

  // 4. Rename onto existing key -> 409 unless overwrite: true
  await postApi({ cmd: "add", key: "taken", url: "https://example.com/taken" }, env);
  const conflictResp = await postApi(
    { cmd: "update", key: "newkey", new_key: "taken", url: "https://example.com/v4" },
    env
  );
  assert.equal(conflictResp.status, 409);

  const overwriteRenameResp = await postApi(
    { cmd: "update", key: "newkey", new_key: "taken", url: "https://example.com/v4", overwrite: true },
    env
  );
  assert.equal(overwriteRenameResp.status, 200);
  assert.equal(await kv.get("taken"), "https://example.com/v4");
  assert.equal(await kv.get("taken-count"), "15");
  assert.equal(await kv.get("newkey"), null);

  // 5. Validation guards: invalid URL, reserved new_key, self-redirect loop
  const badUrlResp = await postApi(
    { cmd: "update", key: "taken", url: "ftp://example.com/file" },
    env
  );
  assert.equal(badUrlResp.status, 400);

  const reservedResp = await postApi(
    { cmd: "update", key: "taken", new_key: "api", url: "https://example.com/ok" },
    env
  );
  assert.equal(reservedResp.status, 400);

  const loopResp = await postApi(
    { cmd: "update", key: "taken", new_key: "loopme", url: "https://short.example.com/loopme" },
    env
  );
  assert.equal(loopResp.status, 400);
});
