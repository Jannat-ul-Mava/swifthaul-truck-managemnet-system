const { query, getClient } = require('../config/db');
const { sendEmail }        = require('../utils/email');
const { emitLoadUpdate }   = require('../socket/socketManager');

// SQL Server uses TOP + OFFSET/FETCH, and no RETURNING clause
// Generate load number  e.g. LD-20260422-001
const genLoadNumber = async (client) => {
  const dateStr = new Date().toISOString().slice(0,10).replace(/-/g,'');
  const res = await client.query(
    "SELECT COUNT(*) AS cnt FROM loads WHERE load_number LIKE $1",
    [`LD-${dateStr}-%`]
  );
  const seq = String(parseInt(res.rows[0].cnt) + 1).padStart(3,'0');
  return `LD-${dateStr}-${seq}`;
};

// ── GET ALL LOADS ─────────────────────────────────────────────
exports.getAllLoads = async (req, res, next) => {
  try {
    const { status, driver_id, search, page = 1, limit = 20 } = req.query;
    const offset  = (page - 1) * limit;
    const conditions = [];
    const params     = [];

    if (status)    { params.push(status);    conditions.push(`l.status = $${params.length}`); }
    if (driver_id) { params.push(driver_id); conditions.push(`l.driver_id = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      const p = params.length;
      conditions.push(`(l.load_number LIKE $${p} OR l.from_location LIKE $${p} OR l.to_location LIKE $${p} OR l.cargo_type LIKE $${p} OR l.customer_name LIKE $${p})`);
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    // Total count
    const countRes = await query(`SELECT COUNT(*) AS total FROM loads l ${where}`, params);
    const total    = parseInt(countRes.rows[0].total) || 0;

    params.push(parseInt(limit), parseInt(offset));
    const result = await query(
      `SELECT l.*, u.full_name AS driver_name, u.phone AS driver_phone
       FROM loads l
       LEFT JOIN drivers d ON d.id = l.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       ${where}
       ORDER BY l.created_at DESC
       OFFSET $${params.length-1} ROWS FETCH NEXT $${params.length-1+1} ROWS ONLY`,
      params
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: { page: +page, limit: +limit, total, pages: Math.ceil(total/limit) },
    });
  } catch (err) { next(err); }
};

// ── GET LOAD BY ID ────────────────────────────────────────────
exports.getLoadById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT l.*, u.full_name AS driver_name, u.phone AS driver_phone, u.email AS driver_email
       FROM loads l
       LEFT JOIN drivers d ON d.id = l.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       WHERE l.id = $1`,
      [id]
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Load not found' });

    const history = await query(
      `SELECT lsh.*, u.full_name AS changed_by_name
       FROM load_status_history lsh
       LEFT JOIN users u ON u.id = lsh.changed_by
       WHERE lsh.load_id = $1
       ORDER BY lsh.created_at ASC`,
      [id]
    );
    res.json({ success: true, data: { ...result.rows[0], history: history.rows } });
  } catch (err) { next(err); }
};

// ── CREATE LOAD ───────────────────────────────────────────────
exports.createLoad = async (req, res, next) => {
  const client = await getClient();
  try {
    const { from_location, to_location, cargo_type, weight_tonnes, revenue, pickup_date,
            customer_name, customer_phone, customer_email, notes, driver_id } = req.body;

    const load_number = await genLoadNumber(client);
    const status      = driver_id ? 'assigned' : 'pending';

    // SQL Server OUTPUT clause instead of RETURNING
    const result = await client.query(
      `INSERT INTO loads (load_number, driver_id, from_location, to_location, cargo_type,
         weight_tonnes, revenue, status, pickup_date, customer_name, customer_phone, customer_email, notes)
       OUTPUT INSERTED.*
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [load_number, driver_id||null, from_location, to_location, cargo_type,
       parseFloat(weight_tonnes), parseFloat(revenue||0), status,
       pickup_date||null, customer_name||null, customer_phone||null, customer_email||null, notes||null]
    );
    const load = result.rows[0];

    await client.query(
      `INSERT INTO load_status_history (load_id, new_status, changed_by, note)
       VALUES ($1, $2, $3, 'Load created')`,
      [load.id, status, req.user.id]
    );

    if (driver_id) {
      await client.query(`UPDATE drivers SET total_loads = total_loads + 1 WHERE id = $1`, [driver_id]);
      await client.query(`UPDATE loads SET assigned_at = SYSDATETIMEOFFSET() WHERE id = $1`, [load.id]);
      const driverUser = await client.query(
        `SELECT u.email, u.full_name FROM users u JOIN drivers d ON d.user_id = u.id WHERE d.id = $1`,
        [driver_id]
      );
      if (driverUser.rows.length) {
        sendEmail({
          to: driverUser.rows[0].email,
          subject: `New load assigned: ${load_number}`,
          html: `<h2>New Load Assigned</h2><p>Hi ${driverUser.rows[0].full_name}, load <b>${load_number}</b>: ${from_location} → ${to_location}</p>`,
        }).catch(()=>{});
      }
    }

    await client.commit();
    emitLoadUpdate({ type: 'LOAD_CREATED', load });
    res.status(201).json({ success: true, message: 'Load created', data: load });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── ASSIGN DRIVER ─────────────────────────────────────────────
exports.assignDriver = async (req, res, next) => {
  const client = await getClient();
  try {
    const { id }       = req.params;
    const { driver_id } = req.body;

    const loadRes = await client.query('SELECT * FROM loads WHERE id = $1', [id]);
    if (!loadRes.rows.length) {
      await client.rollback();
      return res.status(404).json({ success: false, message: 'Load not found' });
    }
    const oldStatus = loadRes.rows[0].status;

    await client.query(
      `UPDATE loads SET driver_id = $1, status = 'assigned', assigned_at = SYSDATETIMEOFFSET() WHERE id = $2`,
      [driver_id, id]
    );
    await client.query(`UPDATE drivers SET total_loads = total_loads + 1 WHERE id = $1`, [driver_id]);
    await client.query(
      `INSERT INTO load_status_history (load_id, old_status, new_status, changed_by, note)
       VALUES ($1, $2, 'assigned', $3, 'Driver assigned')`,
      [id, oldStatus, req.user.id]
    );

    const driverUser = await client.query(
      `SELECT u.email, u.full_name FROM users u JOIN drivers d ON d.user_id = u.id WHERE d.id = $1`,
      [driver_id]
    );
    if (driverUser.rows.length) {
      sendEmail({
        to: driverUser.rows[0].email,
        subject: `Load Assigned`,
        html: `<h2>Load Assigned</h2><p>Hi ${driverUser.rows[0].full_name}, a new load has been assigned to you.</p>`,
      }).catch(()=>{});
    }

    await client.commit();
    emitLoadUpdate({ type: 'LOAD_ASSIGNED', loadId: id, driverId: driver_id });
    res.json({ success: true, message: 'Driver assigned successfully' });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── UPDATE LOAD STATUS ────────────────────────────────────────
exports.updateLoadStatus = async (req, res, next) => {
  const client = await getClient();
  try {
    const { id }                  = req.params;
    const { status, progress, note } = req.body;

    const loadRes = await client.query('SELECT * FROM loads WHERE id = $1', [id]);
    if (!loadRes.rows.length) {
      await client.rollback();
      return res.status(404).json({ success: false, message: 'Load not found' });
    }
    const load = loadRes.rows[0];

    if (req.user.role === 'driver') {
      const driverRes = await client.query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
      if (!driverRes.rows.length || String(driverRes.rows[0].id) !== String(load.driver_id)) {
        await client.rollback();
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
    }

    const newProgress = status === 'delivered' ? 100 : (progress !== undefined ? parseInt(progress) : null);
    const deliveredAt = status === 'delivered' ? 'SYSDATETIMEOFFSET()' : null;

    await client.query(
      `UPDATE loads SET
         status       = $1,
         progress     = CASE WHEN $2 IS NOT NULL THEN $2 ELSE progress END,
         delivered_at = CASE WHEN $1 = 'delivered' THEN SYSDATETIMEOFFSET() ELSE delivered_at END,
         updated_at   = SYSDATETIMEOFFSET()
       WHERE id = $3`,
      [status, newProgress, id]
    );
    await client.query(
      `INSERT INTO load_status_history (load_id, old_status, new_status, changed_by, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, load.status, status, req.user.id, note||null]
    );

    if (load.customer_email) {
      sendEmail({
        to: load.customer_email,
        subject: `Load ${load.load_number} status update`,
        html: `<p>Your load <b>${load.load_number}</b> is now <b>${status.toUpperCase()}</b>.</p>`,
      }).catch(()=>{});
    }

    await client.commit();
    emitLoadUpdate({ type: 'STATUS_UPDATED', loadId: id, status, progress: newProgress });
    res.json({ success: true, message: 'Status updated', data: { id, status, progress: newProgress } });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── UPDATE LOAD DETAILS ───────────────────────────────────────
exports.updateLoad = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { from_location, to_location, cargo_type, weight_tonnes,
            revenue, pickup_date, customer_name, customer_phone, customer_email, notes } = req.body;
    await query(
      `UPDATE loads SET
         from_location  = ISNULL($1, from_location),
         to_location    = ISNULL($2, to_location),
         cargo_type     = ISNULL($3, cargo_type),
         weight_tonnes  = ISNULL($4, weight_tonnes),
         revenue        = ISNULL($5, revenue),
         pickup_date    = ISNULL($6, pickup_date),
         customer_name  = ISNULL($7, customer_name),
         customer_phone = ISNULL($8, customer_phone),
         customer_email = ISNULL($9, customer_email),
         notes          = ISNULL($10, notes),
         updated_at     = SYSDATETIMEOFFSET()
       WHERE id = $11`,
      [from_location||null, to_location||null, cargo_type||null,
       weight_tonnes ? parseFloat(weight_tonnes) : null,
       revenue ? parseFloat(revenue) : null,
       pickup_date||null, customer_name||null, customer_phone||null,
       customer_email||null, notes||null, id]
    );
    res.json({ success: true, message: 'Load updated' });
  } catch (err) { next(err); }
};

// ── DELETE LOAD ───────────────────────────────────────────────
exports.deleteLoad = async (req, res, next) => {
  try {
    await query('DELETE FROM loads WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Load deleted' });
  } catch (err) { next(err); }
};

// ── DASHBOARD STATS ───────────────────────────────────────────
exports.getDashboardStats = async (req, res, next) => {
  try {
    const stats = await query(`
      SELECT
        (SELECT COUNT(*) FROM drivers WHERE status != 'suspended') AS total_drivers,
        (SELECT COUNT(*) FROM drivers WHERE status = 'on-route')   AS on_route_drivers,
        SUM(CASE WHEN status IN ('assigned','transit')  THEN 1 ELSE 0 END) AS active_loads,
        SUM(CASE WHEN status = 'delivered'              THEN 1 ELSE 0 END) AS delivered_loads,
        SUM(CASE WHEN status = 'pending'                THEN 1 ELSE 0 END) AS pending_loads,
        SUM(CASE WHEN status = 'failed'                 THEN 1 ELSE 0 END) AS failed_loads,
        ISNULL(SUM(CASE WHEN status = 'delivered' THEN revenue ELSE 0 END), 0) AS total_revenue,
        ISNULL(SUM(CASE WHEN status = 'delivered'
          AND YEAR(delivered_at) = YEAR(GETDATE())
          AND MONTH(delivered_at) = MONTH(GETDATE()) THEN revenue ELSE 0 END), 0) AS monthly_revenue,
        (SELECT COUNT(*) FROM quotes WHERE status = 'pending') AS pending_quotes
      FROM loads
    `);

    const byStatus = await query(`
      SELECT status, COUNT(*) AS count FROM loads GROUP BY status
    `);

    const recentLoads = await query(`
      SELECT TOP 10 l.id, l.load_number, l.from_location, l.to_location, l.status, l.created_at,
             u.full_name AS driver_name
      FROM loads l
      LEFT JOIN drivers d ON d.id = l.driver_id
      LEFT JOIN users u ON u.id = d.user_id
      ORDER BY l.created_at DESC
    `);

    res.json({
      success: true,
      data: { stats: stats.rows[0], byStatus: byStatus.rows, recentLoads: recentLoads.rows },
    });
  } catch (err) { next(err); }
};
