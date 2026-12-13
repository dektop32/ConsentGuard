import { createHmac, timingSafeEqual, randomBytes } from 'crypto';

/**
 * Webhook signing. Receivers recompute HMAC-SHA256 over `${timestamp}.${body}`
 * with the endpoint secret and compare in constant time. The timestamp lets
 * receivers reject replayed deliveries older than a few minutes.
 */

export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function newWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

export function signPayload(secret: string, timestamp: number, body: string): string {
  const mac = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${mac}`;
}

export function verifySignature(
  secret: string,
  header: string,
  body: string,
  now = Math.floor(Date.now() / 1000),
): { valid: boolean; reason?: string } {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const ts = Number(parts.t);
  const sig = parts.v1 ?? '';
  if (!Number.isFinite(ts) || !sig) return { valid: false, reason: 'malformed header' };
  if (Math.abs(now - ts) > SIGNATURE_TOLERANCE_SECONDS) return { valid: false, reason: 'timestamp outside tolerance' };
  const expected = createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return { valid: false, reason: 'signature mismatch' };
  return timingSafeEqual(a, b) ? { valid: true } : { valid: false, reason: 'signature mismatch' };
}

/**
 * Basic SSRF guard for webhook targets: only http(s), and no obvious private
 * or loopback hosts unless they match the app's own origin (used for the
 * built-in test receiver).
 */
export function assertSafeWebhookUrl(raw: string, appOrigin: string): void {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('Webhook URL must be a valid absolute URL.');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Webhook URL must use http or https.');
  if (u.origin === appOrigin) return;
  const h = u.hostname;
  const privateHost =
    h === 'localhost' ||
    h.endsWith('.local') ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h === '0.0.0.0' ||
    h === '[::1]';
  if (privateHost) throw new Error('Webhook URL cannot point to a private or loopback address.');
}
