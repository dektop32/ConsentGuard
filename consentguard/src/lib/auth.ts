import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { prisma } from './db';
import { can, SERVICE_ROLE, type Capability } from './constants';
import { ApiError } from './http';

/**
 * Authentication: short-lived JWT access tokens + rotating opaque refresh tokens
 * (stored hashed), bcrypt password hashes, lockout after repeated failures,
 * and hashed API keys for service-to-service calls.
 */

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_DAYS = 7;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

export interface Principal {
  id: string;
  email: string;
  name: string;
  role: string; // ADMIN | OFFICER | AUDITOR | USER | SERVICE
  apiKeyId?: string;
}

export function jwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set (16+ chars) in production');
    }
    // Development fallback so `npm run dev` works out of the box. Never used in production.
    return new TextEncoder().encode('dev-only-insecure-secret-change-me');
  }
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(p: Pick<Principal, 'id' | 'email' | 'name' | 'role'>): Promise<string> {
  return new SignJWT({ email: p.email, name: p.name, role: p.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(p.id)
    .setIssuedAt()
    .setIssuer('consentguard')
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(jwtSecret());
}

export async function verifyAccessToken(token: string): Promise<Principal | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret(), { issuer: 'consentguard' });
    if (!payload.sub || typeof payload.role !== 'string') return null;
    return {
      id: payload.sub,
      email: String(payload.email ?? ''),
      name: String(payload.name ?? ''),
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

/** Creates a refresh token, stores only its hash, returns the raw value once. */
export async function issueRefreshToken(userId: string): Promise<string> {
  const raw = randomBytes(32).toString('base64url');
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 3600 * 1000),
    },
  });
  return raw;
}

export function generateApiKey(): { raw: string; prefix: string; hash: string } {
  const raw = `cg_live_${randomBytes(24).toString('hex')}`;
  return { raw, prefix: raw.slice(0, 12), hash: hashToken(raw) };
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Resolves the caller from either a Bearer JWT (cookie or header) or an API key.
 * Returns null when unauthenticated.
 */
export async function getPrincipal(req: Request): Promise<Principal | null> {
  const header = req.headers.get('authorization') ?? '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const apiKey = req.headers.get('x-api-key') ?? (bearer.startsWith('cg_live_') ? bearer : '');

  if (apiKey) {
    const key = await prisma.apiKey.findUnique({ where: { keyHash: hashToken(apiKey) } });
    if (!key || key.revokedAt) return null;
    // Best-effort usage stamp; failures here must not break the request.
    prisma.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
    return { id: `key:${key.id}`, email: '', name: key.name, role: SERVICE_ROLE, apiKeyId: key.id };
  }

  const token = bearer || (await cookies()).get('cg_access')?.value || '';
  if (!token) return null;
  const principal = await verifyAccessToken(token);
  if (!principal) return null;
  const user = await prisma.user.findUnique({ where: { id: principal.id }, select: { status: true, role: true } });
  if (!user || user.status !== 'ACTIVE') return null;
  // Role is re-read from the DB so demotions take effect immediately.
  return { ...principal, role: user.role };
}

/** Throws 401/403 unless the caller holds the capability. */
export async function requireCapability(req: Request, capability: Capability): Promise<Principal> {
  const p = await getPrincipal(req);
  if (!p) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  if (!can(p.role, capability)) {
    throw new ApiError(403, 'FORBIDDEN', 'Your role does not have access to this action.');
  }
  return p;
}

/** Any signed-in human principal (not a service key). */
export async function requireUser(req: Request): Promise<Principal> {
  const p = await getPrincipal(req);
  if (!p) throw new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.');
  if (p.role === SERVICE_ROLE) throw new ApiError(403, 'FORBIDDEN', 'API keys cannot use this endpoint.');
  return p;
}

/** Records a failed login and locks the account after MAX_FAILED_LOGINS attempts. */
export async function registerFailedLogin(userId: string): Promise<{ locked: boolean }> {
  const u = await prisma.user.update({
    where: { id: userId },
    data: { failedLogins: { increment: 1 } },
    select: { failedLogins: true },
  });
  if (u.failedLogins >= MAX_FAILED_LOGINS) {
    await prisma.user.update({
      where: { id: userId },
      data: {
        failedLogins: 0,
        lockedUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000),
      },
    });
    return { locked: true };
  }
  return { locked: false };
}

export function isLocked(lockedUntil: Date | null | undefined, now = new Date()): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

export const ACCESS_COOKIE = 'cg_access';
export const REFRESH_COOKIE = 'cg_refresh';

export function cookieOptions(maxAgeSeconds: number, path = '/') {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path,
    maxAge: maxAgeSeconds,
  };
}
