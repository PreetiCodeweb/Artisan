const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { db, nextId, nowISO } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { sendMail } = require('../utils/mailer');
const { isValidEmail, isValidPhone, escapeHtml } = require('../utils/validate');
const { serializeCommission } = require('../utils/serialize');
const { formLimiter } = require('../middleware/rateLimit');

const router = express.Router();

const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Same image-only restriction as the artworks admin uploader — this form is
// public, so an unrestricted upload here would let anyone drop arbitrary
// files (including executable/script content) onto the server.
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ALLOWED_MIME.includes(file.mimetype);
    cb(ok ? null : new Error('Only JPG, PNG, or WEBP images are allowed.'), ok);
  },
});

// POST /api/commissions — public, submitted from the Commission page
router.post('/', formLimiter, upload.single('referenceImage'), async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.email || !b.phone || !b.artworkType) {
    return res.status(400).json({ error: 'Name, email, phone, and artwork type are required.' });
  }
  if (!isValidEmail(b.email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!isValidPhone(b.phone)) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' });
  }

  const id = nextId('cm');
  const now = nowISO();
  const row = {
    id,
    name: b.name,
    email: b.email,
    phone: b.phone,
    artwork_type: b.artworkType,
    preferred_size: b.preferredSize || '',
    budget: b.budget || '',
    deadline: b.deadline || '',
    notes: b.notes || '',
    reference_image: req.file ? `/uploads/${req.file.filename}` : null,
    status: 'new',
    created_at: now,
  };

  db.prepare(
    `INSERT INTO commissions
      (id, name, email, phone, artwork_type, preferred_size, budget, deadline, notes,
       reference_image, status, created_at)
     VALUES (@id, @name, @email, @phone, @artwork_type, @preferred_size, @budget, @deadline,
             @notes, @reference_image, @status, @created_at)`
  ).run(row);

  const adminEmail = process.env.ADMIN_EMAIL || 'sasmalpreeti@gmail.com';
  await sendMail({
    to: adminEmail,
    subject: `New commission request from ${b.name}`,
    html: `
      <h2>New Commission Request</h2>
      <p><b>Name:</b> ${escapeHtml(b.name)}</p>
      <p><b>Email:</b> ${escapeHtml(b.email)}</p>
      <p><b>Phone:</b> ${escapeHtml(b.phone)}</p>
      <p><b>Type:</b> ${escapeHtml(b.artworkType)}</p>
      <p><b>Preferred size:</b> ${escapeHtml(b.preferredSize)}</p>
      <p><b>Budget:</b> ${escapeHtml(b.budget)}</p>
      <p><b>Deadline:</b> ${escapeHtml(b.deadline)}</p>
      <p><b>Notes:</b> ${escapeHtml(b.notes)}</p>
    `,
  });

  res.status(201).json({
    message: 'Thank you for your request. I will contact you within 24 hours.',
    commission: serializeCommission(db.prepare('SELECT * FROM commissions WHERE id = ?').get(id)),
  });
});

// GET /api/commissions — admin only
router.get('/', requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT * FROM commissions ORDER BY datetime(created_at) DESC').all();
  res.json(rows.map(serializeCommission));
});

// PUT /api/commissions/admin/:id — update status (new / contacted / in_progress / completed / declined)
router.put('/admin/:id', requireAdmin, (req, res) => {
  const existing = db.prepare('SELECT * FROM commissions WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Commission not found.' });

  const allowed = ['new', 'contacted', 'in_progress', 'completed', 'declined'];
  if (req.body.status && allowed.includes(req.body.status)) {
    db.prepare('UPDATE commissions SET status = ? WHERE id = ?').run(req.body.status, existing.id);
  }
  res.json(serializeCommission(db.prepare('SELECT * FROM commissions WHERE id = ?').get(existing.id)));
});

module.exports = router;
