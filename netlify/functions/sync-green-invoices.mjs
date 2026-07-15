import { syncGreenInvoices } from '../../src/lib/greenInvoiceSync.js';

/**
 * Netlify Scheduled Function – סנכרון מסמכים חדשים מ־Green Invoice → Mongo + רו״ח.
 */
export default async () => {
  try {
    const result = await syncGreenInvoices({ daysBack: 14, notifyAccountant: true });
    console.log(
      `sync-green-invoices: imported=${result.imported} skipped=${result.skipped} notified=${result.notified}`
    );
    return new Response(JSON.stringify({ ok: true, ...result }), { status: 200 });
  } catch (err) {
    console.error('sync-green-invoices נכשל:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
  }
};

export const config = {
  schedule: '0 * * * *',
};
