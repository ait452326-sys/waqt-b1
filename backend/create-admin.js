require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./db');
(async () => {
  try {
    const name = process.env.ADMIN_NAME || 'WAQT Admin';
    const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || '';
    if (!email || password.length < 12) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in .env first.');
    const hash = await bcrypt.hash(password, 12);
    await pool.execute(
      `INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')
       ON DUPLICATE KEY UPDATE name=VALUES(name), password_hash=VALUES(password_hash), role='admin'`,
      [name, email, hash]
    );
    console.log(`Admin account ready: ${email}`);
  } catch (err) { console.error(err.message); process.exitCode = 1; }
  finally { await pool.end(); }
})();
