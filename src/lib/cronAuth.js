import { getEnv } from './env.js';

/**
 * מאמת Authorization: Bearer <INVOICE_CRON_SECRET> עבור endpoints
 * של סנכרון/משיכה/רשימה (cron וקריאות ידניות מוגנות).
 * @param {Request} request
 * @returns {boolean}
 */
export function isAuthorizedCron(request) {
  const secret = getEnv('INVOICE_CRON_SECRET');
  if (!secret) return false;

  const header = request.headers.get('authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return Boolean(match && match[1] === secret);
}

export function unauthorizedResponse() {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });
}
