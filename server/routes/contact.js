const express = require('express');
const { db, nextId, nowISO } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');
const { isValidEmail, escapeHtml } = require('../utils/validate');
const { serializeMessage } = require('../utils/serialize');
const { formLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// POST /api/contact — the footer "Quick Enquiry" form
router.post('/', formLimiter, async (req, res) => {
  const { name, email, message } = req.body || {};
  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email are required.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  const id = nextId('msg');
  const now = nowISO();
  db.prepare(
    'INSERT INTO messages (id, name, email, message, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, name, email, message || '', now);

  const adminEmail = process.env.ADMIN_EMAIL || 'sasmalpreeti@gmail.com';
  await sendMail({
    to: adminEmail,
    subject: `New enquiry from ${name}`,
    html: `<p><b>Name:</b> ${escapeHtml(name)}</p><p><b>Email:</b> ${escapeHtml(
      email
    )}</p><p><b>Message:</b> ${escapeHtml(message || '(none)')}</p>`,
  });

  res.status(201).json({ message: "Thanks — I'll get back to you soon!" });
});

// GET /api/contact — admin only, view enquiries
router.get('/', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM messages ORDER BY datetime(created_at) DESC').all();
  res.json(rows.map(serializeMessage));
});

module.exports = router;
