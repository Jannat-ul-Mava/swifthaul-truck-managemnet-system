const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const { query, getClient } = require('../config/db');
const { sendEmail } = require('../utils/email');

const signToken   = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET,         { expiresIn: process.env.JWT_EXPIRES_IN });
const signRefresh = (id)       => jwt.sign({ id },       process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN });

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

// ── REGISTER DRIVER ──────────────────────────────────────────
exports.registerDriver = async (req, res, next) => {
  const client = await getClient();
  try {
    const { email, password, full_name, phone, truck_type, license_number, truck_plate, city } = req.body;

    const exists = await client.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (exists.rows.length) {
      await client.rollback();
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    const hash = await bcrypt.hash(password, 12);

    // SQL Server: INSERT then SELECT the new row using OUTPUT or scope_identity workaround
    const userRes = await client.query(
      `INSERT INTO users (email, password_hash, role, full_name, phone)
       OUTPUT INSERTED.id, INSERTED.email, INSERTED.role, INSERTED.full_name
       VALUES ($1, $2, 'driver', $3, $4)`,
      [email.toLowerCase(), hash, full_name, phone]
    );
    const user = userRes.rows[0];

    await client.query(
      `INSERT INTO drivers (user_id, truck_type, license_number, truck_plate, city)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, truck_type || null, license_number || null, truck_plate || null, city || null]
    );

    const token   = signToken(user.id, user.role);
    const refresh = signRefresh(user.id);
    await client.query('UPDATE users SET refresh_token = $1 WHERE id = $2', [refresh, user.id]);

    await client.commit();

    sendEmail({
      to: user.email,
      subject: 'Welcome to SwiftHaul!',
      html: `<h2>Welcome, ${user.full_name}!</h2><p>Your driver account is ready.</p>`,
    }).catch(() => {});

    res.cookie('refreshToken', refresh, cookieOptions);
    res.status(201).json({
      success: true,
      message: 'Driver registered successfully',
      token,
      user: { id: user.id, email: user.email, role: user.role, full_name: user.full_name },
    });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── LOGIN ─────────────────────────────────────────────────────
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await query(
      `SELECT u.id, u.email, u.password_hash, u.role, u.full_name, u.phone, u.is_active,
              d.id AS driver_id, d.truck_type, d.status AS driver_status, d.availability
       FROM users u
       LEFT JOIN drivers d ON d.user_id = u.id
       WHERE u.email = $1`,
      [email.toLowerCase()]
    );

    if (!result.rows.length) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    const user = result.rows[0];
    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account deactivated. Contact admin.' });
    }
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token   = signToken(user.id, user.role);
    const refresh = signRefresh(user.id);
    await query(
      'UPDATE users SET refresh_token = $1, last_login = SYSDATETIMEOFFSET() WHERE id = $2',
      [refresh, user.id]
    );

    res.cookie('refreshToken', refresh, cookieOptions);
    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id, email: user.email, role: user.role,
        full_name: user.full_name, phone: user.phone,
        driver_id: user.driver_id, truck_type: user.truck_type,
        driver_status: user.driver_status,
        availability: user.availability === true || user.availability === 1,
      },
    });
  } catch (err) { next(err); }
};

// ── REFRESH TOKEN ─────────────────────────────────────────────
exports.refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!token) return res.status(401).json({ success: false, message: 'No refresh token' });

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const result  = await query(
      'SELECT id, email, role, is_active, refresh_token FROM users WHERE id = $1',
      [decoded.id]
    );
    const user = result.rows[0];
    if (!user || user.refresh_token !== token || !user.is_active) {
      return res.status(401).json({ success: false, message: 'Invalid refresh token' });
    }
    res.json({ success: true, token: signToken(user.id, user.role) });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
  }
};

// ── LOGOUT ────────────────────────────────────────────────────
exports.logout = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (token) {
      const decoded = jwt.decode(token);
      if (decoded?.exp) {
        // Convert unix timestamp to ISO string for SQL Server
        const expiresAt = new Date(decoded.exp * 1000).toISOString();
        await query(
          'INSERT INTO token_blacklist (token, expires_at) VALUES ($1, $2)',
          [token, expiresAt]
        );
      }
    }
    await query('UPDATE users SET refresh_token = NULL WHERE id = $1', [req.user.id]);
    res.clearCookie('refreshToken');
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) { next(err); }
};

// ── GET ME ────────────────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id, u.email, u.role, u.full_name, u.phone, u.last_login,
              d.id AS driver_id, d.truck_type, d.license_number, d.status AS driver_status,
              d.rating, d.total_loads, d.availability, d.city, d.truck_plate,
              d.document_url, d.license_url
       FROM users u LEFT JOIN drivers d ON d.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );
    res.json({ success: true, user: result.rows[0] });
  } catch (err) { next(err); }
};

// ── CHANGE PASSWORD ───────────────────────────────────────────
exports.changePassword = async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    const result = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const match  = await bcrypt.compare(current_password, result.rows[0].password_hash);
    if (!match) return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    const hash = await bcrypt.hash(new_password, 12);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) { next(err); }
};
