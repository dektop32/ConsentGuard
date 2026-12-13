import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { handle } from '@/lib/http';
import { REFRESH_COOKIE, hashToken } from '@/lib/auth';
import { clearAuthCookies } from '@/lib/session';

/** Revokes the refresh token (if any) and clears cookies. */
export const POST = handle(async (req) => {
  const cookie = req.headers.get('cookie') ?? '';
  const raw = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${REFRESH_COOKIE}=`))?.slice(REFRESH_COOKIE.length + 1);
  if (raw) {
    await prisma.refreshToken.updateMany({ where: { tokenHash: hashToken(decodeURIComponent(raw)), revokedAt: null }, data: { revokedAt: new Date() } });
  }
  const res = NextResponse.json({ data: { ok: true } });
  clearAuthCookies(res);
  return res;
});
