import nodemailer from 'nodemailer';

const SMTP_URL = String(process.env.SMTP_URL || '').trim();
const FROM = String(process.env.EMAIL_FROM || 'Cherish Wish <no-reply@cherishwish.com>').trim();

let transporter = null;
if (SMTP_URL) {
  try {
    transporter = nodemailer.createTransport(SMTP_URL);
  } catch (err) {
    console.error(`Could not configure email delivery: ${err.message}`);
  }
}

export function emailConfigured() {
  return !!transporter;
}

export async function sendEmail({ to, subject, text, replyTo }) {
  if (!transporter) return { sent: false, reason: 'not-configured' };
  if (!to) return { sent: false, reason: 'missing-recipient' };
  try {
    await transporter.sendMail({
      from: FROM,
      to,
      subject,
      text,
      ...(replyTo ? { replyTo } : {})
    });
    return { sent: true };
  } catch (err) {
    console.error(`Email to ${to} failed: ${err.message}`);
    return { sent: false, reason: 'send-failed' };
  }
}
