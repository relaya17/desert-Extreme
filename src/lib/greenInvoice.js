/**
 * לקוח מינימלי ל-Green Invoice API (מורנינג).
 *
 * מבוסס על מבנה ה-API הרשמי (מתועד ב-https://www.greeninvoice.co.il/api-docs/):
 *  - אימות: POST /v1/account/token עם { id, secret } -> ה-JWT חוזר ב-header בשם
 *    X-Authorization-Bearer (לא בגוף התשובה!).
 *  - יצירת מסמך: POST /v1/documents עם Authorization: Bearer <token>.
 *  - קישור הורדה: GET /v1/documents/{id}/download/links.
 *
 * env.GREEN_INVOICE_ENV קובע sandbox מול production. יש לבדוק מול הסביבה
 * (Sandbox) לפני מעבר לחיוב אמיתי של לקוחות.
 */

const env = import.meta.env ?? process.env;

const GREEN_INVOICE_ENV = env.GREEN_INVOICE_ENV || 'sandbox';

const BASE_URL =
  GREEN_INVOICE_ENV === 'production'
    ? 'https://api.greeninvoice.co.il/api/v1'
    : 'https://sandbox.d.greeninvoice.co.il/api/v1';

// קודי enum רשמיים של Green Invoice (מאומתים מול ה-SDK הרשמי):
// https://github.com/yanivps/green-invoice (models.py)
export const DOCUMENT_TYPE = {
  TAX_INVOICE: 305, // חשבונית מס
  TAX_INVOICE_RECEIPT: 320, // חשבונית מס / קבלה - הסוג שבו נשתמש (התשלום כבר בוצע ב-Stripe)
  RECEIPT: 400, // קבלה
};

export const INCOME_VAT_TYPE = {
  DEFAULT: 0, // מע"מ יתווסף לפי סוג העסק
  INCLUDED: 1, // מע"מ כלול במחיר - זה המצב שלנו (הסכום מ-Stripe הוא הסכום הסופי שהלקוח שילם)
  EXEMPT: 2, // פטור ממע"מ (עוסק פטור)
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

/**
 * מאמת מול Green Invoice ומחזיר JWT bearer token.
 * שומר במטמון בזיכרון התהליך למשך 10 דקות כדי לא לפתוח session חדש בכל בקשה
 * (ה-Netlify Function/Astro route חי לרוב רק לכמה שניות, אז זה עוזר בעיקר
 * במקרה של כמה מסמכים שנוצרים באותה הרצה).
 */
async function getToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const apiKeyId = env.GREEN_INVOICE_API_KEY_ID;
  const apiKeySecret = env.GREEN_INVOICE_API_KEY_SECRET;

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
  // אין תיעוד רשמי לזמן תפוגה מדויק - שומרים במטמון ל-10 דקות בלבד ליתר ביטחון.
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
 * יוצר מסמך "חשבונית מס / קבלה" (type 320) - מתאים למקרה שלנו כי התשלום
 * כבר בוצע דרך Stripe, אז המסמך הוא גם חשבונית וגם אישור תשלום ביחד.
 *
 * @param {Object} params
 * @param {string} params.clientName
 * @param {string} [params.clientEmail]
 * @param {number} params.amount - סכום סופי ששולם (כולל מע"מ), ביחידות שלמות (למשל 350 ולא אגורות)
 * @param {string} [params.currency] - ברירת מחדל ILS
 * @param {string} params.description - תיאור החבילה/השירות
 * @returns {Promise<{id: string, number: number, url: {origin: string, he: string, en: string}}>}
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
      // add: false -> לא יוצר רשומת לקוח קבועה ברשימת הלקוחות של Green Invoice
      // (מתאים ללקוחות "חד פעמיים" של אתר טיולים). אפשר לשנות ל-true אם רוצים
      // שכל לקוח יישמר גם כרשומת Client נפרדת.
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
 * מחזיר קישורי הורדה (PDF) עבור מסמך קיים.
 * @param {string} documentId
 */
export async function getDocumentDownloadLink(documentId) {
  return greenInvoiceRequest('GET', `/documents/${documentId}/download/links`);
}
