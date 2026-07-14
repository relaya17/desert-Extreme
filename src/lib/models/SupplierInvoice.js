import mongoose from 'mongoose';

/**
 * רישום של חשבונית ספק שנמצאה בג'ימייל והועברה לרו"ח.
 *
 * sourceEmailId (מזהה ההודעה בג'ימייל) הוא ה-idempotency key, כדי שאותה הודעה
 * לא תיסרק ותישלח שוב בכל ריצה של הפונקציה המתוזמנת.
 */
const SupplierInvoiceSchema = new mongoose.Schema({
  supplierName: {
    // כרגע זו כותרת ה-From המלאה של המייל (למשל: '"חברת X" <billing@x.co.il>').
    // אפשר בעתיד לשפר ולחלץ רק את השם/הדומיין.
    type: String,
    required: true,
  },
  sourceEmailId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  subject: String,
  fileNames: [String],
  sentToAccountantAt: Date,

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export default mongoose.models.SupplierInvoice || mongoose.model('SupplierInvoice', SupplierInvoiceSchema);
