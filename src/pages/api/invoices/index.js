import dbConnect from '../../../lib/mongodb';
import Invoice from '../../../lib/models/Invoice';
import SupplierInvoice from '../../../lib/models/SupplierInvoice';
import { isAuthorizedCron, unauthorizedResponse } from '../../../lib/cronAuth';

export const prerender = false;

/**
 * GET /api/invoices
 * רשימת חשבוניות שנשמרו (אתר + סנכרון GI + ספקי מייל).
 * דורש: Authorization: Bearer <INVOICE_CRON_SECRET>
 */
export const GET = async ({ request }) => {
  if (!isAuthorizedCron(request)) {
    return unauthorizedResponse();
  }

  try {
    await dbConnect();

    const [invoices, supplierInvoices] = await Promise.all([
      Invoice.find().sort({ createdAt: -1 }).limit(100).lean(),
      SupplierInvoice.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    return new Response(
      JSON.stringify({
        ok: true,
        invoices,
        supplierInvoices,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    console.error('GET /api/invoices failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
