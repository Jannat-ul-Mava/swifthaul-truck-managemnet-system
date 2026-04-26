const { query, getClient }        = require('../config/db');
const { sendEmail }               = require('../utils/email');
const { emitLoadUpdate }          = require('../socket/socketManager');
const { createPaymentsForLoad }   = require('./paymentController');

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

    params.push(parseInt(offset), parseInt(limit));
    const result = await query(
      `SELECT l.*, u.full_name AS driver_name, u.phone AS driver_phone
       FROM loads l
       LEFT JOIN drivers d ON d.id = l.driver_id
       LEFT JOIN users u ON u.id = d.user_id
       ${where}
       ORDER BY l.created_at DESC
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

    // If no truck owner set yet, assign the driver as owner too (they're using their own truck by default)
    const { truck_owner_id } = req.body;
    const effectiveOwnerId = truck_owner_id || loadRes.rows[0].truck_owner_id || driver_id;

    await client.query(
      `UPDATE loads SET driver_id = $1, truck_owner_id = $2, status = 'assigned', assigned_at = SYSDATETIMEOFFSET() WHERE id = $3`,
      [driver_id, effectiveOwnerId, id]
    );
    await client.query(`UPDATE drivers SET total_loads = total_loads + 1 WHERE id = $1`, [driver_id]);
    await client.query(
      `INSERT INTO load_status_history (load_id, old_status, new_status, changed_by, note)
       VALUES ($1, $2, 'assigned', $3, 'Driver assigned')`,
      [id, oldStatus, req.user.id]
    );

    const loadInfo = loadRes.rows[0];
    const driverUser = await client.query(
      `SELECT u.email, u.full_name, d.truck_type, d.truck_plate FROM users u JOIN drivers d ON d.user_id = u.id WHERE d.id = $1`,
      [driver_id]
    );
    if (driverUser.rows.length) {
      const du = driverUser.rows[0];
      sendEmail({
        to: du.email,
        subject: `New Load Assigned: ${loadInfo.load_number} — SwiftHaul`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
            <div style="background:#1a1f36;padding:24px;text-align:center">
              <h1 style="color:#fff;margin:0">🚛 SwiftHaul</h1>
            </div>
            <div style="padding:28px;background:#fff">
              <h2 style="color:#1a1f36">New Load Assigned!</h2>
              <p>Hi <b>${du.full_name}</b>, a new load has been assigned to you.</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0">
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Load ID</td><td style="padding:10px">${loadInfo.load_number}</td></tr>
                <tr><td style="padding:10px;font-weight:bold">Route</td><td style="padding:10px">${loadInfo.from_location} → ${loadInfo.to_location}</td></tr>
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Cargo</td><td style="padding:10px">${loadInfo.cargo_type} · ${loadInfo.weight_tonnes}t</td></tr>
                <tr><td style="padding:10px;font-weight:bold">Pickup Date</td><td style="padding:10px">${loadInfo.pickup_date ? new Date(loadInfo.pickup_date).toDateString() : 'TBD'}</td></tr>
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Truck</td><td style="padding:10px">${du.truck_type || 'N/A'} · ${du.truck_plate || 'N/A'}</td></tr>
              </table>
              <p style="color:#666">Log into your driver portal to view full details and start the trip when ready.</p>
            </div>
            <div style="background:#f5f7fa;padding:16px;text-align:center;font-size:12px;color:#888">
              SwiftHaul Operations · ops@swifthaul.pk
            </div>
          </div>`,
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

    // Get updated load for payment creation and emails
    const updatedLoadRes = await client.query('SELECT * FROM loads WHERE id = $1', [id]);
    const updatedLoad = updatedLoadRes.rows[0];

    // Get driver info for email
    let driverEmail = null, driverName = null;
    if (updatedLoad.driver_id) {
      const drInfo = await client.query(
        `SELECT u.email, u.full_name FROM users u JOIN drivers d ON d.user_id = u.id WHERE d.id = $1`,
        [updatedLoad.driver_id]
      );
      if (drInfo.rows.length) { driverEmail = drInfo.rows[0].email; driverName = drInfo.rows[0].full_name; }
    }

    // On delivery: create payment records and update driver stats
    if (status === 'delivered') {
      await createPaymentsForLoad(client, updatedLoad);
      if (updatedLoad.driver_id) {
        await client.query(
          `UPDATE drivers SET total_loads = total_loads + 1, status = 'active', availability = 1 WHERE id = $1`,
          [updatedLoad.driver_id]
        );
      }
    }
    // On transit: mark driver as on-route
    if (status === 'transit' && updatedLoad.driver_id) {
      await client.query(
        `UPDATE drivers SET status = 'on-route', availability = 0 WHERE id = $1`,
        [updatedLoad.driver_id]
      );
    }

    // Email to customer
    const statusLabels = { transit: 'In Transit 🚛', delivered: 'Delivered ✅', assigned: 'Driver Assigned', failed: 'Failed ❌' };
    if (load.customer_email) {
      const isDelivered = status === 'delivered';
      sendEmail({
        to: load.customer_email,
        subject: `Load ${load.load_number} is now ${statusLabels[status] || status} — SwiftHaul`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
            <div style="background:#1a1f36;padding:24px;text-align:center">
              <h1 style="color:#fff;margin:0">🚛 SwiftHaul</h1>
            </div>
            <div style="padding:28px;background:#fff">
              <h2 style="color:#1a1f36">Load Status Update</h2>
              <p>Your load <b>${load.load_number}</b> status has been updated.</p>
              <div style="background:${isDelivered?'#f0fdf4':'#eff6ff'};border-radius:8px;padding:16px;margin:16px 0;text-align:center">
                <div style="font-size:32px">${isDelivered?'✅':'🚛'}</div>
                <div style="font-size:22px;font-weight:bold;color:${isDelivered?'#16a34a':'#1d4ed8'};margin-top:8px">
                  ${statusLabels[status] || status.toUpperCase()}
                </div>
              </div>
              <table style="width:100%;border-collapse:collapse">
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Load ID</td><td style="padding:10px">${load.load_number}</td></tr>
                <tr><td style="padding:10px;font-weight:bold">Route</td><td style="padding:10px">${load.from_location} → ${load.to_location}</td></tr>
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Cargo</td><td style="padding:10px">${load.cargo_type}</td></tr>
                ${isDelivered ? `<tr><td style="padding:10px;font-weight:bold">Delivered</td><td style="padding:10px">${new Date().toDateString()}</td></tr>` : ''}
              </table>
              ${isDelivered ? '<p style="color:#16a34a;font-weight:bold">Thank you for choosing SwiftHaul! 🎉</p>' : '<p style="color:#666">We will keep you updated as your load progresses.</p>'}
            </div>
            <div style="background:#f5f7fa;padding:16px;text-align:center;font-size:12px;color:#888">SwiftHaul Operations · ops@swifthaul.pk</div>
          </div>`,
      }).catch(()=>{});
    }

    // Email to driver on transit start and delivery
    if (driverEmail && (status === 'transit' || status === 'delivered')) {
      const isDelivered = status === 'delivered';
      sendEmail({
        to: driverEmail,
        subject: isDelivered
          ? `Load ${load.load_number} Delivered — Payment Pending — SwiftHaul`
          : `Trip Started: ${load.load_number} — SwiftHaul`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
            <div style="background:#1a1f36;padding:24px;text-align:center">
              <h1 style="color:#fff;margin:0">🚛 SwiftHaul</h1>
            </div>
            <div style="padding:28px;background:#fff">
              <h2 style="color:#1a1f36">${isDelivered ? 'Load Delivered — Great Work!' : 'Trip Started!'}</h2>
              <p>Hi <b>${driverName}</b>, ${isDelivered
                ? 'your delivery has been marked complete. Payment will be processed shortly.'
                : 'your trip has started. Drive safe!'}</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0">
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Load</td><td style="padding:10px">${load.load_number}</td></tr>
                <tr><td style="padding:10px;font-weight:bold">Route</td><td style="padding:10px">${load.from_location} → ${load.to_location}</td></tr>
                <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Cargo</td><td style="padding:10px">${load.cargo_type} · ${load.weight_tonnes}t</td></tr>
                ${isDelivered ? `<tr><td style="padding:10px;font-weight:bold">Revenue</td><td style="padding:10px">Rs ${parseFloat(load.revenue||0).toLocaleString()}</td></tr>` : ''}
              </table>
              ${isDelivered ? '<p>Check your driver portal for your payment breakdown.</p>' : ''}
            </div>
            <div style="background:#f5f7fa;padding:16px;text-align:center;font-size:12px;color:#888">SwiftHaul Operations · ops@swifthaul.pk</div>
          </div>`,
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
