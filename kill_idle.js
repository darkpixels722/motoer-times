require('dotenv').config();
const { query, pool } = require('./database/db');

async function cleanIdle() {
  try {
    const res = await query(`
      SELECT pid, pg_terminate_backend(pid) as terminated
      FROM pg_stat_activity
      WHERE state = 'idle'
        AND pid != pg_backend_pid()
        AND application_name != 'management-agent'
    `);
    console.log('Terminated idle connections:', res.rows.length);
    const count = await query('SELECT count(*) as total FROM pg_stat_activity');
    console.log('Remaining connections:', count.rows[0].total);
  } catch (err) {
    console.error('Error terminating idle connections:', err.message);
  } finally {
    await pool.end();
  }
}

cleanIdle();
