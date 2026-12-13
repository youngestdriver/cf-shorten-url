import {
  COUNT_SUFFIX,
  HASH_PREFIX,
  generateRandomKey,
  isInternalKey,
  sha512Hex,
} from "./utils.js";

export async function getLink(kv, key) {
  return kv.get(key);
}

export async function putLink(kv, key, url) {
  return kv.put(key, url);
}

export async function getVisitCount(kv, key) {
  const raw = await kv.get(`${key}${COUNT_SUFFIX}`);
  if (raw === null) {
    return 0;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * Increments the visit counter for a short link without throwing on KV write failure
 * (e.g. Cloudflare free-tier daily KV write quota exceeded).
 */
export async function incrementVisitCount(kv, key) {
  try {
    const current = await getVisitCount(kv, key);
    await kv.put(`${key}${COUNT_SUFFIX}`, String(current + 1));
  } catch (error) {
    console.error(`Failed to increment visit count for key "${key}":`, error);
  }
}

export async function findUniqueLinkKey(kv, url) {
  const hash = await sha512Hex(url);
  const candidates = [`${HASH_PREFIX}${hash}`, hash];

  for (const indexKey of candidates) {
    const mappedKey = await kv.get(indexKey);
    if (!mappedKey) {
      continue;
    }
    const existingTarget = await kv.get(mappedKey);
    if (existingTarget === url) {
      return mappedKey;
    }
    // Self-heal stale hash index if the underlying short link was removed or overwritten.
    await kv.delete(indexKey).catch(() => {});
  }

  return null;
}

export async function putUniqueLinkIndex(kv, url, key) {
  const hash = await sha512Hex(url);
  await kv.put(`${HASH_PREFIX}${hash}`, key);
}

export async function saveRandomLink(kv, url, { length = 6, maxRetries = 10 } = {}) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const candidate = generateRandomKey(length);
    const existing = await kv.get(candidate);
    if (existing === null) {
      await kv.put(candidate, url);
      return candidate;
    }
  }
  throw new Error("Exhausted random key collision retries.");
}

export async function deleteLink(
  kv,
  key,
  { deleteCount = true, uniqueLink = false, existingUrl = null } = {}
) {
  let targetUrl = existingUrl;
  if (uniqueLink && targetUrl === null) {
    targetUrl = await kv.get(key);
  }

  if (uniqueLink && typeof targetUrl === "string" && targetUrl !== "") {
    const hash = await sha512Hex(targetUrl);
    for (const indexKey of [`${HASH_PREFIX}${hash}`, hash]) {
      const mapped = await kv.get(indexKey);
      if (mapped === key) {
        await kv.delete(indexKey);
      }
    }
  }

  await kv.delete(key);

  if (deleteCount) {
    await kv.delete(`${key}${COUNT_SUFFIX}`);
  }
}

export async function updateLink(
  kv,
  { oldKey, newKey, oldUrl, newUrl, preserveCount = true, uniqueLink = false }
) {
  await kv.put(newKey, newUrl);

  if (uniqueLink) {
    if (typeof oldUrl === "string" && oldUrl !== "" && (oldUrl !== newUrl || oldKey !== newKey)) {
      const oldHash = await sha512Hex(oldUrl);
      for (const indexKey of [`${HASH_PREFIX}${oldHash}`, oldHash]) {
        const mapped = await kv.get(indexKey);
        if (mapped === oldKey) {
          await kv.delete(indexKey);
        }
      }
    }
    await putUniqueLinkIndex(kv, newUrl, newKey);
  }

  if (newKey !== oldKey) {
    if (preserveCount) {
      const oldCountKey = `${oldKey}${COUNT_SUFFIX}`;
      const existingCount = await kv.get(oldCountKey);
      if (existingCount !== null) {
        await kv.put(`${newKey}${COUNT_SUFFIX}`, existingCount);
        await kv.delete(oldCountKey);
      }
    }
    await kv.delete(oldKey);
  }
}

async function mapConcurrent(items, concurrency, mapper) {
  const results = new Array(items.length);
  for (let i = 0; i < items.length; i += concurrency) {
    const slice = items.slice(i, i + concurrency);
    const mapped = await Promise.all(slice.map(mapper));
    for (let j = 0; j < mapped.length; j++) {
      results[i + j] = mapped[j];
    }
  }
  return results;
}

/**
 * Lists all short links across paginated KV results, skipping internal keys.
 */
export async function listAllLinks(kv, { includeCount = true, concurrency = 16 } = {}) {
  const linkKeys = [];
  const countKeySet = new Set();

  let cursor;
  while (true) {
    const page = await kv.list(cursor ? { cursor } : undefined);
    if (!page || !Array.isArray(page.keys)) {
      throw new Error("Failed to list KV keys.");
    }

    for (const item of page.keys) {
      if (item.name.endsWith(COUNT_SUFFIX)) {
        countKeySet.add(item.name);
        continue;
      }
      if (isInternalKey(item.name)) {
        continue;
      }
      linkKeys.push(item.name);
    }

    if (page.list_complete || !page.cursor) {
      break;
    }
    cursor = page.cursor;
  }

  const entries = await mapConcurrent(linkKeys, concurrency, async (key) => {
    const countKey = `${key}${COUNT_SUFFIX}`;
    const shouldFetchCount = includeCount && countKeySet.has(countKey);
    const [value, count] = await Promise.all([
      kv.get(key),
      shouldFetchCount ? getVisitCount(kv, key) : Promise.resolve(0),
    ]);
    return {
      key,
      value,
      ...(includeCount ? { count } : {}),
    };
  });

  return entries
    .filter((entry) => entry.value !== null)
    .sort((a, b) => a.key.localeCompare(b.key));
}
