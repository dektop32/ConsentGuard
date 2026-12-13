import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ApiError, handle } from '@/lib/http';
import { REFRESH_COOKIE, hashToken, issueRefreshToken, signAccessToken, ACCESS_TTL_SECONDS } from '@/lib/auth';
import { clearAuthCookies, setAuthCookies } from '@/lib/session';
import { toUserDto } from '@/lib/users';

/** Rotates the refresh token: the presented token is revoked and a new one issued. */
export const POST = handle(async (req) => {
  const cookie = req.headers.get('cookie') ?? '';
  const raw = cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${REFRESH_COOKIE}=`))?.slice(REFRESH_COOKIE.length + 1);
  if (!raw) throw new ApiError(401, 'NO_REFRESH', 'Your session has ended. Please sign in again.');

  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(decodeURIComponent(raw)) }, include: { user: true } });
  if (!row || row.revokedAt || row.expiresAt < new Date() || row.user.status !== 'ACTIVE') {
    const res = NextResponse.json({ error: { code: 'REFRESH_INVALID', message: 'Your session has ended. Please sign in again.' } }, { status: 401 });
    clearAuthCookies(res);
    return res;
  }
  await prisma.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  const access = await signAccessToken(row.user);
  const refresh = await issueRefreshToken(row.user.id);
  const res = NextResponse.json({ data: { user: toUserDto(row.user), expiresIn: ACCESS_TTL_SECONDS } });
  setAuthCookies(res, access, refresh);
  return res;
});
