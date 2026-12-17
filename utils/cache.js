/**
 * Tiny in-process TTL cache.
 *
 * Keeps the site fast on a single small server: settings, categories, the
 * homepage and rendered public pages are served from memory and only hit
 * PostgreSQL when the entry expires or an editor changes something.
 */
const store = new Map();
let hits = 0;
let misses = 0;

function now() { return Date.now(); }

function get(key) {
  const entry = store.get(key);
  if (!entry) { misses++; return undefined; }
  if (entry.expires <= now()) { store.delete(key); misses++; return undefined; }
  hits++;
  return entry.value;
}

function set(key, value, ttlMs) {
  store.set(key, { value, expires: now() + ttlMs });
  return value;
}

/** Return cached value or compute it with `fn` (deduplicates concurrent misses). */
const inflight = new Map();
async function wrap(key, ttlMs, fn) {
  const cached = get(key);
  if (cached !== undefined) return cached;
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const value = await fn();
      if (value !== undefined && ttlMs > 0) set(key, value, ttlMs);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

function del(key) { store.delete(key); }

/** Drop every key, or only those starting with `prefix`. */
function clear(prefix) {
  if (!prefix) { store.clear(); return; }
  for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}

function stats() {
  let live = 0;
  const t = now();
  for (const e of store.values()) if (e.expires > t) live++;
  return { entries: live, hits, misses, hitRate: hits + misses ? Math.round((hits / (hits + misses)) * 100) : 0 };
}

// Evict expired entries occasionally so memory stays flat
setInterval(() => {
  const t = now();
  for (const [k, e] of store) if (e.expires <= t) store.delete(k);
}, 60 * 1000).unref();

module.exports = { get, set, wrap, del, clear, stats };
