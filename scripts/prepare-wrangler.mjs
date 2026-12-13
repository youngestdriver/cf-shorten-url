import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PLACEHOLDER = "REPLACE_WITH_YOUR_KV_NAMESPACE_ID";
const KV_ID_RE = /^[0-9a-f]{32}$/i;

/**
 * Injects LINKS_KV_ID into wrangler.toml during CI/Cloudflare Builds if the placeholder is present.
 * @param {string} configPath
 * @param {Record<string, string | undefined>} env
 */
export function prepareWranglerConfig(configPath, env = process.env) {
  const raw = fs.readFileSync(configPath, "utf8");
  if (!raw.includes(PLACEHOLDER)) {
    return { changed: false, message: "wrangler.toml already contains a configured KV namespace ID." };
  }

  const kvId = typeof env.LINKS_KV_ID === "string" ? env.LINKS_KV_ID.trim() : "";
  if (!KV_ID_RE.test(kvId)) {
    throw new Error(
      [
        "Missing or invalid LINKS_KV_ID environment variable.",
        "LINKS_KV_ID must be the 32-character hex KV Namespace ID",
        "(found in Cloudflare Dashboard -> Storage & Databases -> Workers KV -> <namespace> -> ID, NOT the display name).",
      ].join(" ")
    );
  }

  const updated = raw.replaceAll(PLACEHOLDER, kvId);
  fs.writeFileSync(configPath, updated, "utf8");
  const masked = `${kvId.slice(0, 4)}...${kvId.slice(-4)}`;
  return { changed: true, message: `Injected LINKS_KV_ID (${masked}) into ${path.basename(configPath)}.` };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const targetPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "wrangler.toml");

  try {
    const result = prepareWranglerConfig(targetPath, process.env);
    console.log(result.message);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}
