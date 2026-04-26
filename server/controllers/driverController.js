const { query, getClient } = require('../config/db');

// ── GET ALL DRIVERS ───────────────────────────────────────────
exports.getAllDrivers = async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const offset     = (page - 1) * limit;
    const conditions = [];
    const params     = [];

    if (status) { params.push(status); conditions.push(`d.status = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      const p = params.length;
      conditions.push(`(u.full_name LIKE $${p} OR u.email LIKE $${p} OR d.truck_plate LIKE $${p})`);
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const countRes = await query(`SELECT COUNT(*) AS total FROM drivers d JOIN users u ON u.id = d.user_id ${where}`, params);
    const total    = parseInt(countRes.rows[0].total) || 0;

    params.push(parseInt(offset), parseInt(limit));
    const result = await query(
      `SELECT d.id, d.truck_type, d.license_number, d.truck_plate, d.status,
              d.rating, d.total_loads, d.availability, d.city, d.created_at,
              u.id AS user_id, u.full_name, u.email, u.phone, u.is_active
       FROM drivers d
       JOIN users u ON u.id = d.user_id
       ${where}
       ORDER BY d.created_at DESC
       OFFSET $${params.length-1} ROWS FETCH NEXT $${params.length} ROWS ONLY`,
      params
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total/limit) },
    });
  } catch (err) { next(err); }
};

// ── GET DRIVER BY ID ─────────────────────────────────────────
exports.getDriverById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (req.user.role === 'driver') {
      const check = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
      if (!check.rows.length || String(check.rows[0].id) !== String(id)) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
    }
    const result = await query(
      `SELECT d.*, u.full_name, u.email, u.phone, u.is_active, u.last_login
       FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.id = $1`,
      [id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) { next(err); }
};

// ── UPDATE DRIVER ─────────────────────────────────────────────
exports.updateDriver = async (req, res, next) => {
  const client = await getClient();
  try {
    const { id } = req.params;
    const { full_name, phone, truck_type, license_number, truck_plate, city, availability } = req.body;

    if (req.user.role === 'driver') {
      const check = await client.query('SELECT id FROM drivers WHERE user_id = $1 AND id = $2', [req.user.id, id]);
      if (!check.rows.length) {
        await client.rollback();
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
    }

    await client.query(
      `UPDATE users SET
         full_name  = ISNULL($1, full_name),
         phone      = ISNULL($2, phone),
         updated_at = SYSDATETIMEOFFSET()
       WHERE id = (SELECT user_id FROM drivers WHERE id = $3)`,
      [full_name||null, phone||null, id]
    );
    await client.query(
      `UPDATE drivers SET
         truck_type     = ISNULL($1, truck_type),
         license_number = ISNULL($2, license_number),
         truck_plate    = ISNULL($3, truck_plate),
         city           = ISNULL($4, city),
         availability   = ISNULL($5, availability),
         updated_at     = SYSDATETIMEOFFSET()
       WHERE id = $6`,
      [truck_type||null, license_number||null, truck_plate||null, city||null,
       availability !== undefined ? (availability ? 1 : 0) : null, id]
    );
    await client.commit();
    res.json({ success: true, message: 'Driver updated successfully' });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── TOGGLE DRIVER STATUS ──────────────────────────────────────
exports.toggleDriverStatus = async (req, res, next) => {
  try {
    await query('UPDATE drivers SET status = $1 WHERE id = $2', [req.body.status, req.params.id]);
    res.json({ success: true, message: `Driver status updated to ${req.body.status}` });
  } catch (err) { next(err); }
};

// ── MY LOADS (driver) ────────────────────────────────────────
exports.getMyLoads = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset    = (page - 1) * limit;
    const driverRes = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!driverRes.rows.length) return res.status(404).json({ success: false, message: 'Driver profile not found' });
    const driverId = driverRes.rows[0].id;

    const params = [driverId];
    let statusClause = '';
    if (status) { params.push(status); statusClause = `AND l.status = $${params.length}`; }

    const countRes = await query(`SELECT COUNT(*) AS total FROM loads l WHERE l.driver_id = $1 ${statusClause}`, params);
    const total    = parseInt(countRes.rows[0].total) || 0;

    params.push(parseInt(offset), parseInt(limit));
    const result = await query(
      `SELECT * FROM loads l WHERE l.driver_id = $1 ${statusClause}
       ORDER BY l.created_at DESC
       OFFSET $${params.length-1} ROWS FETCH NEXT $${params.length} ROWS ONLY`,
      params
    );
    res.json({ success: true, data: result.rows, pagination: { page: +page, limit: +limit, total } });
  } catch (err) { next(err); }
};

// ── DRIVER STATS ──────────────────────────────────────────────
exports.getDriverStats = async (req, res, next) => {
  try {
    const driverRes = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!driverRes.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });
    const driverId = driverRes.rows[0].id;

    const stats = await query(
      `SELECT
         SUM(CASE WHEN status IN ('assigned','transit') THEN 1 ELSE 0 END) AS active_loads,
         SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END)             AS completed_loads,
         SUM(CASE WHEN status = 'failed'    THEN 1 ELSE 0 END)             AS failed_loads,
          ISNULL(SUM(CASE WHEN status = 'delivered' THEN revenue ELSE 0 END), 0) AS total_earnings,
         ISNULL(SUM(CASE WHEN (status = 'delivered' OR status = 'assigned' OR status = 'transit')
  AND YEAR(ISNULL(delivered_at, GETDATE())) = YEAR(GETDATE())
  AND MONTH(ISNULL(delivered_at, GETDATE())) = MONTH(GETDATE())
  THEN revenue ELSE 0 END), 0) AS monthly_earnings
        
       FROM loads WHERE driver_id = $1`,
      [driverId]
    );
    res.json({ success: true, data: stats.rows[0] });
  } catch (err) { next(err); }
};

// ── UPLOAD DOCUMENT ───────────────────────────────────────────
exports.uploadDocument = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const field     = req.body.type === 'license' ? 'license_url' : 'document_url';
    const driverRes = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!driverRes.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });
    await query(`UPDATE drivers SET ${field} = $1 WHERE id = $2`, [req.file.path, driverRes.rows[0].id]);
    res.json({ success: true, message: 'Document uploaded', url: req.file.path });
  } catch (err) { next(err); }
};
