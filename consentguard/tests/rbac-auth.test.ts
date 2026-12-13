import { describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { SignJWT } from 'jose';
import { can, PERMISSIONS, ROLES, SERVICE_ROLE } from '@/lib/constants';
import { ACCESS_TTL_SECONDS, hashToken, isLocked, jwtSecret, signAccessToken, verifyAccessToken, generateApiKey, MAX_FAILED_LOGINS, LOCKOUT_MINUTES } from '@/lib/auth';
import { verifySignature, signPayload, assertSafeWebhookUrl } from '@/lib/webhook-signing';

describe('RBAC matrix', () => {
  it('admins can manage everything that staff can', () => {
    expect(can('ADMIN', 'users:erase')).toBe(true);
    expect(can('ADMIN', 'developer:manage')).toBe(true);
    expect(can('ADMIN', 'audit:verify')).toBe(true);
  });
  it('auditors are read-only on the audit trail and cannot change policy or purposes', () => {
    expect(can('AUDITOR', 'audit:read')).toBe(true);
    expect(can('AUDITOR', 'audit:verify')).toBe(true);
    expect(can('AUDITOR', 'policies:write')).toBe(false);
    expect(can('AUDITOR', 'purposes:write')).toBe(false);
    expect(can('AUDITOR', 'users:write')).toBe(false);
    expect(can('AUDITOR', 'developer:manage')).toBe(false);
  });
  it('officers manage purposes and policies but cannot erase or manage API keys', () => {
    expect(can('OFFICER', 'policies:write')).toBe(true);
    expect(can('OFFICER', 'users:erase')).toBe(false);
    expect(can('OFFICER', 'developer:manage')).toBe(false);
    expect(can('OFFICER', 'audit:read')).toBe(false);
  });
  it('data principals only get self-service consent capabilities', () => {
    expect(can('USER', 'consent:self')).toBe(true);
    expect(can('USER', 'users:read')).toBe(false);
    expect(can('USER', 'audit:read')).toBe(false);
    expect(can('USER', 'analytics:read')).toBe(false);
  });
  it('service keys may only call the consent check', () => {
    expect(can(SERVICE_ROLE, 'consent:check')).toBe(true);
    for (const cap of Object.keys(PERMISSIONS)) {
      if (cap === 'consent:check') continue;
      expect(can(SERVICE_ROLE, cap as keyof typeof PERMISSIONS), cap).toBe(false);
    }
  });
  it('unknown or missing roles are denied everything', () => {
    expect(can(undefined, 'consent:self')).toBe(false);
    expect(can('HACKER', 'consent:self')).toBe(false);
    for (const r of ROLES) expect(typeof r).toBe('string');
  });
});

describe('JWT access tokens', () => {
  it('round-trips a valid token with the right claims', async () => {
    const token = await signAccessToken({ id: 'u1', email: 'a@b.in', name: 'Asha', role: 'ADMIN' });
    const p = await verifyAccessToken(token);
    expect(p).toMatchObject({ id: 'u1', role: 'ADMIN', email: 'a@b.in' });
  });

  it('rejects a token whose payload was edited to escalate the role', async () => {
    const token = await signAccessToken({ id: 'u1', email: 'a@b.in', name: 'Asha', role: 'USER' });
    const [h, , s] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'u1', role: 'ADMIN', iss: 'consentguard', exp: 4102444800 })).toString('base64url');
    expect(await verifyAccessToken(`${h}.${forged}.${s}`)).toBeNull();
  });

  it('rejects an expired token', async () => {
    const expired = await new SignJWT({ role: 'USER' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setIssuer('consentguard')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(jwtSecret());
    expect(await verifyAccessToken(expired)).toBeNull();
  });

  it('rejects a token signed with a different issuer', async () => {
    const other = await new SignJWT({ role: 'ADMIN' }).setProtectedHeader({ alg: 'HS256' }).setSubject('u1').setIssuer('someone-else').setExpirationTime('5m').sign(jwtSecret());
    expect(await verifyAccessToken(other)).toBeNull();
  });

  it('keeps access tokens short-lived', () => {
    expect(ACCESS_TTL_SECONDS).toBeLessThanOrEqual(15 * 60);
  });
});

describe('passwords, lockout and API keys', () => {
  it('bcrypt hashes verify and never equal the plain password', async () => {
    const hash = await bcrypt.hash('Demo@1234', 4);
    expect(hash).not.toContain('Demo@1234');
    expect(await bcrypt.compare('Demo@1234', hash)).toBe(true);
    expect(await bcrypt.compare('demo@1234', hash)).toBe(false);
  });

  it('lockout applies only while the lock is in the future', () => {
    const now = new Date('2026-12-13T10:00:00Z');
    expect(isLocked(new Date(now.getTime() + LOCKOUT_MINUTES * 60_000), now)).toBe(true);
    expect(isLocked(new Date(now.getTime() - 1), now)).toBe(false);
    expect(isLocked(null, now)).toBe(false);
    expect(MAX_FAILED_LOGINS).toBeGreaterThanOrEqual(3);
  });

  it('API keys are random, prefixed, and stored only as a hash', () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.raw.startsWith('cg_live_')).toBe(true);
    expect(a.raw).not.toBe(b.raw);
    expect(a.hash).toBe(hashToken(a.raw));
    expect(a.hash).not.toContain(a.raw);
    expect(a.prefix).toBe(a.raw.slice(0, 12));
  });
});

describe('webhook signing and SSRF guard', () => {
  const secret = 'whsec_test';
  it('accepts a correctly signed body within the tolerance window', () => {
    const ts = 1_800_000_000;
    const header = signPayload(secret, ts, '{"a":1}');
    expect(verifySignature(secret, header, '{"a":1}', ts + 10).valid).toBe(true);
  });
  it('rejects tampered bodies, wrong secrets and replayed timestamps', () => {
    const ts = 1_800_000_000;
    const header = signPayload(secret, ts, '{"a":1}');
    expect(verifySignature(secret, header, '{"a":2}', ts).valid).toBe(false);
    expect(verifySignature('other', header, '{"a":1}', ts).valid).toBe(false);
    expect(verifySignature(secret, header, '{"a":1}', ts + 3600).reason).toMatch(/tolerance/);
  });
  it('blocks private and loopback webhook targets but allows the app origin', () => {
    expect(() => assertSafeWebhookUrl('http://169.254.169.254/latest', 'https://app.example')).toThrow();
    expect(() => assertSafeWebhookUrl('http://localhost:8080/x', 'https://app.example')).toThrow();
    expect(() => assertSafeWebhookUrl('ftp://example.com', 'https://app.example')).toThrow();
    expect(() => assertSafeWebhookUrl('https://app.example/api/v1/webhooks/receiver', 'https://app.example')).not.toThrow();
    expect(() => assertSafeWebhookUrl('https://crm.partner.in/hook', 'https://app.example')).not.toThrow();
  });
});
