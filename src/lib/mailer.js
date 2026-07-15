import nodemailer from 'nodemailer';
import { getEnv } from './env.js';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const user = getEnv('GMAIL_USER');
  const pass = getEnv('GMAIL_APP_PASSWORD');

  if (!user || !pass) {
    throw new Error(
      'חסרים GMAIL_USER / GMAIL_APP_PASSWORD - יש להגדיר ב-.env (App Password של חשבון הג׳ימייל, לא הסיסמה הרגילה)'
    );
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });

  return transporter;
}

/**
 * שולח מייל לרו"ח עם צירוף (אם קיים) של PDF.
 */
export async function sendToAccountant({ subject, text, attachments = [] }) {
  const to = getEnv('ACCOUNTANT_EMAIL');
  if (!to) {
    throw new Error('חסר ACCOUNTANT_EMAIL - יש להגדיר את כתובת המייל של הרו"ח ב-.env');
  }

  const t = getTransporter();

  await t.sendMail({
    from: getEnv('GMAIL_USER'),
    to,
    subject,
    text,
    attachments,
  });
}
