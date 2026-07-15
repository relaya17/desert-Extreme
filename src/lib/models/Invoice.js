import mongoose from 'mongoose';

/**
 * חשבונית במערכת – ממקורות: תשלום Stripe, סנכרון Green Invoice, או מייל.
 *
 * דה־דופליקציה:
 *  - stripe: stripeSessionId
 *  - green_invoice / sync: greenInvoiceId
 */
const InvoiceSchema = new mongoose.Schema({
  source: {
    type: String,
    enum: ['stripe', 'email', 'green_invoice'],
    default: 'stripe',
    index: true,
  },
  stripeSessionId: {
    type: String,
    sparse: true,
    unique: true,
    index: true,
  },
  customerName: String,
  customerEmail: String,
  customerPhone: String,
  amount: Number,
  currency: String,
  description: String,

  status: {
    type: String,
    enum: ['pending', 'completed', 'failed'],
    default: 'pending',
  },
  errorMessage: String,

  greenInvoiceId: {
    type: String,
    sparse: true,
    unique: true,
    index: true,
  },
  greenInvoiceNumber: Number,
  greenInvoiceUrl: String,
  sentToAccountantAt: Date,

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.Invoice || mongoose.model('Invoice', InvoiceSchema);
