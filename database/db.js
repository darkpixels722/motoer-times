const { Pool, types } = require('pg');
require('dotenv').config();

// Return DATE columns as 'YYYY-MM-DD' strings instead of local-midnight Date objects
// (avoids timezone day-shifts and lets forms pre-fill <input type="date"> correctly)
types.setTypeParser(1082, (val) => val);

// Handle SSL for managed PostgreSQL providers (like Aiven)
let connectionString = process.env.DATABASE_URL || '';
if (process.env.DB_SSL === 'true' || connectionString.includes('sslmode=')) {
  connectionString = connectionString.replace(/[?&]sslmode=[^&]+/, '');
}

// Vercel runs many copies of the app at once; keep each one's share of the
// database's small connection limit tiny so they don't exhaust it together.
const isServerless = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const pool = new Pool({
  connectionString: connectionString || undefined,
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' || !!process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
  max: isServerless ? 2 : 10,
  idleTimeoutMillis: isServerless ? 1000 : 10000,
  connectionTimeoutMillis: 8000,
  allowExitOnIdle: true,
});

// On Vercel, close idle connections before an instance is frozen; otherwise
// frozen instances keep their sockets open and use up the database's slots.
if (process.env.VERCEL) {
  try { require('@vercel/functions').attachDatabasePool(pool); } catch (e) { console.warn('attachDatabasePool unavailable:', e.message); }
}

pool.on('error', (err) => {
  console.error('Unexpected error on idle client:', err.message || err);
});

const query = async (text, params) => {
  let attempts = 0;
  while (attempts < 5) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      attempts++;
      const isExhausted = err.message && (
        err.message.includes('remaining connection slots') ||
        err.message.includes('too many clients') ||
        err.code === '53300'
      );
      if (isExhausted && attempts < 5) {
        console.warn(`PostgreSQL connections busy (attempt ${attempts}/5). Waiting before retry...`);
        await new Promise(r => setTimeout(r, 400 * attempts));
        continue;
      }
      console.error('Database query error:', err.message || err);
      throw err;
    }
  }
};

module.exports = { pool, query };
