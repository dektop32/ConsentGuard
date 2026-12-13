'use client';

/** Date, time and text helpers. Indian locale and IST for every human-facing timestamp. */

const IST = 'Asia/Kolkata';

export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IST });
}

export function fmtDateTime(d: string | Date | null | undefined): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: IST });
}

export function relative(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const diff = Date.now() - new Date(d).getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  const mins = Math.round(abs / 60000);
  const pick = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`;
  let s: string;
  if (mins < 1) return 'just now';
  if (mins < 60) s = pick(mins, 'min');
  else if (mins < 60 * 24) s = pick(Math.round(mins / 60), 'hour');
  else if (mins < 60 * 24 * 30) s = pick(Math.round(mins / (60 * 24)), 'day');
  else return fmtDate(d);
  return future ? `in ${s}` : `${s} ago`;
}

export function shortHash(h: string | null | undefined): string {
  if (!h) return '—';
  return h.length > 16 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h;
}

export function inr(n: number): string {
  return n.toLocaleString('en-IN');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const DAYS_LEFT = (d: string | null | undefined) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 86400000) : null);

export const ACTION_LABEL: Record<string, string> = {
  'consent.granted': 'Consent granted',
  'consent.withdrawn': 'Consent withdrawn',
  'consent.viewed': 'Consent centre viewed',
  'consent.expired': 'Consent expired',
  'consent.reconsent_required': 'Re-consent required',
  'policy.published': 'Policy published',
  'policy.drafted': 'Policy drafted',
  'user.created': 'Account created',
  'user.updated': 'User updated',
  'user.suspended': 'User suspended',
  'user.reactivated': 'User reactivated',
  'user.role_changed': 'Role changed',
  'user.erased': 'Data erased',
  'purpose.created': 'Purpose created',
  'purpose.updated': 'Purpose updated',
  'purpose.activated': 'Purpose activated',
  'purpose.deactivated': 'Purpose paused',
  'purpose.deleted': 'Purpose deleted',
  'purpose.reordered': 'Purposes reordered',
  'apikey.created': 'API key created',
  'apikey.revoked': 'API key revoked',
  'webhook.created': 'Webhook created',
  'webhook.updated': 'Webhook updated',
  'webhook.deleted': 'Webhook deleted',
  'audit.verified': 'Chain verified',
  'data.exported': 'Data exported',
  'datarequest.created': 'Data request opened',
};

export function actionLabel(a: string) {
  return ACTION_LABEL[a] ?? a.replace(/[._]/g, ' ');
}
