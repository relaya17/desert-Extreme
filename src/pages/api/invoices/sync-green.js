import { isAuthorizedCron, unauthorizedResponse } from '../../../lib/cronAuth';
import { syncGreenInvoices } from '../../../lib/greenInvoiceSync';

export const prerender = false;

/**
 * POST /api/invoices/sync-green
 * מושך מסמכים חדשים מ־Green Invoice, שומר ב־Mongo, ושולח לרו״ח.
 * דורש: Authorization: Bearer <INVOICE_CRON_SECRET>
 */
export const POST = async ({ request }) => {
  if (!isAuthorizedCron(request)) {
    return unauthorizedResponse();
  }

  try {
    const result = await syncGreenInvoices({ daysBack: 14, notifyAccountant: true });
    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('sync-green failed:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
