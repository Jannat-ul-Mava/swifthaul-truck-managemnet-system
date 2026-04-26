const { query } = require('../config/db');
const { sendEmail } = require('../utils/email');

exports.submitMessage = async (req, res, next) => {
  try {
    const { name, email, message } = req.body;
    await query(
      'INSERT INTO contact_messages (name, email, message) VALUES ($1, $2, $3)',
      [name, email, message]
    );
    sendEmail({
      to: process.env.EMAIL_USER,
      subject: `New contact message from ${name}`,
      html: `<p><b>From:</b> ${name} (${email})</p><p>${message}</p>`,
    }).catch(() => {});
    res.status(201).json({ success: true, message: 'Message sent successfully!' });
  } catch (err) { next(err); }
};

exports.getAllMessages = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const countRes = await query('SELECT COUNT(*) AS total FROM contact_messages');
    const total    = parseInt(countRes.rows[0].total) || 0;

    const result = await query(
      `SELECT * FROM contact_messages
       ORDER BY created_at DESC
       OFFSET $1 ROWS FETCH NEXT $2 ROWS ONLY`,
      [parseInt(offset), parseInt(limit)]
    );
    res.json({ success: true, data: result.rows, pagination: { page: +page, limit: +limit, total } });
  } catch (err) { next(err); }
};

exports.markRead = async (req, res, next) => {
  try {
    await query('UPDATE contact_messages SET is_read = 1 WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Marked as read' });
  } catch (err) { next(err); }
};
