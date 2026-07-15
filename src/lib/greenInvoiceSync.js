import dbConnect from './mongodb.js';
import Invoice from './models/Invoice.js';
import { searchDocuments, DOCUMENT_TYPE } from './greenInvoice.js';
import { sendToAccountant } from './mailer.js';

/**
 * מושך מסמכים חדשים מ-Green Invoice, שומר ב-Mongo, ושולח לרו״ח אם עדיין לא נשלח.
 */
export async function syncGreenInvoices({ daysBack = 14, notifyAccountant = true } = {}) {
  await dbConnect();

  const from = new Date();
  from.setDate(from.getDate() - daysBack);
  const fromDate = from.toISOString().slice(0, 10);

  const result = await searchDocuments({
    page: 1,
    pageSize: 50,
    fromDate,
    type: [DOCUMENT_TYPE.TAX_INVOICE, DOCUMENT_TYPE.TAX_INVOICE_RECEIPT, DOCUMENT_TYPE.RECEIPT],
  });

  const items = result?.items || result?.data || result?.documents || [];
  let imported = 0;
  let skipped = 0;
  let notified = 0;

  for (const doc of items) {
    const greenInvoiceId = doc.id || doc.documentId;
    if (!greenInvoiceId) continue;

    const existing = await Invoice.findOne({ greenInvoiceId });
    if (existing) {
      skipped += 1;
      continue;
    }

    const documentUrl = doc.url?.he || doc.url?.origin || doc.url?.en || doc.link;
    const customerName = doc.client?.name || doc.clientName || 'לקוח';
    const customerEmail = doc.client?.emails?.[0] || doc.client?.email;
    const amount = doc.amount || doc.price || doc.total || undefined;
    const currency = (doc.currency || 'ILS').toUpperCase();
    const description = doc.description || doc.remarks || `מסמך Green Invoice #${doc.number || ''}`;

    const invoiceDoc = await Invoice.create({
      source: 'green_invoice',
      customerName,
      customerEmail,
      amount,
      currency,
      description,
      status: 'completed',
      greenInvoiceId,
      greenInvoiceNumber: doc.number,
      greenInvoiceUrl: documentUrl,
    });

    imported += 1;

    if (notifyAccountant) {
      await sendToAccountant({
        subject: `חשבונית מ־Green Invoice #${doc.number || greenInvoiceId} - ${customerName}`,
        text: [
          `סונכרנה חשבונית מ־Green Invoice.`,
          `לקוח: ${customerName}`,
          amount != null ? `סכום: ${amount} ${currency}` : null,
          description ? `תיאור: ${description}` : null,
          documentUrl ? `קישור: ${documentUrl}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      });

      invoiceDoc.sentToAccountantAt = new Date();
      await invoiceDoc.save();
      notified += 1;
    }
  }

  return { imported, skipped, notified, totalFetched: items.length };
}
