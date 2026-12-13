import { randomUUID } from 'crypto';
import { prisma } from './db';
import { appBaseUrl } from './receipts';
import { signPayload } from './webhook-signing';

/**
 * Webhook delivery with retries. A delivery is attempted immediately; failures
 * are retried with backoff (30s, 2m, 10m) until MAX_ATTEMPTS, after which the
 * delivery is marked FAILED. `processDueDeliveries` is called by the retry
 * endpoint and by maintenance so retries work without a background worker.
 */

export const MAX_ATTEMPTS = 4;
const BACKOFF_SECONDS = [30, 120, 600];
const REQUEST_TIMEOUT_MS = 4000;

export async function dispatchEvent(event: string, data: Record<string, unknown>): Promise<void> {
  const hooks = await prisma.webhook.findMany({ where: { active: true } });
  for (const hook of hooks) {
    const events = safeParseArray(hook.events);
    if (!events.includes(event)) continue;
    const body = JSON.stringify({ id: `evt_${randomUUID()}`, event, createdAt: new Date().toISOString(), data });
    const delivery = await prisma.webhookDelivery.create({
      data: { webhookId: hook.id, event, payload: body, status: 'PENDING', nextAttemptAt: new Date() },
    });
    // Fire and forget: the originating request must not wait on a slow receiver.
    void attemptDelivery(delivery.id).catch(() => undefined);
  }
}

export async function attemptDelivery(deliveryId: string): Promise<'DELIVERED' | 'FAILED' | 'PENDING'> {
  const d = await prisma.webhookDelivery.findUnique({ where: { id: deliveryId }, include: { webhook: true } });
  if (!d || d.status === 'DELIVERED') return d?.status === 'DELIVERED' ? 'DELIVERED' : 'FAILED';

  const ts = Math.floor(Date.now() / 1000);
  const signature = signPayload(d.webhook.secret, ts, d.payload);
  const attempts = d.attempts + 1;
  let code: number | null = null;
  let error = '';
  try {
    const res = await fetch(d.webhook.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'ConsentGuard-Webhooks/1.0',
        'x-consentguard-event': d.event,
        'x-consentguard-signature': signature,
      },
      body: d.payload,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    code = res.status;
    if (!res.ok) error = `Receiver responded ${res.status}`;
  } catch (err) {
    error = err instanceof Error ? err.message : 'Network error';
  }

  if (code !== null && code >= 200 && code < 300) {
    await prisma.webhookDelivery.update({
      where: { id: d.id },
      data: { status: 'DELIVERED', attempts, responseCode: code, lastError: '', signature, deliveredAt: new Date(), nextAttemptAt: null },
    });
    return 'DELIVERED';
  }

  const exhausted = attempts >= MAX_ATTEMPTS;
  const backoff = BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)];
  await prisma.webhookDelivery.update({
    where: { id: d.id },
    data: {
      status: exhausted ? 'FAILED' : 'PENDING',
      attempts,
      responseCode: code,
      lastError: error.slice(0, 300),
      signature,
      nextAttemptAt: exhausted ? null : new Date(Date.now() + backoff * 1000),
    },
  });
  return exhausted ? 'FAILED' : 'PENDING';
}

/** Retries pending deliveries whose next attempt time has passed. */
export async function processDueDeliveries(limit = 25): Promise<number> {
  const due = await prisma.webhookDelivery.findMany({
    where: { status: 'PENDING', nextAttemptAt: { lte: new Date() } },
    orderBy: { nextAttemptAt: 'asc' },
    take: limit,
    select: { id: true },
  });
  for (const d of due) await attemptDelivery(d.id);
  return due.length;
}

/** The URL used by the built-in test receiver, so "Send test event" works out of the box. */
export function builtInReceiverUrl(): string {
  return `${appBaseUrl()}/api/v1/webhooks/receiver`;
}

function safeParseArray(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export { safeParseArray };
