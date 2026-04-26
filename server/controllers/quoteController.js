const { query, getClient } = require('../config/db');
const { sendEmail }        = require('../utils/email');
const { emitLoadUpdate }   = require('../socket/socketManager');

// ── Pricing config ───────────────────────────────────────────
// Base rate per tonne per km (Rs). Cargo multipliers adjust for value/risk.
const BASE_RATE_PER_TONNE_KM = 12; // Rs 12 per tonne per km
const CARGO_MULTIPLIER = {
  Electronics: 1.8, Machinery: 1.6, Chemicals: 1.5,
  Furniture: 1.3, 'Food Items': 1.2, Textiles: 1.1, Other: 1.0
};
const MIN_QUOTE = 2000; // minimum quote in Rs

/**
 * Get driving distance between two locations using Google Maps Distance Matrix API.
 * Falls back to straight-line estimate if API key not set or call fails.
 */
const getDistanceKm = async (from, to) => {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    // Fallback: rough estimate using known Pakistani city coords
    // Returns null so caller knows it's estimated
    return null;
  }
  try {
    const url = `https://maps.googleapis.com/maps/api/distancematrix/json` +
      `?origins=${encodeURIComponent(from + ', Pakistan')}` +
      `&destinations=${encodeURIComponent(to + ', Pakistan')}` +
      `&key=${apiKey}`;
    const resp = await fetch(url);
    const data = await resp.json();
    if (data.status === 'OK' && data.rows[0]?.elements[0]?.status === 'OK') {
      return data.rows[0].elements[0].distance.value / 1000; // metres → km
    }
    return null;
  } catch { return null; }
};

/**
 * Fallback distance table for major Pakistani cities (straight-line km, ×1.3 for road).
 * Used when Google Maps API key is not configured.
 */
const CITY_COORDS = {
  lahore: [31.5497, 74.3436], karachi: [24.8607, 67.0011], islamabad: [33.6844, 73.0479],
  rawalpindi: [33.5651, 73.0169], faisalabad: [31.4504, 73.135], multan: [30.1575, 71.5249],
  peshawar: [34.0151, 71.5249], quetta: [30.1798, 66.975], sialkot: [32.4945, 74.5229],
  gujranwala: [32.1877, 74.1945], hyderabad: [25.396, 68.3578], sukkur: [27.7052, 68.8574],
};

const fallbackDistanceKm = (from, to) => {
  const fKey = from.toLowerCase().split(/[,\s]/)[0];
  const tKey = to.toLowerCase().split(/[,\s]/)[0];
  const fc = Object.entries(CITY_COORDS).find(([k]) => fKey.includes(k) || k.includes(fKey));
  const tc = Object.entries(CITY_COORDS).find(([k]) => tKey.includes(k) || k.includes(tKey));
  if (!fc || !tc) return 300; // default 300km if cities unknown
  const [lat1, lon1] = fc[1], [lat2, lon2] = tc[1];
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLon/2)**2;
  const straight = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return Math.round(straight * 1.35); // road distance ≈ 1.35× straight line
};

/**
 * Calculate quote price range from distance and weight.
 * Returns { low, high, distanceKm, isEstimated }
 */
const calculateQuotePrice = async (from, to, cargo_type, weight_tonnes) => {
  let distanceKm = await getDistanceKm(from, to);
  const isEstimated = distanceKm === null;
  if (isEstimated) distanceKm = fallbackDistanceKm(from, to);

  const multiplier = CARGO_MULTIPLIER[cargo_type] || 1.0;
  const base = parseFloat(weight_tonnes) * distanceKm * BASE_RATE_PER_TONNE_KM * multiplier;
  const capped = Math.max(base, MIN_QUOTE);
  return {
    low:         Math.round(capped * 0.9),
    high:        Math.round(capped * 1.1),
    distanceKm:  Math.round(distanceKm),
    isEstimated,
  };
};

const genQuoteNumber = async (client) => {
  const dateStr = new Date().toISOString().slice(0,10).replace(/-/g,'');
  const res = await client.query("SELECT COUNT(*) AS cnt FROM quotes WHERE quote_number LIKE $1", [`QT-${dateStr}-%`]);
  return `QT-${dateStr}-${String(parseInt(res.rows[0].cnt)+1).padStart(3,'0')}`;
};

// ── SUBMIT QUOTE (public) ─────────────────────────────────────
exports.submitQuote = async (req, res, next) => {
  const client = await getClient();
  try {
    const { from_location, to_location, cargo_type, weight_tonnes, preferred_date,
            customer_name, customer_email, customer_phone, notes } = req.body;

    const { low, high, distanceKm, isEstimated } = await calculateQuotePrice(from_location, to_location, cargo_type, weight_tonnes);
    const quote_number = await genQuoteNumber(client);

    const result = await client.query(
      `INSERT INTO quotes (quote_number, from_location, to_location, cargo_type, weight_tonnes,
         preferred_date, customer_name, customer_email, customer_phone, notes,
         estimated_low, estimated_high, distance_km)
       OUTPUT INSERTED.*
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [quote_number, from_location, to_location, cargo_type, parseFloat(weight_tonnes),
       preferred_date||null, customer_name, customer_email, customer_phone||null, notes||null,
       low, high, distanceKm]
    );
    await client.commit();

    sendEmail({
      to: customer_email,
      subject: `Quote ${quote_number} Received — SwiftHaul`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
          <div style="background:#1a1f36;padding:24px;text-align:center">
            <h1 style="color:#fff;margin:0">🚛 SwiftHaul</h1>
          </div>
          <div style="padding:28px;background:#fff">
            <h2 style="color:#1a1f36">Quote Received!</h2>
            <p>Hi <b>${customer_name}</b>, we have received your quote request.</p>
            <div style="background:#f0fdf4;border-radius:8px;padding:20px;margin:16px 0;text-align:center">
              <div style="font-size:13px;color:#16a34a;font-weight:600;margin-bottom:8px">ESTIMATED PRICE</div>
              <div style="font-size:32px;font-weight:800;color:#1a1f36">Rs ${low.toLocaleString()} – Rs ${high.toLocaleString()}</div>
              <div style="font-size:13px;color:#666;margin-top:8px">${from_location} → ${to_location} · ~${distanceKm} km${isEstimated?' (estimated)':''}</div>
            </div>
            <table style="width:100%;border-collapse:collapse">
              <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Quote ID</td><td style="padding:10px">${quote_number}</td></tr>
              <tr><td style="padding:10px;font-weight:bold">Cargo</td><td style="padding:10px">${cargo_type} · ${Math.round(parseFloat(weight_tonnes)*1000)} kg</td></tr>
              <tr style="background:#f5f7fa"><td style="padding:10px;font-weight:bold">Route</td><td style="padding:10px">${from_location} → ${to_location}</td></tr>
              ${preferred_date ? `<tr><td style="padding:10px;font-weight:bold">Preferred Date</td><td style="padding:10px">${new Date(preferred_date).toDateString()}</td></tr>` : ''}
            </table>
            <p style="color:#666;margin-top:16px">Our team will review your request and contact you shortly to confirm.</p>
          </div>
          <div style="background:#f5f7fa;padding:16px;text-align:center;font-size:12px;color:#888">SwiftHaul Operations · ops@swifthaul.pk</div>
        </div>`,
    }).catch(()=>{});

    res.status(201).json({ success: true, message: 'Quote submitted', data: result.rows[0] });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── GET ALL QUOTES (admin) ────────────────────────────────────
exports.getAllQuotes = async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const offset     = (page - 1) * limit;
    const conditions = [];
    const params     = [];

    if (status) { params.push(status); conditions.push(`q.status = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      const p = params.length;
      conditions.push(`(q.quote_number LIKE $${p} OR q.customer_name LIKE $${p} OR q.customer_email LIKE $${p})`);
    }
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const countRes = await query(`SELECT COUNT(*) AS total FROM quotes q ${where}`, params);
    const total    = parseInt(countRes.rows[0].total) || 0;

    params.push(parseInt(offset), parseInt(limit));
    const result = await query(
      `SELECT * FROM quotes q ${where} ORDER BY created_at DESC
       OFFSET $${params.length-1} ROWS FETCH NEXT $${params.length} ROWS ONLY`,
      params
    );
    res.json({ success: true, data: result.rows, pagination: { page:+page, limit:+limit, total } });
  } catch (err) { next(err); }
};

// ── APPROVE QUOTE → CREATE LOAD ───────────────────────────────
exports.approveQuote = async (req, res, next) => {
  const client = await getClient();
  try {
    const { id } = req.params;
    const quoteRes = await client.query('SELECT * FROM quotes WHERE id = $1', [id]);
    if (!quoteRes.rows.length) { await client.rollback(); return res.status(404).json({ success:false, message:'Quote not found' }); }
    const q = quoteRes.rows[0];
    if (q.status !== 'pending') { await client.rollback(); return res.status(400).json({ success:false, message:'Quote already processed' }); }

    const dateStr  = new Date().toISOString().slice(0,10).replace(/-/g,'');
    const seqRes   = await client.query("SELECT COUNT(*) AS cnt FROM loads WHERE load_number LIKE $1", [`LD-${dateStr}-%`]);
    const load_number = `LD-${dateStr}-${String(parseInt(seqRes.rows[0].cnt)+1).padStart(3,'0')}`;

    const loadRes = await client.query(
      `INSERT INTO loads (load_number, from_location, to_location, cargo_type, weight_tonnes,
         revenue, pickup_date, customer_name, customer_phone, customer_email, distance_km, status)
       OUTPUT INSERTED.*
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')`,
      [load_number, q.from_location, q.to_location, q.cargo_type, q.weight_tonnes,
       q.estimated_high, q.preferred_date, q.customer_name, q.customer_phone, q.customer_email,
       q.distance_km || null]
    );
    const load = loadRes.rows[0];

    await client.query(`UPDATE quotes SET status='approved', load_id=$1, updated_at=SYSDATETIMEOFFSET() WHERE id=$2`, [load.id, id]);
    await client.query(
      `INSERT INTO load_status_history (load_id, new_status, changed_by, note) VALUES ($1,'pending',$2,'Created from quote')`,
      [load.id, req.user.id]
    );

    sendEmail({
      to: q.customer_email,
      subject: `Quote ${q.quote_number} Approved`,
      html: `<h2>Quote Approved!</h2><p>Load <b>${load_number}</b> created. A driver will be assigned shortly.</p>`,
    }).catch(()=>{});

    await client.commit();
    emitLoadUpdate({ type: 'LOAD_CREATED', load });
    res.json({ success: true, message: 'Quote approved, load created', data: load });
  } catch (err) {
    await client.rollback();
    next(err);
  }
};

// ── PRICE PREVIEW (public, no auth) ──────────────────────────
exports.pricePreview = async (req, res, next) => {
  try {
    const { from, to, cargo_type, weight_tonnes } = req.query;
    if (!from || !to || !weight_tonnes) {
      return res.status(400).json({ success: false, message: 'from, to and weight_tonnes required' });
    }
    const result = await calculateQuotePrice(from, to, cargo_type || 'Other', parseFloat(weight_tonnes));
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};

// ── REJECT QUOTE ──────────────────────────────────────────────
exports.rejectQuote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const res2 = await query(
      `UPDATE quotes SET status='rejected', rejected_reason=$1, updated_at=SYSDATETIMEOFFSET()
       OUTPUT INSERTED.*
       WHERE id=$2`,
      [req.body.reason||null, id]
    );
    if (!res2.rows.length) return res.status(404).json({ success:false, message:'Quote not found' });
    const q = res2.rows[0];
    sendEmail({
      to: q.customer_email,
      subject: `Quote ${q.quote_number} Update`,
      html: `<h2>Quote Not Available</h2><p>We cannot fulfil your quote at this time.${q.rejected_reason ? ' Reason: '+q.rejected_reason : ''}</p>`,
    }).catch(()=>{});
    res.json({ success: true, message: 'Quote rejected' });
  } catch (err) { next(err); }
};
