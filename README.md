# Desert Extreme

אתר טיולי מדבר ב־**Astro**, עם תשלומי Stripe ואוטומציית חשבוניות (Green Invoice + Gmail + רו״ח).

## מבנה

- `src/pages/` – דפים ו־API (`/api/contact`, `/api/stripe-webhook`, `/api/invoices/*`)
- `src/lib/` – MongoDB, Green Invoice, Gmail, mailer
- `netlify/functions/` – scheduled: סריקת ספקים + סנכרון Green Invoice
- `public/` – נכסים סטטיים

## פיתוח

```bash
npm install
cp .env.example .env   # מלא את הסודות
npm run dev
npm run build
```

השתמש ב־**npm** בפרויקט הזה (לא `pnpm install` רגיל) — יש workspace של pnpm בתיקיית הבית שעלול לבלבל התקנות.

## תשלומים (Stripe)

קישורי תשלום ב־`src/scripts/stripe-config.js`.

Webhook: `POST /api/stripe-webhook`  
ב־Stripe Dashboard → Webhooks → `checkout.session.completed` →  
`https://YOUR_DOMAIN/api/stripe-webhook`

אחרי תשלום מוצלח: יצירת חשבונית מס/קבלה (סוג 320) ב־Green Invoice → מייל לרו״ח → שמירה ב־Mongo (`Invoice`).

## אוטומציית חשבוניות

### משתני סביבה

העתק מ־`.env.example`. העיקריים:

| משתנה | תפקיד |
|--------|--------|
| `MONGODB_URI` | מסד נתונים |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Webhook |
| `GREEN_INVOICE_API_KEY_ID` / `GREEN_INVOICE_API_KEY_SECRET` | Morning API (Best+) |
| `GREEN_INVOICE_ENV` | `sandbox` או `production` |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | שליחה לרו״ח (SMTP) |
| `ACCOUNTANT_EMAIL` | יעד הרו״ח |
| `GMAIL_OAUTH_*` | משיכת חשבוניות ספקים |
| `GMAIL_SUPPLIER_LABEL` | תווית בג׳ימייל (ברירת מחדל: `ספקים`) |
| `INVOICE_CRON_SECRET` | הגנה על `/api/invoices*` |

### Gmail OAuth (חד־פעמי)

1. Google Cloud → Gmail API + OAuth Desktop client  
2. צור תווית `ספקים` בג׳ימייל ותייג אליה מיילי ספקים עם PDF  
3. `npm run get-gmail-token` → העתק `GMAIL_OAUTH_REFRESH_TOKEN` ל־`.env` / Netlify

### API מוגן (Bearer `INVOICE_CRON_SECRET`)

```bash
# סנכרון מסמכים מ־Green Invoice
curl -X POST https://YOUR_DOMAIN/api/invoices/sync-green \
  -H "Authorization: Bearer $INVOICE_CRON_SECRET"

# משיכת חשבוניות מהמייל
curl -X POST https://YOUR_DOMAIN/api/invoices/pull-email \
  -H "Authorization: Bearer $INVOICE_CRON_SECRET"

# רשימה
curl https://YOUR_DOMAIN/api/invoices \
  -H "Authorization: Bearer $INVOICE_CRON_SECRET"
```

### תזמון Netlify

- `scan-supplier-invoices` – כל שעה  
- `sync-green-invoices` – כל שעה  

הגדר את כל משתני ה־env ב־Netlify Site settings.

---
עודכן: יולי 2026
