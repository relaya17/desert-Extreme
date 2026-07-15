import dbConnect from './mongodb.js';
import SupplierInvoice from './models/SupplierInvoice.js';
import {
  listNewSupplierMessages,
  getMessageWithAttachments,
  downloadAttachment,
} from './gmail.js';
import { sendToAccountant } from './mailer.js';

/**
 * סריקת תווית ספקים בג׳ימייל + שליחה לרו״ח + שמירה ב-Mongo.
 * משותף ל-Netlify scheduled function ול-POST /api/invoices/pull-email.
 */
export async function scanSupplierInvoices() {
  await dbConnect();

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

  return { processed, skipped };
}
