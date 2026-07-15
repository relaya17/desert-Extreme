import { google } from 'googleapis';
import { getEnv } from './env.js';

/**
 * מחזיר לקוח Gmail API מאומת דרך OAuth2 (refresh token קבוע, שהופק פעם אחת
 * בעזרת scripts/get-gmail-refresh-token.mjs).
 */
function getGmailClient() {
  const clientId = getEnv('GMAIL_OAUTH_CLIENT_ID');
  const clientSecret = getEnv('GMAIL_OAUTH_CLIENT_SECRET');
  const refreshToken = getEnv('GMAIL_OAUTH_REFRESH_TOKEN');

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'חסרים GMAIL_OAUTH_CLIENT_ID / GMAIL_OAUTH_CLIENT_SECRET / GMAIL_OAUTH_REFRESH_TOKEN - ר׳ הוראות ב-scripts/get-gmail-refresh-token.mjs'
    );
  }

  const oAuth2Client = new google.auth.OAuth2(clientId, clientSecret);
  oAuth2Client.setCredentials({ refresh_token: refreshToken });

  return google.gmail({ version: 'v1', auth: oAuth2Client });
}

function getSupplierLabelName() {
  return getEnv('GMAIL_SUPPLIER_LABEL', 'ספקים');
}

/**
 * מוצא הודעות חדשות בתווית הספקים שיש להן צרופת PDF.
 */
export async function listNewSupplierMessages({ afterTimestamp } = {}) {
  const gmail = getGmailClient();
  const labelName = getSupplierLabelName();

  const labelsRes = await gmail.users.labels.list({ userId: 'me' });
  const label = labelsRes.data.labels?.find((l) => l.name === labelName);

  if (!label) {
    throw new Error(
      `לא נמצאה תווית בשם "${labelName}" בג'ימייל - יש ליצור אותה ידנית ב-Gmail ולתייג אליה מיילים של ספקים (או לשנות את GMAIL_SUPPLIER_LABEL בהתאם)`
    );
  }

  const afterClause = afterTimestamp
    ? `after:${Math.floor(afterTimestamp / 1000)} `
    : '';

  const listRes = await gmail.users.messages.list({
    userId: 'me',
    labelIds: [label.id],
    q: `${afterClause}has:attachment filename:pdf`,
    maxResults: 50,
  });

  return listRes.data.messages || [];
}

/**
 * שולף הודעה מלאה + רשימת הצרופות שלה.
 */
export async function getMessageWithAttachments(messageId) {
  const gmail = getGmailClient();

  const res = await gmail.users.messages.get({
    userId: 'me',
    id: messageId,
    format: 'full',
  });

  const message = res.data;
  const attachments = [];

  function walkParts(parts) {
    if (!parts) return;
    for (const part of parts) {
      if (part.filename && part.body?.attachmentId) {
        attachments.push({
          filename: part.filename,
          attachmentId: part.body.attachmentId,
          mimeType: part.mimeType,
        });
      }
      if (part.parts) walkParts(part.parts);
    }
  }

  walkParts(message.payload?.parts);

  const headers = message.payload?.headers || [];
  const from = headers.find((h) => h.name === 'From')?.value || '';
  const subject = headers.find((h) => h.name === 'Subject')?.value || '';

  return { attachments, from, subject };
}

/**
 * מוריד את תוכן הצרופה (Buffer).
 */
export async function downloadAttachment(messageId, attachmentId) {
  const gmail = getGmailClient();

  const res = await gmail.users.messages.attachments.get({
    userId: 'me',
    messageId,
    id: attachmentId,
  });

  return Buffer.from(res.data.data, 'base64url');
}
