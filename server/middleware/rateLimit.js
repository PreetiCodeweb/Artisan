const rateLimit = require('express-rate-limit');

// Admin login — the most sensitive endpoint on the site. Tight limit to
// make password brute-forcing impractical.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
});

// Public form submissions (contact, commission request) — generous enough
// for a real visitor, tight enough to stop inbox-flooding scripts.
const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions from this device. Please try again later.' },
});

// Checkout — a bit tighter than general form limiter since it touches
// payment creation.
const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many checkout attempts. Please try again shortly.' },
});

module.exports = { loginLimiter, formLimiter, checkoutLimiter };
