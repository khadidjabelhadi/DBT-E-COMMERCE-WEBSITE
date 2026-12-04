'use strict';
// Optional e-mail notifications (contact messages, new orders, newsletter sign-ups).
// Configure SMTP_* and MAIL_TO in .env. Without them everything is still saved in the database.
const nodemailer = require('nodemailer');
let transporter;

function enabled() { return !!(process.env.SMTP_HOST && process.env.MAIL_TO); }

async function send({ subject, text, replyTo }) {
  if (!enabled()) return false;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
    });
  }
  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || process.env.MAIL_TO,
    to: process.env.MAIL_TO, replyTo, subject, text,
  });
  return true;
}
function notify(payload) { send(payload).catch((e) => console.error('[mail] could not send e-mail:', e.message)); }

module.exports = { enabled, send, notify };
