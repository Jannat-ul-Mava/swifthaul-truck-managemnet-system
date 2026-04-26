const { query, getClient } = require('../config/db');

// Payment split config — change these to adjust the split
const OWNER_PCT  = 60; // truck owner gets 60% of revenue
const RIDER_PCT  = 40; // assigned rider gets 40%
// When driver IS the truck owner (same person), they get 100%.

/**
 * Called internally when a load is marked delivered.
 * Creates payment records for truck_owner and/or assigned driver.
 */
const createPaymentsForLoad = async (client, load) => {
  const revenue     = parseFloat(load.revenue) || 0;
  const driverId    = load.driver_id;
  const ownerId     = load.truck_owner_id;

  // Delete any stale pending payments first (idempotent)
  await client.query(
    `DELETE FROM payments WHERE load_id = $1 AND status = 'pending'`,
    [load.id]
  );

  if (!driverId && !ownerId) return; // no driver assigned

  if (!ownerId || String(ownerId) === String(driverId)) {
    // Same person owns and rides — gets full revenue
    await client.query(
      `INSERT INTO payments (load_id, driver_id, type, amount, percentage, note)
       VALUES ($1, $2, 'single', $3, 100, 'Full payment — driver is truck owner')`,
      [load.id, driverId, revenue]
    );
  } else {
    // Different owner and rider — split
    const ownerAmt = Math.round((revenue * OWNER_PCT) / 100 * 100) / 100;
    const riderAmt = Math.round((revenue * RIDER_PCT) / 100 * 100) / 100;

    await client.query(
      `INSERT INTO payments (load_id, driver_id, type, amount, percentage, note)
       VALUES ($1, $2, 'truck_owner', $3, $4, 'Truck owner share')`,
      [load.id, ownerId, ownerAmt, OWNER_PCT]
    );
    await client.query(
      `INSERT INTO payments (load_id, driver_id, type, amount, percentage, note)
       VALUES ($1, $2, 'rider', $3, $4, 'Rider share')`,
      [load.id, driverId, riderAmt, RIDER_PCT]
    );
  }
};

// ── GET PAYMENTS (admin: all; driver: own) ────────────────────
exports.getPayments = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const conditions = [];
    const params = [];

    if (req.user.role === 'driver') {
      const drRes = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
      if (!drRes.rows.length) return res.json({ success: true, data: [], pagination: {} });
      params.push(drRes.rows[0].id);
      conditions.push(`p.driver_id = $${params.length}`);
    }
    if (status) { params.push(status); conditions.push(`p.status = $${params.length}`); }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const countRes = await query(`SELECT COUNT(*) AS total FROM payments p ${where}`, params);
    const total = parseInt(countRes.rows[0].total) || 0;

    params.push(parseInt(offset), parseInt(limit));
    const result = await query(
      `SELECT p.*,
              l.load_number, l.from_location, l.to_location, l.revenue AS load_revenue,
              l.distance_km, l.delivered_at,
              u.full_name AS driver_name, u.email AS driver_email
       FROM payments p
       JOIN loads l ON l.id = p.load_id
       JOIN drivers d ON d.id = p.driver_id
       JOIN users u ON u.id = d.user_id
       ${where}
       ORDER BY p.created_at DESC
       OFFSET $${params.length-1} ROWS FETCH NEXT $${params.length} ROWS ONLY`,
      params
    );
    res.json({ success: true, data: result.rows, pagination: { page: +page, limit: +limit, total } });
  } catch (err) { next(err); }
};

// ── MARK PAYMENT AS PAID (admin only) ────────────────────────
exports.markPaid = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await query(
      `UPDATE payments
       SET status = 'paid', paid_at = SYSDATETIMEOFFSET(), updated_at = SYSDATETIMEOFFSET()
       OUTPUT INSERTED.*
       WHERE id = $1`,
      [id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Payment not found' });
    res.json({ success: true, message: 'Payment marked as paid', data: result.rows[0] });
  } catch (err) { next(err); }
};

// ── PAYMENT SUMMARY (for dashboard widgets) ──────────────────
exports.getPaymentSummary = async (req, res, next) => {
  try {
    let driverFilter = '';
    const params = [];

    if (req.user.role === 'driver') {
      const drRes = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
      if (!drRes.rows.length) return res.json({ success: true, data: {} });
      params.push(drRes.rows[0].id);
      driverFilter = `WHERE p.driver_id = $1`;
    }

    const result = await query(
      `SELECT
         ISNULL(SUM(p.amount), 0)                                               AS total_earned,
         ISNULL(SUM(CASE WHEN p.status='paid'    THEN p.amount ELSE 0 END), 0)  AS total_paid,
         ISNULL(SUM(CASE WHEN p.status='pending' THEN p.amount ELSE 0 END), 0)  AS total_pending,
         ISNULL(SUM(CASE WHEN p.status='paid'
           AND YEAR(p.paid_at)  = YEAR(GETDATE())
           AND MONTH(p.paid_at) = MONTH(GETDATE())
           THEN p.amount ELSE 0 END), 0)                                        AS this_month_paid,
         COUNT(*)                                                                AS total_payments,
         SUM(CASE WHEN p.status='pending' THEN 1 ELSE 0 END)                    AS pending_count
       FROM payments p
       ${driverFilter}`,
      params
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) { next(err); }
};

module.exports.createPaymentsForLoad = createPaymentsForLoad;
