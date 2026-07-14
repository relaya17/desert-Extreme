import dbConnect from '../../src/lib/mongodb.js';
import SupplierInvoice from '../../src/lib/models/SupplierInvoice.js';
import {
  listNewSupplierMessages,
  getMessageWithAttachments,
  downloadAttachment,
} from '../../src/lib/gmail.js';
import { sendToAccountant } from '../../src/lib/mailer.js';

/**
 * Netlify Scheduled Function - חלק ב' של האוטומציה.
 * רצה כל בוקר, סורקת את תווית "ספקים" בג'ימייל, ומעבירה לרו"ח כל חשבונית
 * ספק חדשה (מייל עם צרופת PDF) שעדיין לא טופלה.
 *
 * הגדרת התזמון היא ב-export const config למטה (cron syntax, שעון UTC).
 * לפני ההפעלה הראשונה: יש ליצור בג'ימייל תווית בשם התואם ל-GMAIL_SUPPLIER_LABEL
 * (ברירת מחדל: "ספקים") ולתייג אליה ידנית לפחות מייל אחד של ספק, כדי לוודא
 * שהזיהוי עובד.
 */
export default async () => {
  try {
    await dbConnect();

    // חלון של 3 ימים אחורה (ולא רק "מאז הריצה הקודמת") כדי שאם ריצה אחת נכשלת
    // או מדלגת, המייל עדיין ייתפס בריצה הבאה. sourceEmailId מבטיח שלא יישלח פעמיים.
    const afterTimestamp = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const messages = await listNewSupplierMessages({ afterTimestamp });

    let processed = 0;
    let skipped = 0;

    for (const msg of messages) {
      const already = await SupplierInvoice.findOne({ sourceEmailId: msg.id });
      if (already) {
        skipped += 1;
        continue;
      }

      const { attachments, from, subject } = await getMessageWithAttachments(msg.id);
      const pdfAttachments = attachments.filter((a) => a.mimeType === 'application/pdf');

      if (pdfAttachments.length === 0) {
        // הודעה בתווית אבל בלי PDF מצורף - מדלגים (לפי ההגדרה: תווית + צרופת PDF)
        continue;
      }

      const files = [];
      for (const att of pdfAttachments) {
        const buffer = await downloadAttachment(msg.id, att.attachmentId);
        files.push({ filename: att.filename, content: buffer });
      }

      await sendToAccountant({
        subject: `חשבונית ספק: ${subject}`,
        text: `התקבלה חשבונית ספק חדשה.\nמאת: ${from}\nנושא מקורי: ${subject}`,
        attachments: files,
      });

      await SupplierInvoice.create({
        supplierName: from,
        sourceEmailId: msg.id,
        subject,
        fileNames: files.map((f) => f.filename),
        sentToAccountantAt: new Date(),
      });

      processed += 1;
    }

    console.log(`scan-supplier-invoices: ${processed} נשלחו, ${skipped} כבר טופלו בעבר`);
    return new Response(JSON.stringify({ ok: true, processed, skipped }), { status: 200 });
  } catch (err) {
    console.error('scan-supplier-invoices נכשל:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
  }
};

export const config = {
  // כל יום ב-06:00 UTC (=08:00 או 09:00 בישראל, תלוי בשעון קיץ). אפשר לשנות.
  schedule: '0 6 * * *',
};
