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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function linkify(line) {
  return escapeHtml(line).replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" style="color:#8A6A3A;text-decoration:underline;">$1</a>'
  );
}

export function buildEmailHtml({ heading, text, ctaText, ctaUrl }) {
  const paragraphs = String(text || '')
    .split('\n')
    .map((line) => (line.trim()
      ? `<p style="margin:0 0 12px;color:#4A453D;font-size:15px;line-height:1.65;">${linkify(line)}</p>`
      : '<div style="height:8px;line-height:8px;">&nbsp;</div>'))
    .join('');
  const button = ctaText && ctaUrl
    ? `<div style="margin:26px 0 8px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#2F2C27;color:#FCFAF6;text-decoration:none;padding:13px 22px;border-radius:999px;font-weight:700;font-size:14px;">${escapeHtml(ctaText)}</a></div>`
    : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#F4EFE7;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4EFE7;">
      <tr>
        <td align="center" style="padding:28px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FCFAF6;border:1px solid #E8E1D6;border-radius:18px;overflow:hidden;">
            <tr>
              <td style="background:#2F2C27;padding:20px 24px;">
                <p style="margin:0;color:#FCFAF6;font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:700;letter-spacing:0.3px;">Cherish Wish</p>
                <p style="margin:4px 0 0;color:#C7A36A;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.4px;text-transform:uppercase;">A registry made of wishes</p>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 24px 18px;font-family:Arial,Helvetica,sans-serif;">
                <h1 style="margin:0 0 18px;color:#2F2C27;font-size:22px;line-height:1.3;font-weight:700;">${escapeHtml(heading || 'Cherish Wish')}</h1>
                ${paragraphs}
                ${button}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px 22px;border-top:1px solid #E8E1D6;">
                <p style="margin:0;color:#8A8378;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;">Sent with love from Cherish Wish. Please do not reply directly to this automated message.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function emailConfigured() {
  return !!transporter;
}

export async function sendEmail({ to, subject, text, html, heading, ctaText, ctaUrl, replyTo }) {
  if (!transporter) return { sent: false, reason: 'not-configured' };
  if (!to) return { sent: false, reason: 'missing-recipient' };
  try {
    await transporter.sendMail({
      from: FROM,
      to,
      subject,
      text,
      html: html || buildEmailHtml({ heading: heading || subject, text, ctaText, ctaUrl }),
      ...(replyTo ? { replyTo } : {})
    });
    return { sent: true };
  } catch (err) {
    console.error(`Email to ${to} failed: ${err.message}`);
    return { sent: false, reason: 'send-failed' };
  }
}
