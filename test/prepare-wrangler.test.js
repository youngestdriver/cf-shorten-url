import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepareWranglerConfig } from "../scripts/prepare-wrangler.mjs";

const SAMPLE_TOML = `name = "url"
main = "src/index.js"
compatibility_date = "2026-01-01"
keep_vars = true

[[kv_namespaces]]
binding = "LINKS"
id = "REPLACE_WITH_YOUR_KV_NAMESPACE_ID"
`;

test("prepareWranglerConfig replaces placeholder with valid 32-char hex LINKS_KV_ID", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-shorten-url-"));
  const filePath = path.join(tmpDir, "wrangler.toml");
  fs.writeFileSync(filePath, SAMPLE_TOML, "utf8");

  try {
    const validId = "0123456789abcdef0123456789abcdef";
    const result = prepareWranglerConfig(filePath, { LINKS_KV_ID: validId });
    assert.equal(result.changed, true);
    const updated = fs.readFileSync(filePath, "utf8");
    assert.ok(updated.includes(`id = "${validId}"`));
    assert.ok(!updated.includes("REPLACE_WITH_YOUR_KV_NAMESPACE_ID"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("prepareWranglerConfig throws on missing or non-hex LINKS_KV_ID", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-shorten-url-"));
  const filePath = path.join(tmpDir, "wrangler.toml");
  fs.writeFileSync(filePath, SAMPLE_TOML, "utf8");

  try {
    assert.throws(
      () => prepareWranglerConfig(filePath, {}),
      /32-character hex KV Namespace ID/
    );
    assert.throws(
      () => prepareWranglerConfig(filePath, { LINKS_KV_ID: "urlsrv" }),
      /32-character hex KV Namespace ID/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("prepareWranglerConfig no-ops when wrangler.toml already has a real ID", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-shorten-url-"));
  const filePath = path.join(tmpDir, "wrangler.toml");
  const configuredToml = SAMPLE_TOML.replace(
    "REPLACE_WITH_YOUR_KV_NAMESPACE_ID",
    "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  );
  fs.writeFileSync(filePath, configuredToml, "utf8");

  try {
    const result = prepareWranglerConfig(filePath, {});
    assert.equal(result.changed, false);
    assert.equal(fs.readFileSync(filePath, "utf8"), configuredToml);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
