// Small, dependency-free validation + escaping helpers.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Accepts Indian numbers with optional +91, spaces/dashes, 10-13 digits.
const PHONE_RE = /^[+]?[\d\s-]{10,15}$/;

function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim());
}

function isValidPhone(phone) {
  return typeof phone === 'string' && PHONE_RE.test(phone.trim());
}

/** Escapes text before it's interpolated into an HTML email body. */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = { isValidEmail, isValidPhone, escapeHtml };
