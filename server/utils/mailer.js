// Email utility. Uses nodemailer with SMTP credentials from .env.
//
// If SMTP_* env vars aren't set, this logs to the console instead of
// throwing — so the rest of the site keeps working even before you've
// set up an email account. See README.md > "Connecting email" for setup.

const nodemailer = require('nodemailer');

const isConfigured =
  !!process.env.SMTP_HOST &&
  !!process.env.SMTP_USER &&
  !!process.env.SMTP_PASS;

let transporter = null;
if (isConfigured) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendMail({ to, subject, html }) {
  if (!transporter) {
    console.log('--- EMAIL (SMTP not configured, printing instead) ---');
    console.log('To:', to);
    console.log('Subject:', subject);
    console.log(html.replace(/<[^>]+>/g, ' '));
    console.log('-------------------------------------------------------');
    return { sent: false, reason: 'smtp_not_configured' };
  }

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      html,
    });
    return { sent: true };
  } catch (err) {
    // Never let a failed notification email break the actual request
    // (order confirmation, commission submission, etc.) that triggered it.
    console.error('Email send failed:', err.message);
    return { sent: false, reason: 'send_error' };
  }
}

module.exports = { sendMail };
