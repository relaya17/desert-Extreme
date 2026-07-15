import { isAuthorizedCron, unauthorizedResponse } from '../../../lib/cronAuth';
import { scanSupplierInvoices } from '../../../lib/supplierScan';

export const prerender = false;

/**
 * POST /api/invoices/pull-email
 * סורק את תווית הספקים בג׳ימייל ומעביר חשבוניות PDF חדשות לרו״ח.
 * דורש: Authorization: Bearer <INVOICE_CRON_SECRET>
 */
export const POST = async ({ request }) => {
  if (!isAuthorizedCron(request)) {
    return unauthorizedResponse();
  }

  try {
    const result = await scanSupplierInvoices();
    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('pull-email failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
