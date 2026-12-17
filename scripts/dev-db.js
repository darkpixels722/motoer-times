#!/usr/bin/env node
/**
 * Local development database — no PostgreSQL install needed.
 *
 * Starts an embedded PostgreSQL on port 5433 (user postgres / password
 * localtest / database motortimes), creates the schema and, on first run,
 * seeds the sample articles. Matches the "motortimes-localdb" launch config.
 *
 *   npm run dev:db      # in one terminal
 *   npm run dev         # in another (uses DB_HOST=localhost DB_PORT=5433)
 */
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '.devdb');
const PORT = parseInt(process.env.DEV_DB_PORT || '5433', 10);

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const firstRun = !fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'));
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'localtest',
    port: PORT,
    persistent: true,
    onLog: () => {},
    onError: (m) => console.error(String(m).trim()),
  });

  if (firstRun) {
    console.log('⏳ Creating local PostgreSQL cluster (first run only)…');
    await pg.initialise();
  }
  await pg.start();
  if (firstRun) await pg.createDatabase('motortimes');
  console.log(`✅ PostgreSQL running on localhost:${PORT} (db: motortimes, user: postgres, password: localtest)`);

  // Point the app's own modules at this server for schema + seed
  process.env.DATABASE_URL = '';
  process.env.DB_HOST = 'localhost';
  process.env.DB_PORT = String(PORT);
  process.env.DB_NAME = 'motortimes';
  process.env.DB_USER = 'postgres';
  process.env.DB_PASSWORD = 'localtest';
  process.env.DB_SSL = 'false';

  const { initDatabase } = require('../database/init');
  await initDatabase();
  if (firstRun || process.argv.includes('--seed')) {
    const { pool, query } = require('../database/db');
    const { rows } = await query(`SELECT COUNT(*)::int AS n FROM articles`);
    if (rows[0].n === 0) {
      console.log('🌱 Seeding sample articles…');
      await new Promise((resolve, reject) => {
        const { spawn } = require('child_process');
        const child = spawn(process.execPath, [path.join(__dirname, '..', 'database', 'seed_articles.js')], { stdio: 'inherit', env: process.env });
        child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('seed failed'))));
      });
    }
    await pool.end();
  }

  console.log('\n   Start the site with:  npm run dev   (or the "motortimes-localdb" preview)\n   Press Ctrl+C to stop the database.\n');
  const stop = async () => { console.log('\n⏹  Stopping local PostgreSQL…'); try { await pg.stop(); } catch {} process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30); // keep the process alive
}

main().catch((err) => { console.error('❌ dev-db failed:', err.message || err); process.exit(1); });
