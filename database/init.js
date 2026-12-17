require('dotenv').config();
const { pool } = require('./db');
const bcrypt = require('bcryptjs');

async function initDatabase() {
  const client = await pool.connect();
  try {
    console.log('🔧 Initializing Motor Times database...');

    // Enable UUID extension
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

    // Users table
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
        username VARCHAR(100) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin')),
        full_name VARCHAR(255),
        profile_image TEXT,
        bio TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        last_login TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Authors table
    await client.query(`
      CREATE TABLE IF NOT EXISTS authors (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES users(id) ON DELETE SET NULL,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(255) UNIQUE NOT NULL,
        email VARCHAR(255),
        bio TEXT,
        profile_image TEXT,
        twitter VARCHAR(255),
        instagram VARCHAR(255),
        facebook VARCHAR(255),
        linkedin VARCHAR(255),
        website VARCHAR(255),
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Categories table
    await client.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        description TEXT,
        color VARCHAR(20) DEFAULT '#e63946',
        icon VARCHAR(100),
        parent_id INT REFERENCES categories(id) ON DELETE SET NULL,
        sort_order INT DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Tags table
    await client.query(`
      CREATE TABLE IF NOT EXISTS tags (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) UNIQUE NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Media library table
    await client.query(`
      CREATE TABLE IF NOT EXISTS media (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        original_name VARCHAR(255),
        cloudinary_id VARCHAR(255),
        cloudinary_url TEXT,
        file_type VARCHAR(50),
        file_size INT,
        width INT,
        height INT,
        alt_text TEXT,
        caption TEXT,
        uploaded_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Articles table
    await client.query(`
      CREATE TABLE IF NOT EXISTS articles (
        id SERIAL PRIMARY KEY,
        uuid UUID DEFAULT uuid_generate_v4() UNIQUE,
        title VARCHAR(500) NOT NULL,
        subtitle TEXT,
        slug VARCHAR(500) UNIQUE NOT NULL,
        content TEXT,
        excerpt TEXT,
        featured_image TEXT,
        featured_image_alt TEXT,
        featured_image_caption TEXT,
        featured_image_cloudinary_id TEXT,
        category_id INT REFERENCES categories(id) ON DELETE SET NULL,
        author_id INT REFERENCES authors(id) ON DELETE SET NULL,
        created_by INT REFERENCES users(id) ON DELETE SET NULL,
        status VARCHAR(30) DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'published', 'rejected', 'unpublished')),
        rejection_reason TEXT,
        revision_comments TEXT,
        is_featured BOOLEAN DEFAULT FALSE,
        is_trending BOOLEAN DEFAULT FALSE,
        is_breaking BOOLEAN DEFAULT FALSE,
        views INT DEFAULT 0,
        reading_time INT DEFAULT 5,
        seo_title VARCHAR(255),
        seo_description TEXT,
        seo_keywords TEXT,
        og_image TEXT,
        canonical_url TEXT,
        allow_comments BOOLEAN DEFAULT TRUE,
        published_at TIMESTAMPTZ,
        scheduled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Article tags pivot
    await client.query(`
      CREATE TABLE IF NOT EXISTS article_tags (
        article_id INT REFERENCES articles(id) ON DELETE CASCADE,
        tag_id INT REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (article_id, tag_id)
      );
    `);

    // Article activity log
    await client.query(`
      CREATE TABLE IF NOT EXISTS article_activity_log (
        id SERIAL PRIMARY KEY,
        article_id INT REFERENCES articles(id) ON DELETE CASCADE,
        user_id INT REFERENCES users(id) ON DELETE SET NULL,
        action VARCHAR(100) NOT NULL,
        details TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Comments table
    await client.query(`
      CREATE TABLE IF NOT EXISTS comments (
        id SERIAL PRIMARY KEY,
        article_id INT REFERENCES articles(id) ON DELETE CASCADE,
        parent_id INT REFERENCES comments(id) ON DELETE CASCADE,
        author_name VARCHAR(255) NOT NULL,
        author_email VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        is_approved BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Advertisements table
    await client.query(`
      CREATE TABLE IF NOT EXISTS advertisements (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        position VARCHAR(100) NOT NULL,
        image_url TEXT,
        cloudinary_id TEXT,
        link_url TEXT,
        code TEXT,
        alt_text TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        impressions INT DEFAULT 0,
        clicks INT DEFAULT 0,
        start_date DATE,
        end_date DATE,
        created_by INT REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Inquiries table
    await client.query(`
      CREATE TABLE IF NOT EXISTS inquiries (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(50),
        company VARCHAR(255),
        subject VARCHAR(500),
        inquiry_type VARCHAR(100) DEFAULT 'General Inquiry',
        message TEXT NOT NULL,
        status VARCHAR(30) DEFAULT 'new' CHECK (status IN ('new', 'read', 'responded', 'archived')),
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Breaking news table
    await client.query(`
      CREATE TABLE IF NOT EXISTS breaking_news (
        id SERIAL PRIMARY KEY,
        text TEXT NOT NULL,
        url TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Homepage settings table
    await client.query(`
      CREATE TABLE IF NOT EXISTS homepage_settings (
        id SERIAL PRIMARY KEY,
        slot_name VARCHAR(100) UNIQUE NOT NULL,
        article_id INT REFERENCES articles(id) ON DELETE SET NULL,
        sort_order INT DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Website settings key-value store
    await client.query(`
      CREATE TABLE IF NOT EXISTS website_settings (
        id SERIAL PRIMARY KEY,
        setting_key VARCHAR(100) UNIQUE NOT NULL,
        setting_value TEXT,
        setting_type VARCHAR(50) DEFAULT 'text',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Social links table
    await client.query(`
      CREATE TABLE IF NOT EXISTS social_links (
        id SERIAL PRIMARY KEY,
        platform VARCHAR(100) UNIQUE NOT NULL,
        url TEXT,
        icon VARCHAR(100),
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INT DEFAULT 0
      );
    `);

    // Newsletter subscribers
    await client.query(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        name VARCHAR(255),
        is_active BOOLEAN DEFAULT TRUE,
        subscribed_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Sessions table (for connect-pg-simple)
    await client.query(`
      CREATE TABLE IF NOT EXISTS "session" (
        "sid" varchar NOT NULL COLLATE "default",
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
      );
      CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
    `);

    // Indexes
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_articles_status ON articles(status);
      CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category_id);
      CREATE INDEX IF NOT EXISTS idx_articles_author ON articles(author_id);
      CREATE INDEX IF NOT EXISTS idx_articles_published_at ON articles(published_at);
      CREATE INDEX IF NOT EXISTS idx_articles_slug ON articles(slug);
      CREATE INDEX IF NOT EXISTS idx_categories_slug ON categories(slug);
      CREATE INDEX IF NOT EXISTS idx_authors_slug ON authors(slug);
    `);

    // Columns added after the first release (safe to re-run)
    await client.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS show_in_nav BOOLEAN DEFAULT TRUE;`);

    // Composite indexes that match the public site's hottest queries
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_articles_published_feed ON articles(published_at DESC) WHERE status = 'published';
      CREATE INDEX IF NOT EXISTS idx_articles_category_feed ON articles(category_id, published_at DESC) WHERE status = 'published';
      CREATE INDEX IF NOT EXISTS idx_articles_views ON articles(views DESC) WHERE status = 'published';
      CREATE INDEX IF NOT EXISTS idx_comments_article_approved ON comments(article_id) WHERE is_approved = true;
      CREATE INDEX IF NOT EXISTS idx_article_tags_tag ON article_tags(tag_id);
      CREATE INDEX IF NOT EXISTS idx_advertisements_position ON advertisements(position) WHERE is_active = true;
    `);

    console.log('✅ Database tables created successfully.');

    // Seed default data
    await seedData(client);

    console.log('🚀 Motor Times database ready!');
  } catch (err) {
    console.error('❌ Database initialization error:', err);
    throw err;
  } finally {
    client.release();
  }
}

async function seedData(client) {
  // Seed super admin
  const existingAdmin = await client.query(
    `SELECT id FROM users WHERE email = 'admin@motortimes.com'`
  );
  if (existingAdmin.rows.length === 0) {
    const hash = await bcrypt.hash('MotorTimes@2026', 12);
    await client.query(`
      INSERT INTO users (username, email, password_hash, role, full_name, is_active)
      VALUES ('superadmin', 'admin@motortimes.com', $1, 'super_admin', 'Super Admin', true)
    `, [hash]);
    console.log('✅ Super Admin created: admin@motortimes.com / MotorTimes@2026');
  }

  // Seed normal admin
  const existingEditor = await client.query(
    `SELECT id FROM users WHERE email = 'editor@motortimes.com'`
  );
  if (existingEditor.rows.length === 0) {
    const hash = await bcrypt.hash('Editor@2026', 12);
    await client.query(`
      INSERT INTO users (username, email, password_hash, role, full_name, is_active)
      VALUES ('editor', 'editor@motortimes.com', $1, 'admin', 'John Editor', true)
    `, [hash]);
    console.log('✅ Normal Admin created: editor@motortimes.com / Editor@2026');
  }

  // Seed categories
  const cats = [
    { name: 'News', slug: 'news', color: '#e63946', icon: 'newspaper', sort: 1 },
    { name: 'Cars', slug: 'cars', color: '#2196F3', icon: 'car', sort: 2 },
    { name: 'Bikes', slug: 'bikes', color: '#FF5722', icon: 'motorcycle', sort: 3 },
    { name: 'Electric Vehicles', slug: 'electric-vehicles', color: '#4CAF50', icon: 'bolt', sort: 4 },
    { name: 'Reviews', slug: 'reviews', color: '#9C27B0', icon: 'star', sort: 5 },
    { name: 'Motorsport', slug: 'motorsport', color: '#F44336', icon: 'flag-checkered', sort: 6 },
    { name: 'Technology', slug: 'technology', color: '#00BCD4', icon: 'microchip', sort: 7 },
    { name: 'Industry', slug: 'industry', color: '#607D8B', icon: 'industry', sort: 8 },
    { name: 'Upcoming', slug: 'upcoming', color: '#FF9800', icon: 'calendar', sort: 9 },
    { name: 'Tips & Guides', slug: 'tips-guides', color: '#8BC34A', icon: 'lightbulb', sort: 10 },
    { name: 'Accessories', slug: 'accessories', color: '#795548', icon: 'wrench', sort: 11 },
    { name: 'Events', slug: 'events', color: '#E91E63', icon: 'calendar-star', sort: 12 },
  ];
  for (const cat of cats) {
    await client.query(`
      INSERT INTO categories (name, slug, color, icon, sort_order)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (slug) DO NOTHING
    `, [cat.name, cat.slug, cat.color, cat.icon, cat.sort]);
  }
  console.log('✅ Categories seeded.');

  // Seed social links
  const socials = [
    { platform: 'facebook', icon: 'fab fa-facebook-f', url: '#' },
    { platform: 'twitter', icon: 'fab fa-x-twitter', url: '#' },
    { platform: 'instagram', icon: 'fab fa-instagram', url: '#' },
    { platform: 'youtube', icon: 'fab fa-youtube', url: '#' },
    { platform: 'linkedin', icon: 'fab fa-linkedin-in', url: '#' },
  ];
  for (const s of socials) {
    await client.query(`
      INSERT INTO social_links (platform, url, icon, is_active, sort_order)
      VALUES ($1, $2, $3, true, 0)
      ON CONFLICT (platform) DO NOTHING
    `, [s.platform, s.url, s.icon]);
  }

  // Seed website settings (every key the site understands, from utils/helpers)
  const { SETTINGS_DEFAULTS } = require('../utils/helpers');
  const typeOf = (k, v) => /^(true|false)$/.test(v) ? 'boolean' : /^[0-9]+$/.test(v) ? 'number' : k.endsWith('_code') || k === 'site_description' ? 'textarea' : 'text';
  const settings = Object.entries(SETTINGS_DEFAULTS).map(([k, v]) => [k, v, typeOf(k, v)]);
  for (const [k, v, t] of settings) {
    await client.query(`
      INSERT INTO website_settings (setting_key, setting_value, setting_type)
      VALUES ($1, $2, $3)
      ON CONFLICT (setting_key) DO NOTHING
    `, [k, v, t]);
  }

  // Seed breaking news
  const existingBN = await client.query(`SELECT id FROM breaking_news LIMIT 1`);
  if (existingBN.rows.length === 0) {
    await client.query(`
      INSERT INTO breaking_news (text, url, is_active, sort_order) VALUES
      ('Motor Times launches – Your #1 source for automotive news and reviews', '/', true, 1),
      ('New EV models set to launch globally in Q4 2026 – Stay tuned for full coverage', '/electric-vehicles', true, 2),
      ('Exclusive: Formula 1 2027 season preview – All teams, all engines', '/motorsport', true, 3)
    `);
  }

  // Seed authors
  const adminUser = await client.query(`SELECT id FROM users WHERE role = 'super_admin' LIMIT 1`);
  if (adminUser.rows.length > 0) {
    const existingAuthor = await client.query(`SELECT id FROM authors LIMIT 1`);
    if (existingAuthor.rows.length === 0) {
      await client.query(`
        INSERT INTO authors (user_id, name, slug, email, bio, is_active)
        VALUES ($1, 'Motor Times Editorial', 'motor-times-editorial', 'editorial@motortimes.com',
          'The Motor Times editorial team brings you the latest automotive news and in-depth reviews from around the world.', true)
      `, [adminUser.rows[0].id]);
    }
  }

  // Seed homepage settings slots
  const slots = [
    'hero_main', 'hero_secondary_1', 'hero_secondary_2', 'hero_secondary_3',
    'featured_review', 'trending_1', 'trending_2', 'trending_3', 'trending_4'
  ];
  for (let i = 0; i < slots.length; i++) {
    await client.query(`
      INSERT INTO homepage_settings (slot_name, sort_order)
      VALUES ($1, $2)
      ON CONFLICT (slot_name) DO NOTHING
    `, [slots[i], i]);
  }

  console.log('✅ Default data seeded.');
}

module.exports = { initDatabase };
