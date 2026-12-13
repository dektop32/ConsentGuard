import { prisma } from './db';
import { appendAudit } from './audit';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './constants';
import { decideGrant, decideWithdraw, onPolicyPublished, type ConsentState, type PurposeRule } from './consent-rules';
import { hashPassword, hashToken } from './auth';
import { newReceiptId, receiptHash } from './receipts';
import { newWebhookSecret } from './webhook-signing';
import { SEED_PEOPLE, SEED_POLICIES, SEED_PURPOSES, DEMO_API_KEY } from './seed-data';

/**
 * Demo data generator. Runs once on an empty database (or via `npm run db:seed`).
 * It builds ~60 days of history by replaying randomised user intents through the
 * SAME pure consent rules the live app uses, so the seeded audit chain and
 * consent states are internally consistent. The RNG is seeded so output is stable.
 */

const DAY = 24 * 60 * 60 * 1000;

/** mulberry32: small deterministic PRNG so the demo data is reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let seedPromise: Promise<void> | null = null;

/** Seeds once when the database has no users. Safe to call on every request. */
export async function ensureSeeded(): Promise<void> {
  if (process.env.SEED_DEMO_DATA === 'false') return;
  if (!seedPromise) {
    seedPromise = (async () => {
      const count = await prisma.user.count();
      if (count === 0) await seedDemo();
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

type Event =
  | { t: number; kind: 'user'; userId: string }
  | { t: number; kind: 'view'; userId: string }
  | { t: number; kind: 'grant' | 'withdraw'; userId: string; purposeCode: string }
  | { t: number; kind: 'policy'; version: number; forced: boolean; publisherId: string };

export async function seedDemo(now = Date.now()): Promise<{ users: number; audit: number; receipts: number }> {
  const rand = rng(20260101);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);

  // 1. Purposes
  const purposes = new Map<string, { id: string; rule: PurposeRule; name: string }>();
  for (const [i, p] of SEED_PURPOSES.entries()) {
    const row = await prisma.purpose.create({
      data: {
        code: p.code,
        name: p.name,
        description: p.description,
        whyNeeded: p.whyNeeded,
        dataCategories: JSON.stringify(p.dataCategories),
        retentionDays: p.retentionDays,
        consentValidityDays: p.consentValidityDays,
        mandatory: p.mandatory,
        active: true,
        icon: p.icon,
        tone: p.tone,
        position: i,
      },
    });
    purposes.set(p.code, {
      id: row.id,
      name: p.name,
      rule: { code: p.code, mandatory: p.mandatory, active: true, consentValidityDays: p.consentValidityDays },
    });
  }

  // 2. Policy versions (the forced-reconsent ones drive re-consent events below)
  const publisherPlaceholder = 'seed';
  for (const pol of SEED_POLICIES) {
    await prisma.policyVersion.create({
      data: {
        version: pol.version,
        title: pol.title,
        content: pol.content,
        status: pol.status,
        forceReconsent: pol.forceReconsent,
        publishedAt: pol.daysAgo === null ? null : new Date(now - pol.daysAgo * DAY),
        createdBy: 'Ananya Iyer',
      },
    });
  }

  // 3. Users. Demo accounts first, then the rest.
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const people = [
    ...DEMO_ACCOUNTS.map((a) => ({ ...a, city: a.role === 'USER' ? 'Bengaluru' : 'Bengaluru', language: 'en' })),
    ...SEED_PEOPLE.map((p, i) => ({
      role: 'USER',
      name: p.name,
      email: `${p.name.toLowerCase().replace(/[^a-z ]/g, '').split(' ').join('.')}@demo.consentguard.in`,
      city: p.city,
      language: p.language,
      _index: i,
    })),
  ];

  const events: Event[] = [];
  const userIds: { id: string; role: string; name: string }[] = [];
  for (const [i, p] of people.entries()) {
    const createdAt = i < DEMO_ACCOUNTS.length ? now - 60 * DAY : now - between(59, 40) * DAY;
    const user = await prisma.user.create({
      data: {
        email: p.email,
        name: p.name,
        passwordHash,
        role: p.role,
        city: p.city,
        language: p.language,
        status: 'ACTIVE',
        createdAt: new Date(createdAt),
        lastLoginAt: new Date(now - between(0, 6) * DAY),
      },
    });
    userIds.push({ id: user.id, role: p.role, name: p.name });
    if (p.role !== 'USER') continue; // staff accounts do not hold consents
    events.push({ t: createdAt, kind: 'user', userId: user.id });
    events.push({ t: createdAt + 1000, kind: 'grant', userId: user.id, purposeCode: 'SERVICE_DELIVERY' });
    const views = 1 + Math.floor(rand() * 4);
    for (let v = 0; v < views; v++) events.push({ t: between(createdAt, now), kind: 'view', userId: user.id });
    const chance: Record<string, number> = { MARKETING: 0.6, PERSONALISATION: 0.7, ANALYTICS: 0.55, PARTNER_SHARING: 0.3 };
    for (const [code, p] of Object.entries(chance)) {
      if (rand() > p) continue;
      const g = between(createdAt, now);
      events.push({ t: g, kind: 'grant', userId: user.id, purposeCode: code });
      if (rand() < 0.2) {
        const w = between(g, now);
        events.push({ t: w, kind: 'withdraw', userId: user.id, purposeCode: code });
        if (rand() < 0.3) events.push({ t: between(w, now), kind: 'grant', userId: user.id, purposeCode: code });
      }
    }
  }
  const admin = userIds.find((u) => u.role === 'ADMIN')!;
  for (const pol of SEED_POLICIES) {
    if (pol.daysAgo === null) continue;
    events.push({ t: now - pol.daysAgo * DAY, kind: 'policy', version: pol.version, forced: pol.forceReconsent, publisherId: admin.id });
  }
  void publisherPlaceholder;
  events.sort((a, b) => a.t - b.t);

  // 4. Replay the events through the rules and persist every resulting change.
  const state = new Map<string, ConsentState & { purposeId: string }>();
  const keyOf = (u: string, c: string) => `${u}:${c}`;
  const subjectById = new Map(userIds.map((u) => [u.id, u]));
  const userPurposeIdByCode = (code: string) => purposes.get(code)!.id;
  let currentPolicy = 1;
  let receipts = 0;
  let auditCount = 0;
  const deliverables: { event: string; payload: Record<string, unknown>; createdAt: Date }[] = [];

  for (const ev of events) {
    const at = new Date(Math.round(ev.t));
    if (ev.kind === 'user') {
      await appendAudit({ action: 'user.created', subjectId: ev.userId, summary: 'Data principal account created', createdAt: at });
      auditCount++;
    } else if (ev.kind === 'view') {
      await appendAudit({ action: 'consent.viewed', actorId: ev.userId, actorRole: 'USER', subjectId: ev.userId, summary: 'Viewed the Consent Centre', createdAt: at });
      auditCount++;
    } else if (ev.kind === 'policy') {
      currentPolicy = ev.version;
      await appendAudit({
        action: 'policy.published',
        actorId: ev.publisherId,
        actorRole: 'ADMIN',
        summary: `Policy v${ev.version} published${ev.forced ? ' with forced re-consent' : ''}`,
        payload: { version: ev.version, forceReconsent: ev.forced },
        createdAt: at,
      });
      auditCount++;
      for (const [k, s] of state) {
        const [userId, code] = k.split(':');
        const rule = purposes.get(code)!.rule;
        const next = onPolicyPublished(rule, s, ev.version, ev.forced);
        if (!next) continue;
        if (next.status !== s.status || next.policyVersion !== s.policyVersion) {
          state.set(k, { ...s, ...next });
          await prisma.consent.update({
            where: { userId_purposeId: { userId, purposeId: s.purposeId } },
            data: { status: next.status, policyVersion: next.policyVersion },
          });
          if (next.status === 'PENDING') {
            await appendAudit({
              action: 'consent.reconsent_required',
              subjectId: userId,
              purposeId: s.purposeId,
              summary: `${purposes.get(code)!.name} needs re-consent for policy v${ev.version}`,
              payload: { policyVersion: ev.version },
              createdAt: at,
            });
            auditCount++;
          }
        }
      }
    } else {
      const p = purposes.get(ev.purposeCode)!;
      const k = keyOf(ev.userId, ev.purposeCode);
      const cur = state.get(k) ?? null;
      const decision =
        ev.kind === 'grant'
          ? decideGrant(p.rule, cur, currentPolicy, at)
          : decideWithdraw(p.rule, cur, currentPolicy);
      if (!decision.ok || !decision.changed) continue;
      const next = decision.next;
      state.set(k, { ...next, purposeId: p.id });
      const isGrant = ev.kind === 'grant';
      const summary = `${p.name} ${isGrant ? 'granted' : 'withdrawn'} (policy v${currentPolicy})`;
      const receiptId = newReceiptId();
      await prisma.consent.upsert({
        where: { userId_purposeId: { userId: ev.userId, purposeId: p.id } },
        create: {
          userId: ev.userId,
          purposeId: p.id,
          status: next.status,
          policyVersion: next.policyVersion,
          grantedAt: isGrant ? at : null,
          withdrawnAt: isGrant ? null : at,
          expiresAt: next.expiresAt,
          updatedAt: at,
        },
        update: {
          status: next.status,
          policyVersion: next.policyVersion,
          grantedAt: isGrant ? at : undefined,
          withdrawnAt: isGrant ? null : at,
          expiresAt: next.expiresAt,
          reminderSentAt: null,
          updatedAt: at,
        },
      });
      const audit = await appendAudit({
        action: isGrant ? 'consent.granted' : 'consent.withdrawn',
        actorId: ev.userId,
        actorRole: 'USER',
        subjectId: ev.userId,
        purposeId: p.id,
        summary,
        payload: { policyVersion: currentPolicy, status: next.status, receiptId },
        createdAt: at,
      });
      auditCount++;
      const hash = receiptHash({ id: receiptId, userId: ev.userId, purposeId: p.id, action: next.status, policyVersion: currentPolicy, auditSeq: audit.seq, createdAt: at });
      await prisma.receipt.create({
        data: { id: receiptId, userId: ev.userId, purposeId: p.id, action: next.status, policyVersion: currentPolicy, summary, hash, auditSeq: audit.seq, createdAt: at },
      });
      receipts++;
      deliverables.push({
        event: isGrant ? 'consent.granted' : 'consent.withdrawn',
        payload: { subjectId: ev.userId, purposeCode: ev.purposeCode, status: next.status, policyVersion: currentPolicy, receiptId },
        createdAt: at,
      });
    }
  }
  void userPurposeIdByCode;
  void subjectById;

  // 5. Notifications: a realistic mix for the bell and inboxes.
  const arjun = userIds.find((u) => u.name === 'Arjun Sharma')!;
  const adminId = admin.id;
  const notes: { userId: string; kind: string; title: string; body: string; daysAgo: number; read: boolean }[] = [
    { userId: adminId, kind: 'policy', title: 'Policy v4 is live', body: 'Forced re-consent is running for 1,214 active grants.', daysAgo: 4, read: false },
    { userId: adminId, kind: 'security', title: 'Audit chain verified', body: 'Nightly verification passed across all entries.', daysAgo: 1, read: false },
    { userId: adminId, kind: 'reminder', title: '12 consents expire within 30 days', body: 'Reminders have been queued for the affected principals.', daysAgo: 2, read: true },
    { userId: adminId, kind: 'info', title: 'Webhook endpoint failing', body: 'Partner CRM (sample) returned a DNS error 3 times.', daysAgo: 3, read: false },
    { userId: arjun.id, kind: 'policy', title: 'Please re-confirm your consent', body: 'Personalisation and analytics update changed how we handle some purposes.', daysAgo: 4, read: false },
    { userId: arjun.id, kind: 'reminder', title: 'Consent expiring soon', body: 'Your consent for Product analytics & improvement renews in less than 30 days.', daysAgo: 2, read: false },
    { userId: arjun.id, kind: 'consent', title: 'Consent recorded', body: 'Marketing communications granted (policy v4).', daysAgo: 9, read: true },
    { userId: arjun.id, kind: 'info', title: 'Welcome to ConsentGuard', body: 'Your consent centre is ready. You stay in control of every purpose.', daysAgo: 58, read: true },
  ];
  for (const n of notes) {
    await prisma.notification.create({
      data: { userId: n.userId, kind: n.kind, title: n.title, body: n.body, read: n.read, createdAt: new Date(now - n.daysAgo * DAY) },
    });
  }
  const others = userIds.filter((u) => u.role === 'USER' && u.id !== arjun.id).slice(0, 10);
  for (const u of others) {
    await prisma.notification.create({
      data: { userId: u.id, kind: 'policy', title: 'Please re-confirm your consent', body: 'Policy v4 needs a quick re-confirmation from you.', read: false, createdAt: new Date(now - 4 * DAY + 3600000) },
    });
  }

  // 6. Webhooks with a realistic delivery history.
  const builtIn = await prisma.webhook.create({
    data: { name: 'Built-in test receiver', url: 'pending', secret: newWebhookSecret(), events: JSON.stringify(['consent.granted', 'consent.withdrawn', 'policy.published', 'user.erased', 'consent.expiring']), active: true },
  });
  const appOrigin = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  await prisma.webhook.update({ where: { id: builtIn.id }, data: { url: `${appOrigin}/api/v1/webhooks/receiver?hook=${builtIn.id}` } });
  const crm = await prisma.webhook.create({
    data: { name: 'Partner CRM (sample)', url: 'https://crm.partner-sample.example/hooks/consentguard', secret: newWebhookSecret(), events: JSON.stringify(['consent.withdrawn']), active: true },
  });
  for (const d of deliverables.slice(-30)) {
    await prisma.webhookDelivery.create({
      data: { webhookId: builtIn.id, event: d.event, payload: JSON.stringify({ event: d.event, data: d.payload }), status: 'DELIVERED', attempts: 1, responseCode: 200, signature: 't=0,v1=seed', createdAt: d.createdAt, deliveredAt: d.createdAt },
    });
  }
  const withdrawals = deliverables.filter((d) => d.event === 'consent.withdrawn').slice(-6);
  for (const d of withdrawals) {
    await prisma.webhookDelivery.create({
      data: { webhookId: crm.id, event: d.event, payload: JSON.stringify({ event: d.event, data: d.payload }), status: 'FAILED', attempts: 4, responseCode: null, lastError: 'getaddrinfo ENOTFOUND crm.partner-sample.example', signature: 't=0,v1=seed', createdAt: d.createdAt },
    });
  }

  // 7. Demo API key (only the hash is stored) and a few data-rights requests.
  await prisma.apiKey.create({
    data: { name: 'Demo consent-check key', prefix: DEMO_API_KEY.slice(0, 12), keyHash: hashToken(DEMO_API_KEY), scopes: 'consent:check', createdById: admin.id, createdAt: new Date(now - 50 * DAY), lastUsedAt: new Date(now - 2 * DAY) },
  });
  const others2 = userIds.filter((u) => u.role === 'USER' && u.id !== arjun.id);
  await prisma.dataRequest.create({ data: { userId: others2[0].id, type: 'ACCESS', status: 'COMPLETED', note: 'Requested a copy of their data', createdAt: new Date(now - 20 * DAY), completedAt: new Date(now - 18 * DAY) } });
  await prisma.dataRequest.create({ data: { userId: others2[1].id, type: 'EXPORT', status: 'COMPLETED', note: 'Exported as CSV', createdAt: new Date(now - 9 * DAY), completedAt: new Date(now - 9 * DAY) } });
  await prisma.dataRequest.create({ data: { userId: others2[2].id, type: 'ERASURE', status: 'IN_PROGRESS', note: 'Account closure requested', createdAt: new Date(now - 2 * DAY) } });
  await prisma.dataRequest.create({ data: { userId: arjun.id, type: 'ACCESS', status: 'COMPLETED', note: 'Initial access request', createdAt: new Date(now - 30 * DAY), completedAt: new Date(now - 29 * DAY) } });

  return { users: userIds.length, audit: auditCount, receipts };
}
