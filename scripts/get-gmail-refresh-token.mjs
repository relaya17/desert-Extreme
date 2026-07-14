/**
 * סקריפט חד-פעמי להפקת GMAIL_OAUTH_REFRESH_TOKEN.
 *
 * לפני ההרצה:
 *  1. ב-Google Cloud Console (console.cloud.google.com) - צור פרויקט חדש (או השתמש בקיים).
 *  2. הפעל את "Gmail API" (APIs & Services -> Library).
 *  3. צור OAuth client ID מסוג "Desktop app" (APIs & Services -> Credentials).
 *  4. הוסף ל-.env (בתיקיית הפרויקט, לא ב-Netlify):
 *       GMAIL_OAUTH_CLIENT_ID=...
 *       GMAIL_OAUTH_CLIENT_SECRET=...
 *  5. ב-OAuth consent screen, ודא שחשבון הג׳ימייל שישמש את האוטומציה מוגדר
 *     כ"Test user" (אם האפליקציה במצב Testing).
 *
 * הרצה:  node --env-file=.env scripts/get-gmail-refresh-token.mjs
 * (או:   node -r dotenv/config scripts/get-gmail-refresh-token.mjs   אם dotenv מותקן)
 *
 * הסקריפט יפתח שרת מקומי זמני על פורט 3000, ידפיס קישור להתחברות - יש לפתוח
 * אותו בדפדפן ולהתחבר עם חשבון הג׳ימייל הרצוי. לאחר האישור, ה-refresh token
 * יודפס בטרמינל - יש להעתיק אותו ל-.env תחת GMAIL_OAUTH_REFRESH_TOKEN.
 */

import { google } from 'googleapis';
import http from 'http';

const CLIENT_ID = process.env.GMAIL_OAUTH_CLIENT_ID;
const CLIENT_SECRET = process.env.GMAIL_OAUTH_CLIENT_SECRET;
const PORT = 3000;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    'חסרים GMAIL_OAUTH_CLIENT_ID / GMAIL_OAUTH_CLIENT_SECRET.\n' +
      'ודא שהם מוגדרים ב-.env, והרץ עם: node --env-file=.env scripts/get-gmail-refresh-token.mjs'
  );
  process.exit(1);
}

const oAuth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const authUrl = oAuth2Client.generateAuthUrl({
  access_type: 'offline', // הכרחי כדי לקבל refresh_token ולא רק access_token זמני
  prompt: 'consent', // מכריח מסך הסכמה חדש, כדי לוודא שמקבלים refresh_token גם אם כבר אושר בעבר
  scope: ['https://www.googleapis.com/auth/gmail.readonly'],
});

console.log('\nפתח את הקישור הבא בדפדפן, והתחבר עם חשבון הג׳ימייל שישמש את האוטומציה:\n');
console.log(authUrl);
console.log('\nממתין לאישור...\n');

const server = http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, REDIRECT_URI);
      const code = url.searchParams.get('code');
      if (!code) {
        res.end('לא התקבל קוד הרשאה. נסה שוב.');
        return;
      }

      const { tokens } = await oAuth2Client.getToken(code);
      res.end('ההרשאה התקבלה בהצלחה! אפשר לסגור את החלון הזה ולחזור לטרמינל.');

      if (!tokens.refresh_token) {
        console.error(
          '\nלא התקבל refresh_token. סביר שכבר אישרת את האפליקציה הזו בעבר.\n' +
            'לך ל-https://myaccount.google.com/permissions, הסר את הגישה של האפליקציה, ונסה שוב.\n'
        );
      } else {
        console.log('\n=== GMAIL_OAUTH_REFRESH_TOKEN (שמור בסודיות, מוסיפים ל-.env) ===\n');
        console.log(tokens.refresh_token);
        console.log('\n===================================================================\n');
      }

      server.close();
      process.exit(0);
    } catch (err) {
      res.end('שגיאה - ר׳ פרטים בטרמינל.');
      console.error(err);
      server.close();
      process.exit(1);
    }
  })
  .listen(PORT);
