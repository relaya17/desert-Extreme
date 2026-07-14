import nodemailer from 'nodemailer';

const env = import.meta.env ?? process.env;

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  const user = env.GMAIL_USER;
  const pass = env.GMAIL_APP_PASSWORD;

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
 * משמש גם ע"י חלק א' (חשבונית מתשלום באתר) וגם ע"י חלק ב' (חשבוניות ספקים).
 *
 * @param {Object} params
 * @param {string} params.subject
 * @param {string} params.text
 * @param {{filename: string, content: Buffer}[]} [params.attachments]
 */
export async function sendToAccountant({ subject, text, attachments = [] }) {
  const to = env.ACCOUNTANT_EMAIL;
  if (!to) {
    throw new Error('חסר ACCOUNTANT_EMAIL - יש להגדיר את כתובת המייל של הרו"ח ב-.env');
  }

  const t = getTransporter();

  await t.sendMail({
    from: env.GMAIL_USER,
    to,
    subject,
    text,
    attachments,
  });
}
