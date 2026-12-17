/**
 * Full-page HTML cache for anonymous visitors.
 *
 * Public pages are identical for everyone who is not logged in, so the
 * rendered HTML is kept in memory for `cache_ttl` seconds and served without
 * touching PostgreSQL or EJS. Any admin write clears the cache, so editors
 * still see their changes immediately.
 */
const cache = require('../utils/cache');
const views = require('../utils/views');

const CACHEABLE = /^\/(?:$|article\/|category\/|latest(?:\?|$)|author\/|page\/|search(?:\?|$)|sitemap\.xml$|robots\.txt$)/;

function pageCache(req, res, next) {
  const settings = res.locals.settings || {};
  let ttl = Math.max(0, parseInt(settings.cache_ttl, 10) || 0) * 1000;
  // Serverless instances can't see each other's cache clears; cap staleness
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) ttl = Math.min(ttl, 10 * 1000);
  const enabled = settings.page_cache_enabled !== 'false' && ttl > 0;

  if (!enabled || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
  if (!CACHEABLE.test(req.originalUrl)) return next();
  if (req.session && req.session.user) return next();           // editors always see live data
  if (res.locals.flash && Object.keys(res.locals.flash).length) return next();
  if (res.locals.settings.maintenance_mode === 'true') return next();

  const key = `page:${req.originalUrl}`;
  const hit = cache.get(key);

  if (hit) {
    // The article route counts the view when it renders; on a cache hit it never runs
    const articleMatch = req.path.match(/^\/article\/([^/]+)\/?$/);
    if (articleMatch && articleMatch[1] !== 'tag') views.hit(decodeURIComponent(articleMatch[1]));
    res.set(hit.headers);
    res.set('X-Cache', 'HIT');
    return res.status(hit.status).send(hit.body);
  }

  const originalSend = res.send.bind(res);
  res.send = function (body) {
    try {
      // res.send() sets text/html itself for strings, so it is not on the response yet
      const type = res.get('Content-Type') || (typeof body === 'string' ? 'text/html; charset=utf-8' : '');
      const isText = typeof body === 'string' || Buffer.isBuffer(body);
      if (res.statusCode === 200 && isText && /html|xml|text\/plain/.test(type)) {
        cache.set(key, {
          body,
          status: res.statusCode,
          headers: { 'Content-Type': type, 'Cache-Control': res.get('Cache-Control') || '' },
        }, ttl);
      }
    } catch { /* never let caching break a response */ }
    res.set('X-Cache', 'MISS');
    return originalSend(body);
  };
  next();
}

module.exports = pageCache;
