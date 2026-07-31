const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { loginLimiter } = require('../middleware/rateLimit');

const router = express.Router();

// POST /api/admin/login — body: { password }
// The admin password hash lives in .env as ADMIN_PASSWORD_HASH (see README.md
// for how to generate it). There's only one admin account by design — this
// site belongs to a single artist, not a multi-user platform.
router.post('/login', loginLimiter, async (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Password is required.' });

  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash) {
    return res.status(500).json({
      error: 'Admin password is not configured. Set ADMIN_PASSWORD_HASH in .env — see README.md.',
    });
  }

  const valid = await bcrypt.compare(password, hash);
  if (!valid) return res.status(401).json({ error: 'Incorrect password.' });

  const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '12h' });
  res.json({ token });
});

module.exports = router;
