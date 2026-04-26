const { query, getClient } = require('../config/db');

// GET all vehicles for the logged-in driver
exports.getMyVehicles = async (req, res, next) => {
  try {
    const dr = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!dr.rows.length) return res.json({ success: true, data: [] });
    const result = await query(
      'SELECT * FROM vehicles WHERE driver_id = $1 ORDER BY is_primary DESC, created_at ASC',
      [dr.rows[0].id]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) { next(err); }
};

// ADD a vehicle
exports.addVehicle = async (req, res, next) => {
  try {
    const { truck_type, truck_plate, capacity_tonnes } = req.body;
    if (!truck_type || !truck_plate) return res.status(400).json({ success: false, message: 'truck_type and truck_plate required' });

    const dr = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!dr.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });
    const driverId = dr.rows[0].id;

    // Check if this is their first vehicle → make it primary
    const count = await query('SELECT COUNT(*) AS cnt FROM vehicles WHERE driver_id = $1', [driverId]);
    const isPrimary = parseInt(count.rows[0].cnt) === 0 ? 1 : 0;

    const result = await query(
      `INSERT INTO vehicles (driver_id, truck_type, truck_plate, capacity_tonnes, is_primary)
       OUTPUT INSERTED.*
       VALUES ($1, $2, $3, $4, $5)`,
      [driverId, truck_type, truck_plate.toUpperCase(), parseFloat(capacity_tonnes) || 5.0, isPrimary]
    );
    res.status(201).json({ success: true, message: 'Vehicle added', data: result.rows[0] });
  } catch (err) {
    if (err.message?.includes('UNIQUE')) return res.status(400).json({ success: false, message: 'Truck plate already registered' });
    next(err);
  }
};

// SET primary vehicle
exports.setPrimary = async (req, res, next) => {
  try {
    const { id } = req.params;
    const dr = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!dr.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });
    const driverId = dr.rows[0].id;

    await query('UPDATE vehicles SET is_primary = 0 WHERE driver_id = $1', [driverId]);
    await query('UPDATE vehicles SET is_primary = 1 OUTPUT INSERTED.* WHERE id = $1 AND driver_id = $2', [id, driverId]);

    // Sync primary truck to drivers table
    const v = await query('SELECT * FROM vehicles WHERE id = $1', [id]);
    if (v.rows.length) {
      await query('UPDATE drivers SET truck_type = $1, truck_plate = $2 WHERE id = $3',
        [v.rows[0].truck_type, v.rows[0].truck_plate, driverId]);
    }
    res.json({ success: true, message: 'Primary vehicle updated' });
  } catch (err) { next(err); }
};

// DELETE a vehicle
exports.deleteVehicle = async (req, res, next) => {
  try {
    const { id } = req.params;
    const dr = await query('SELECT id FROM drivers WHERE user_id = $1', [req.user.id]);
    if (!dr.rows.length) return res.status(404).json({ success: false, message: 'Driver not found' });

    const v = await query('SELECT * FROM vehicles WHERE id = $1 AND driver_id = $2', [id, dr.rows[0].id]);
    if (!v.rows.length) return res.status(404).json({ success: false, message: 'Vehicle not found' });
    if (v.rows[0].is_primary) return res.status(400).json({ success: false, message: 'Cannot delete primary vehicle. Set another as primary first.' });

    await query('DELETE FROM vehicles WHERE id = $1', [id]);
    res.json({ success: true, message: 'Vehicle removed' });
  } catch (err) { next(err); }
};