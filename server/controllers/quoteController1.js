const { query, getClient } = require('../config/db');
const { sendEmail }        = require('../utils/email');
const { emitLoadUpdate }   = require('../socket/socketManager');

const RATE_MAP = { Electronics:28, Furniture:20, Textiles:18, Machinery:35, 'Food Items':22, Chemicals:30, Other:25 };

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

    const rate  = RATE_MAP[cargo_type] || 25;
    const base  = parseFloat(weight_tonnes) * rate * 1000;
    const low   = Math.round(base * 0.9);
    const high  = Math.round(base * 1.1);
    const quote_number = await genQuoteNumber(client);

    const result = await client.query(
      `INSERT INTO quotes (quote_number, from_location, to_location, cargo_type, weight_tonnes,
         preferred_date, customer_name, customer_email, customer_phone, notes, estimated_low, estimated_high)
       OUTPUT INSERTED.*
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [quote_number, from_location, to_location, cargo_type, parseFloat(weight_tonnes),
       preferred_date||null, customer_name, customer_email, customer_phone||null, notes||null, low, high]
    );
    await client.commit();

    sendEmail({
      to: customer_email,
      subject: `Quote ${quote_number} received — SwiftHaul`,
      html: `<h2>Quote Received</h2><p>Hi ${customer_name}, estimated price: <b>₨${low.toLocaleString()} – ₨${high.toLocaleString()}</b>. We'll review shortly.</p>`,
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

    params.push(parseInt(limit), parseInt(offset));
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
         revenue, pickup_date, customer_name, customer_phone, customer_email, status)
       OUTPUT INSERTED.*
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending')`,
      [load_number, q.from_location, q.to_location, q.cargo_type, q.weight_tonnes,
       q.estimated_high, q.preferred_date, q.customer_name, q.customer_phone, q.customer_email]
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

// ── REJECT QUOTE ──────────────────────────────────────────────
exports.rejectQuote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const res2 = await query(
      `UPDATE quotes SET status='rejected', rejected_reason=$1, updated_at=SYSDATETIMEOFFSET()
       OUTPUT INSERTED.* WHERE id=$2`,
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
