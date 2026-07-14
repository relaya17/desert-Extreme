import mongoose from 'mongoose';

/**
 * חשבונית שנוצרה אוטומטית בעקבות תשלום מוצלח באתר (Stripe -> Green Invoice -> רו"ח).
 *
 * stripeSessionId הוא ה-idempotency key: אם Stripe שולח את אותו webhook פעמיים
 * (זה קורה - Stripe עושה retry אם לא קיבל 200 בזמן), לא ניצור חשבונית כפולה.
 */
const InvoiceSchema = new mongoose.Schema({
  stripeSessionId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  customerName: String,
  customerEmail: String,
  customerPhone: String,
  amount: Number,
  currency: String,
  description: String,

  // pending: נוצרה רשומה אבל עדיין מטפלים (או שהתהליך נכשל ויש לנסות שוב)
  // completed: חשבונית נוצרה ב-Green Invoice ונשלחה לרו"ח בהצלחה
  // failed: ניסיון קודם נכשל (ר' errorMessage) - ה-webhook הבא עבור אותו session ינסה שוב
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed'],
    default: 'pending',
  },
  errorMessage: String,

  greenInvoiceId: String,
  greenInvoiceNumber: Number,
  greenInvoiceUrl: String,
  sentToAccountantAt: Date,

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.Invoice || mongoose.model('Invoice', InvoiceSchema);
