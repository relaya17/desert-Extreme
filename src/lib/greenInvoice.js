/**
 * לקוח מינימלי ל-Green Invoice API (מורנינג).
 *
 * מבוסס על מבנה ה-API הרשמי (מתועד ב-https://www.greeninvoice.co.il/api-docs/):
 *  - אימות: POST /v1/account/token עם { id, secret } -> ה-JWT חוזר ב-header בשם
 *    X-Authorization-Bearer (לא בגוף התשובה!).
 *  - יצירת מסמך: POST /v1/documents עם Authorization: Bearer <token>.
 *  - חיפוש: POST /v1/documents/search
 *  - קישור הורדה: GET /v1/documents/{id}/download/links.
 */

import { getEnv } from './env.js';

const GREEN_INVOICE_ENV = getEnv('GREEN_INVOICE_ENV', 'sandbox');

const BASE_URL =
  GREEN_INVOICE_ENV === 'production'
    ? 'https://api.greeninvoice.co.il/api/v1'
    : 'https://sandbox.d.greeninvoice.co.il/api/v1';

// קודי enum רשמיים של Green Invoice
export const DOCUMENT_TYPE = {
  TAX_INVOICE: 305, // חשבונית מס
  TAX_INVOICE_RECEIPT: 320, // חשבונית מס / קבלה
  RECEIPT: 400, // קבלה
};

export const INCOME_VAT_TYPE = {
  DEFAULT: 0,
  INCLUDED: 1, // מע"מ כלול במחיר (סכום Stripe הוא הסכום הסופי)
  EXEMPT: 2,
};

export const PAYMENT_TYPE = {
  CASH: 1,
  CHECK: 2,
  CREDIT_CARD: 3,
  ELECTRONIC_FUND_TRANSFER: 4,
  PAYPAL: 5,
  OTHER: 11,
};

let cachedToken = null;
let cachedTokenExpiresAt = 0;

async function getToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const apiKeyId = getEnv('GREEN_INVOICE_API_KEY_ID');
  const apiKeySecret = getEnv('GREEN_INVOICE_API_KEY_SECRET');

  if (!apiKeyId || !apiKeySecret) {
    throw new Error(
      'חסרים GREEN_INVOICE_API_KEY_ID / GREEN_INVOICE_API_KEY_SECRET - יש להגדיר ב-.env'
    );
  }

  const res = await fetch(`${BASE_URL}/account/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: apiKeyId, secret: apiKeySecret }),
  });

  const token = res.headers.get('x-authorization-bearer');

  if (!res.ok || !token) {
    const bodyText = await res.text().catch(() => '');
    throw new Error(
      `Green Invoice: אימות נכשל (status ${res.status}). ${bodyText}`.trim()
    );
  }

  cachedToken = token;
  cachedTokenExpiresAt = Date.now() + 10 * 60 * 1000;

  return token;
}

async function greenInvoiceRequest(method, path, body) {
  const token = await getToken();

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const responseBody = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(
      `Green Invoice API error (${method} ${path}, status ${res.status}): ${JSON.stringify(
        responseBody
      )}`
    );
  }

  return responseBody;
}

/**
 * יוצר מסמך "חשבונית מס / קבלה" (type 320).
 */
export async function createInvoiceReceipt({
  clientName,
  clientEmail,
  amount,
  currency = 'ILS',
  description,
}) {
  const today = new Date().toISOString().slice(0, 10);

  const document = await greenInvoiceRequest('POST', '/documents', {
    type: DOCUMENT_TYPE.TAX_INVOICE_RECEIPT,
    lang: 'he',
    currency,
    client: {
      name: clientName,
      emails: clientEmail ? [clientEmail] : undefined,
      add: false,
    },
    income: [
      {
        description,
        quantity: 1,
        price: amount,
        currency,
        vatType: INCOME_VAT_TYPE.INCLUDED,
      },
    ],
    payment: [
      {
        type: PAYMENT_TYPE.CREDIT_CARD,
        date: today,
        price: amount,
        currency,
      },
    ],
  });

  return document;
}

/**
 * מחפש מסמכים ב-Green Invoice.
 * @param {Object} [filters]
 * @param {number} [filters.page]
 * @param {number} [filters.pageSize]
 * @param {string} [filters.fromDate] - YYYY-MM-DD
 * @param {string} [filters.toDate] - YYYY-MM-DD
 * @param {number[]} [filters.type]
 */
export async function searchDocuments(filters = {}) {
  const body = {
    page: filters.page ?? 1,
    pageSize: filters.pageSize ?? 50,
  };
  if (filters.fromDate) body.fromDate = filters.fromDate;
  if (filters.toDate) body.toDate = filters.toDate;
  if (filters.type) body.type = filters.type;

  return greenInvoiceRequest('POST', '/documents/search', body);
}

/**
 * מחזיר קישורי הורדה (PDF) עבור מסמך קיים.
 */
export async function getDocumentDownloadLink(documentId) {
  return greenInvoiceRequest('GET', `/documents/${documentId}/download/links`);
}
