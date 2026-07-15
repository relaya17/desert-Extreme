import Stripe from 'stripe';
import dbConnect from '../../lib/mongodb';
import Invoice from '../../lib/models/Invoice';
import { createInvoiceReceipt, getDocumentDownloadLink } from '../../lib/greenInvoice';
import { sendToAccountant } from '../../lib/mailer';
import { getEnv } from '../../lib/env';

// כמו contact.js - חייב לרוץ on-request ולא להיות מקובע בזמן build,
// כי הוא כותב ל-MongoDB ומאמת חתימה של בקשה נכנסת.
export const prerender = false;

const stripe = new Stripe(getEnv('STRIPE_SECRET_KEY'));
const webhookSecret = getEnv('STRIPE_WEBHOOK_SECRET');

/**
 * Webhook של Stripe: מאזין ל-checkout.session.completed (נוצר גם ע"י Payment
 * Links, לא רק Checkout Sessions דרך API), יוצר חשבונית ב-Green Invoice,
 * שולח אותה לרו"ח, ושומר רשומה ב-Mongo.
 *
 * הגדרה נדרשת ב-Stripe Dashboard:
 *   Developers -> Webhooks -> Add endpoint
 *   URL: https://<הדומיין שלך>/api/stripe-webhook
 *   Event: checkout.session.completed
 *   (ה-Signing secret שמתקבל שם -> STRIPE_WEBHOOK_SECRET ב-.env)
 *
 * הערה: ה-signature verification דורש את גוף הבקשה הגולמי (raw body) בדיוק
 * כפי שהתקבל, לכן לא קוראים ל-request.json()/formData() לפני constructEvent.
 */
export const POST = async ({ request }) => {
  const signature = request.headers.get('stripe-signature');
  const rawBody = await request.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('Stripe webhook: אימות חתימה נכשל:', err.message);
    return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 400 });
  }

  if (event.type !== 'checkout.session.completed') {
    // מאשרים קבלה גם לאירועים אחרים כדי ש-Stripe לא ינסה שוב ושוב לשווא.
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  }

  const session = event.data.object;

  try {
    await dbConnect();

    // idempotency: בודקים אם כבר טיפלנו ב-session הזה. status 'failed' מאפשר
    // ניסיון חוזר (Stripe עצמו יעשה retry על 5xx/timeout).
    let invoiceDoc = await Invoice.findOne({ stripeSessionId: session.id });

    if (invoiceDoc && invoiceDoc.status !== 'failed') {
      return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
    }

    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, { limit: 10 });
    const description =
      lineItems.data.map((li) => li.description).filter(Boolean).join(', ') ||
      'רכישת חבילת טיול';

    const amount = (session.amount_total || 0) / 100; // Stripe מחזיר אגורות, לא ש"ח
    const currency = (session.currency || 'ils').toUpperCase();
    const customerName = session.customer_details?.name || 'לקוח';
    const customerEmail = session.customer_details?.email || undefined;
    const customerPhone = session.customer_details?.phone || undefined;

    if (invoiceDoc) {
      invoiceDoc.status = 'pending';
      invoiceDoc.errorMessage = undefined;
      invoiceDoc.source = invoiceDoc.source || 'stripe';
      invoiceDoc.customerName = customerName;
      invoiceDoc.customerEmail = customerEmail;
      invoiceDoc.customerPhone = customerPhone;
      invoiceDoc.amount = amount;
      invoiceDoc.currency = currency;
      invoiceDoc.description = description;
    } else {
      invoiceDoc = new Invoice({
        source: 'stripe',
        stripeSessionId: session.id,
        customerName,
        customerEmail,
        customerPhone,
        amount,
        currency,
        description,
        status: 'pending',
      });
    }
    await invoiceDoc.save();

    // --- יצירת החשבונית ב-Green Invoice ---
    const document = await createInvoiceReceipt({
      clientName: customerName,
      clientEmail: customerEmail,
      amount,
      currency,
      description,
    });

    const documentUrl = document?.url?.he || document?.url?.origin || document?.url?.en;

    // מנסים לצרף PDF בפועל למייל; אם זה נכשל, לפחות שולחים קישור לצפייה.
    let attachments = [];
    try {
      const downloadLinks = await getDocumentDownloadLink(document.id);
      const pdfUrl = downloadLinks?.he || downloadLinks?.origin || downloadLinks?.en;
      if (pdfUrl) {
        const pdfRes = await fetch(pdfUrl);
        if (pdfRes.ok) {
          const buffer = Buffer.from(await pdfRes.arrayBuffer());
          attachments.push({ filename: `invoice-${document.number}.pdf`, content: buffer });
        }
      }
    } catch (attachErr) {
      console.error('לא הצלחנו לצרף PDF, נשלח קישור בלבד:', attachErr.message);
    }

    await sendToAccountant({
      subject: `חשבונית חדשה #${document.number} - ${customerName}`,
      text: [
        `נוצרה חשבונית חדשה עבור ${customerName}.`,
        `סכום: ${amount} ${currency}`,
        `תיאור: ${description}`,
        customerEmail ? `מייל לקוח: ${customerEmail}` : null,
        customerPhone ? `טלפון לקוח: ${customerPhone}` : null,
        documentUrl ? `קישור לצפייה במסמך: ${documentUrl}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
      attachments,
    });

    invoiceDoc.status = 'completed';
    invoiceDoc.greenInvoiceId = document.id;
    invoiceDoc.greenInvoiceNumber = document.number;
    invoiceDoc.greenInvoiceUrl = documentUrl;
    invoiceDoc.sentToAccountantAt = new Date();
    await invoiceDoc.save();

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    console.error('שגיאה בטיפול ב-Stripe webhook:', err);

    // מסמנים failed כדי שניסיון עתידי (retry של Stripe, או ריצה ידנית) יוכל לנסות שוב.
    try {
      await Invoice.updateOne(
        { stripeSessionId: session.id },
        { $set: { status: 'failed', errorMessage: err.message } },
        { upsert: false }
      );
    } catch (updateErr) {
      console.error('גם עדכון הסטטוס ל-failed נכשל:', updateErr);
    }

    // מחזירים 500 כדי ש-Stripe ינסה שוב לשלוח את ה-webhook בהמשך.
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
