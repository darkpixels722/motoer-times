require('dotenv').config();
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const methodOverride = require('method-override');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const zlib = require('zlib');
const { pool, query } = require('./database/db');
const { initDatabase } = require('./database/init');
const cache = require('./utils/cache');
const pageCache = require('./middleware/pageCache');
const {
  getBreakingNews, getSettings, getSocialLinks, getCategories, imgUrl, imgSrcset, isOn, settingInt,
} = require('./utils/helpers');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Trust proxy for Railway / reverse proxies (enables secure cookies over HTTPS)
app.set('trust proxy', 1);
app.disable('x-powered-by');
// Cache compiled EJS templates in production (big CPU saving per request)
app.set('view cache', IS_PROD);

// ─── Security & Performance Middleware ────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://translate.googleapis.com", "https://www.gstatic.com"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://www.youtube.com", "https://translate.google.com", "https://translate.googleapis.com", "https://translate-pa.googleapis.com", "https://www.googletagmanager.com"],
      // Inline event handlers (onsubmit confirm dialogs, onclick) are used across the admin
      scriptSrcAttr: ["'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      frameSrc: ["'self'", "https://www.youtube.com", "https://www.youtube-nocookie.com", "https://translate.google.com", "https://translate.googleapis.com"],
      connectSrc: ["'self'", "https://translate.googleapis.com", "https://translate.google.com", "https://translate-pa.googleapis.com", "https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression({
  level: 6,
  brotli: { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
}));
if (!IS_PROD) app.use(morgan('dev'));

// ─── Body Parsing ─────────────────────────────────────────────────────────────
// Article bodies with embedded base64 images can be large, but nothing public needs 50 MB
app.use(express.urlencoded({ extended: true, limit: '8mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(methodOverride('_method'));

// ─── Static Files (fingerprinted, cached for a year) ──────────────────────────
const PUBLIC_DIR = path.join(__dirname, 'public');
// Content hash of each asset, so a new deploy always gets a new URL. (File
// mtimes are 0 on some hosts, e.g. Vercel, so they can't be used.)
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || String(Date.now())).slice(0, 10);
const assetVersions = new Map();
function assetVersion(file) {
  const abs = path.join(PUBLIC_DIR, file);
  let mtime = 0;
  try { mtime = fs.statSync(abs).mtimeMs; } catch { return BUILD_ID; }
  const cached = assetVersions.get(file);
  if (cached && (IS_PROD || cached.mtime === mtime)) return cached.v;
  let v = BUILD_ID;
  try { v = crypto.createHash('md5').update(fs.readFileSync(abs)).digest('hex').slice(0, 10); } catch { /* keep build id */ }
  assetVersions.set(file, { v, mtime });
  return v;
}
app.use((req, res, next) => {
  // Versioned URLs (/css/main.css?v=abc) are immutable; everything else revalidates
  if (req.query.v) res.set('Cache-Control', 'public, max-age=31536000, immutable');
  else if (/\.(?:css|js|svg|png|jpg|jpeg|webp|ico|woff2?)$/i.test(req.path)) res.set('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  next();
});
app.use(express.static(PUBLIC_DIR, { cacheControl: false, etag: true, lastModified: true, index: false }));
// Browsers ask for /favicon.ico on their own; answer without touching the database
app.get('/favicon.ico', (req, res) => res.redirect(301, '/images/favicon.svg'));

// Keep-alive / health check: touches the database so the Aiven service never sits idle.
// On Vercel it is called by the cron in vercel.json (once a day: the most the Vercel Hobby
// plan allows); on a normal server (Railway, local) the timer at the bottom of this file
// does the same. Registered before sessions so it never creates a session row.
app.get('/healthz', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const { rows } = await query('SELECT now() AS db_time');
    res.json({ ok: true, db_time: rows[0].db_time });
  } catch (e) {
    console.error('[healthz]', e.message);
    res.status(503).json({ ok: false, error: 'database unavailable' });
  }
});

// ─── Sessions (PostgreSQL store with fallback) ─────────────────────────────────
let sessionStore;
try {
  sessionStore = new pgSession({
    pool,
    tableName: 'session',
    createTableIfMissing: true,
    pruneSessionInterval: 60 * 15,
  });
} catch (err) {
  console.warn('Session store init warning:', err.message);
}

if (!process.env.SESSION_SECRET && IS_PROD) {
  console.warn('⚠️  SESSION_SECRET is not set — using an insecure default. Set it in your environment.');
}

app.use(session({
  store: sessionStore,
  secret: process.env.SESSION_SECRET || 'motortimes-secret-key-2026',
  resave: false,
  saveUninitialized: false,
  rolling: false,
  cookie: {
    secure: IS_PROD,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'lax',
  },
}));

const expressLayouts = require('express-ejs-layouts');

// ─── View Engine ──────────────────────────────────────────────────────────────
app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('layout', 'layouts/public');
app.set('layout extractScripts', true);
app.set('layout extractStyles', true);

// ─── Layout Switching Middleware ──────────────────────────────────────────────
app.use((req, res, next) => {
  if (req.path === '/admin/login' || req.path === '/admin/login/') {
    res.locals.layout = false;
  } else if (req.path.startsWith('/admin')) {
    res.locals.layout = 'layouts/admin';
  } else {
    res.locals.layout = 'layouts/public';
  }
  next();
});

// ─── Template helpers that never touch the database ───────────────────────────
const BS = String.fromCharCode(92);
const LINE_SEP = new RegExp(String.fromCharCode(0x2028), 'g');
const PARA_SEP = new RegExp(String.fromCharCode(0x2029), 'g');
const safeJson = (obj) => JSON.stringify(obj)
  .replace(/</g, BS + 'u003c')
  .replace(LINE_SEP, BS + 'u2028')
  .replace(PARA_SEP, BS + 'u2029');
const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
const timeAgo = (d) => {
  if (!d) return '';
  const diff = Date.now() - new Date(d).getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return formatDate(d);
};
const truncate = (str, len = 150) => {
  if (!str) return '';
  if (str.length <= len) return str;
  return str.substring(0, len).trim() + '...';
};
const stripHtml = (str) => str ? str.replace(/<[^>]*>/g, '') : '';
const asset = (file) => `${file}?v=${assetVersion(file)}`;

// ─── Global Template Variables ────────────────────────────────────────────────
app.use(async (req, res, next) => {
  try {
    res.locals.user = req.session.user || null;
    res.locals.currentPath = req.path;
    res.locals.siteUrl = (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    res.locals.safeJson = safeJson;
    res.locals.formatDate = formatDate;
    res.locals.timeAgo = timeAgo;
    res.locals.truncate = truncate;
    res.locals.stripHtml = stripHtml;
    res.locals.asset = asset;
    res.locals.isOn = isOn;

    // Site-wide lookups are memoised in utils/cache, so these are normally free
    const [settings, categories, breakingNews, socialLinks] = await Promise.all([
      getSettings(), getCategories(), getBreakingNews(), getSocialLinks(),
    ]);
    res.locals.settings = settings;
    res.locals.categories = categories;
    res.locals.navCategories = categories.filter(c => c.show_in_nav !== false);
    res.locals.navMax = settingInt(settings, 'nav_max_items', 3, 12);
    res.locals.breakingNews = isOn(settings.show_breaking_bar) ? breakingNews : [];
    res.locals.socialLinks = socialLinks;
    res.locals.img = (url, width) => imgUrl(url, width, settings);
    res.locals.srcset = (url, widths) => imgSrcset(url, widths, settings);
    res.locals.lazy = isOn(settings.lazy_load_images) ? 'lazy' : 'eager';

    // Counts for the admin sidebar badges
    res.locals.adminCounts = {};
    if (req.session.user && req.path.startsWith('/admin') && req.method === 'GET') {
      try {
        const own = req.session.user.role === 'super_admin' ? '' : ' AND created_by = $1';
        const r = await query(`
          SELECT (SELECT COUNT(*) FROM articles WHERE status = 'submitted'${own}) as pending_articles,
                 (SELECT COUNT(*) FROM comments WHERE is_approved = false) as pending_comments,
                 (SELECT COUNT(*) FROM inquiries WHERE status = 'new') as new_inquiries
        `, own ? [req.session.user.id] : []);
        const c = r.rows[0];
        res.locals.adminCounts = {
          articles: parseInt(c.pending_articles, 10) || 0,
          comments: parseInt(c.pending_comments, 10) || 0,
          inquiries: parseInt(c.new_inquiries, 10) || 0,
        };
      } catch (e) { /* badges are optional */ }
    }
    next();
  } catch (err) {
    next(err);
  }
});

// ─── Flash Message Middleware ─────────────────────────────────────────────────
app.use((req, res, next) => {
  res.locals.flash = (req.session && req.session.flash) ? req.session.flash : {};
  if (req.session && req.session.flash) {
    delete req.session.flash;
  }
  req.flash = res.flash = (type, msg) => {
    if (req.session) {
      req.session.flash = req.session.flash || {};
      req.session.flash[type] = msg;
    }
  };
  next();
});

// ─── Maintenance mode (editors who are logged in can still browse) ────────────
app.use((req, res, next) => {
  if (res.locals.settings.maintenance_mode === 'true' && !req.path.startsWith('/admin') && !req.session.user) {
    res.set('Retry-After', '600');
    return res.status(503).render('public/maintenance', {
      title: `${res.locals.settings.site_name} — Back soon`,
      metaDescription: res.locals.settings.maintenance_message,
      layout: false,
    });
  }
  next();
});

// ─── Any admin write clears the in-memory caches so the site updates at once ──
app.use('/admin', (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.on('finish', () => cache.clear());
  }
  next();
});

// ─── Browser/CDN cache headers + full-page HTML cache for anonymous visitors ──
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/admin') && !req.path.startsWith('/api') && !req.session.user) {
    const ttl = settingInt(res.locals.settings, 'cache_ttl', 0, 3600);
    res.set('Cache-Control', ttl > 0 ? `public, max-age=${Math.min(ttl, 120)}, stale-while-revalidate=${ttl * 5}` : 'no-cache');
    res.set('Vary', 'Accept-Encoding, Cookie');
  } else {
    res.set('Cache-Control', 'private, no-store');
  }
  next();
});
app.use(pageCache);

// ─── Spam protection for public form submissions ──────────────────────────────
const rateLimit = require('express-rate-limit');
const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.method !== 'POST',
  handler: (req, res) => {
    if (req.headers.accept && req.headers.accept.includes('application/json') || req.is('json')) {
      return res.status(429).json({ success: false, message: 'Too many submissions. Please try again later.' });
    }
    req.flash('error', 'Too many submissions. Please try again in a few minutes.');
    res.redirect(req.get('Referrer') || '/');
  },
});
app.use(['/api/comments', '/api/subscribe', '/newsletter/subscribe', '/page/contact'], publicFormLimiter);

// Newsletter subscription endpoint from layout form
app.post('/newsletter/subscribe', async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    try {
      await pool.query(
        `INSERT INTO newsletter_subscribers (email, is_active) VALUES ($1, true) ON CONFLICT (email) DO UPDATE SET is_active = true`,
        [email]
      );
      req.flash('success', 'Thank you for subscribing to Motor Times!');
    } catch (e) {
      console.error('Newsletter subscribe error:', e);
      req.flash('error', 'Subscription failed. Please try again.');
    }
  } else {
    req.flash('error', 'Please enter a valid email address.');
  }
  res.redirect(req.get('Referrer') || '/');
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/', require('./routes/public/index'));
app.use('/article', require('./routes/public/articles'));
app.use('/category', require('./routes/public/categories'));
app.use('/author', require('./routes/public/authors'));
app.use('/search', require('./routes/public/search'));
app.use('/page', require('./routes/public/pages'));
app.use('/api', require('./routes/public/api'));

// Legacy top-level category URLs (e.g. /motorsport) → /category/:slug
const legacyCategoryPaths = ['news', 'cars', 'bikes', 'electric-vehicles', 'reviews', 'motorsport', 'technology', 'industry', 'videos', 'upcoming', 'tips-guides', 'accessories', 'events'];
app.get(legacyCategoryPaths.map(p => `/${p}`), (req, res) => {
  res.redirect(301, `/category${req.path}`);
});

// Admin routes
app.use('/admin', require('./routes/admin/auth'));
app.use('/admin', require('./routes/admin/dashboard'));
app.use('/admin/articles', require('./routes/admin/articles'));
app.use('/admin/categories', require('./routes/admin/categories'));
app.use('/admin/tags', require('./routes/admin/tags'));
app.use('/admin/media', require('./routes/admin/media'));
app.use('/admin/advertisements', require('./routes/admin/advertisements'));
app.use('/admin/inquiries', require('./routes/admin/inquiries'));
app.use('/admin/users', require('./routes/admin/users'));
app.use('/admin/authors', require('./routes/admin/authors'));
app.use('/admin/homepage', require('./routes/admin/homepage'));
app.use('/admin/settings', require('./routes/admin/settings'));
app.use('/admin/analytics', require('./routes/admin/analytics'));
app.use('/admin/comments', require('./routes/admin/comments'));
app.use('/admin/account', require('./routes/admin/account'));

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).render('public/404', {
    title: 'Page Not Found - Motor Times',
    metaDescription: 'The page you are looking for could not be found.',
  });
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  const isAdmin = req.path.startsWith('/admin');
  // Don't leak internal details (DB hosts, SQL errors) to public visitors in production
  const publicMessage = IS_PROD
    ? 'Something went wrong on our end. Please try again shortly.'
    : (err.message || 'An unexpected error occurred.');
  const escapeHtml = (str) => String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try {
    if (isAdmin) {
      res.status(err.status || 500).render('admin/error', {
        title: 'Server Error',
        message: err.message || 'An unexpected error occurred.',
        user: req.session ? req.session.user : null,
      });
    } else {
      res.status(err.status || 500).render('public/error', {
        title: 'Error - Motor Times',
        message: publicMessage,
        metaDescription: 'An error occurred.',
      });
    }
  } catch (renderErr) {
    console.error('Fallback HTML error response:', renderErr.message);
    res.status(500).type('html').send(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Server Error — Motor Times</title>
        <style>
          body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: #0F0F0F; color: #FFF; padding: 40px 20px; text-align: center; }
          .card { max-width: 540px; margin: 60px auto; background: #1A1A1A; border: 1px solid #2A2A2A; border-radius: 12px; padding: 32px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
          h1 { color: #D4A017; font-size: 28px; margin-bottom: 8px; letter-spacing: 2px; }
          p { color: #AAA; line-height: 1.6; margin-bottom: 16px; font-size: 14px; }
          .error-msg { background: rgba(230,57,70,0.15); border: 1px solid rgba(230,57,70,0.4); color: #FF7B84; padding: 12px; border-radius: 6px; font-size: 13px; margin-bottom: 20px; word-break: break-word; }
          .btn { display: inline-block; background: #D4A017; color: #000; font-weight: 700; text-transform: uppercase; padding: 10px 24px; border-radius: 6px; text-decoration: none; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="card">
          <h1>MOTOR TIMES</h1>
          <p>The application encountered an unexpected error while processing your request.</p>
          <div class="error-msg">${escapeHtml(publicMessage)}</div>
          <p style="font-size:12px;color:#777;">If you manage this site, check that <strong>DATABASE_URL</strong> and other environment variables are configured in your hosting settings.</p>
          <a href="/" class="btn">Return to Home</a>
        </div>
      </body>
      </html>
    `);
  }
});

// ─── Export for Serverless & Start for Local ──────────────────────────────────
module.exports = app;

async function startServer() {
  try {
    await initDatabase();
  } catch (err) {
    // Keep serving so visitors get a friendly error page instead of a refused connection
    console.error('❌ Database initialization failed:', err.message || err);
  }
  app.listen(PORT, () => {
    console.log(`\n🏎️  Motor Times is running!`);
    console.log(`🌐 Website:   http://localhost:${PORT}`);
    console.log(`⚙️  Admin:     http://localhost:${PORT}/admin\n`);
  });
  // Keep the database active: a tiny query every 5 minutes.
  setInterval(() => {
    pool.query('SELECT 1').catch((e) => console.error('[keep-alive]', e.message));
  }, 5 * 60 * 1000).unref();
}

if (require.main === module) {
  startServer();
}
