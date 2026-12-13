'use strict';
/**
 * Email stub: logs/skips unless SMTP env is configured.
 * nodemailer is an OPTIONAL dependency — only required when SMTP_HOST is set,
 * so the API never fails to boot because of email configuration.
 */
async function sendMail({ to, subject, text }) {
  if (!process.env.SMTP_HOST) {
    console.log(`[mailer] skipped (SMTP not configured): "${subject}" -> ${to}`);
    return { skipped: true };
  }
  let nodemailer;
  try {
    nodemailer = require('nodemailer'); // eslint-disable-line global-require
  } catch {
    console.error('[mailer] SMTP_HOST is set but nodemailer is not installed. Run: npm install nodemailer');
    return { skipped: true, error: 'nodemailer not installed' };
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM || 'AZ Fashion Store <no-reply@azfashion.pk>',
    to,
    subject,
    text,
  });
  return { sent: true };
}

module.exports = { sendMail };
