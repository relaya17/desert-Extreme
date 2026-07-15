import { scanSupplierInvoices } from '../../src/lib/supplierScan.js';

/**
 * Netlify Scheduled Function – משיכת חשבוניות ספקים מהג׳ימייל → רו״ח.
 *
 * לפני ההפעלה: ליצור בג׳ימייל תווית בשם GMAIL_SUPPLIER_LABEL (ברירת מחדל: "ספקים").
 */
export default async () => {
  try {
    const result = await scanSupplierInvoices();
    console.log(`scan-supplier-invoices: ${result.processed} נשלחו, ${result.skipped} כבר טופלו`);
    return new Response(JSON.stringify({ ok: true, ...result }), { status: 200 });
  } catch (err) {
    console.error('scan-supplier-invoices נכשל:', err);
    return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500 });
  }
};

export const config = {
  // כל שעה (UTC) – לפי תוכנית האוטומציה
  schedule: '0 * * * *',
};
