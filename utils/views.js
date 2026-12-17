/**
 * Batched article view counter.
 *
 * Instead of one UPDATE per page view, hits are accumulated in memory and
 * flushed in a single statement every few seconds. A busy article generates
 * one write per flush rather than one per reader, and view counting keeps
 * working when the page itself is served from the HTML cache.
 */
const { query } = require('../database/db');

const FLUSH_MS = 15 * 1000;
// Serverless functions (Vercel) are frozen between requests, so a timer may
// never fire there. Write each hit straight away in that case.
const SERVERLESS = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const pending = new Map(); // slug → count

function hit(slug) {
  if (!slug) return;
  if (SERVERLESS) {
    query(`UPDATE articles SET views = views + 1 WHERE slug = $1`, [slug])
      .catch(err => console.error('View count failed:', err.message));
    return;
  }
  pending.set(slug, (pending.get(slug) || 0) + 1);
}

async function flush() {
  if (pending.size === 0) return;
  const slugs = [...pending.keys()];
  const counts = slugs.map(s => pending.get(s));
  pending.clear();
  try {
    await query(`
      UPDATE articles a SET views = a.views + v.n
      FROM (SELECT unnest($1::text[]) AS slug, unnest($2::int[]) AS n) v
      WHERE a.slug = v.slug
    `, [slugs, counts]);
  } catch (err) {
    console.error('View counter flush failed:', err.message);
    // put the counts back so they are retried on the next flush
    slugs.forEach((s, i) => pending.set(s, (pending.get(s) || 0) + counts[i]));
  }
}

const timer = setInterval(flush, FLUSH_MS);
timer.unref();

// Best effort: write out whatever is pending when the process is told to stop
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.once(sig, () => { flush().finally(() => process.exit(0)); });
}

module.exports = { hit, flush };
