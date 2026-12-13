/**
 * In-memory Cloudflare KV mock supporting prefix/cursor pagination and simulated write failures.
 */
export class MockKV {
  constructor(initialEntries = {}) {
    this.store = new Map(Object.entries(initialEntries));
    this.failWrites = false;
  }

  async get(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }

  async put(key, value) {
    if (this.failWrites) {
      throw new Error("KV daily write limit exceeded");
    }
    this.store.set(key, String(value));
  }

  async delete(key) {
    if (this.failWrites) {
      throw new Error("KV daily write limit exceeded");
    }
    this.store.delete(key);
  }

  async list({ prefix = "", limit = 1000, cursor } = {}) {
    const allKeys = Array.from(this.store.keys())
      .filter((k) => k.startsWith(prefix))
      .sort()
      .map((name) => ({ name }));

    const offset = cursor ? Number.parseInt(cursor, 10) : 0;
    const page = allKeys.slice(offset, offset + limit);
    const nextOffset = offset + page.length;
    const list_complete = nextOffset >= allKeys.length;

    return {
      keys: page,
      list_complete,
      cursor: list_complete ? undefined : String(nextOffset),
    };
  }
}
