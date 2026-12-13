import type { NextResponse } from 'next/server';
import { ACCESS_COOKIE, ACCESS_TTL_SECONDS, REFRESH_COOKIE, REFRESH_TTL_DAYS, cookieOptions } from './auth';

/** Attaches the access and refresh cookies. The refresh cookie is scoped to the auth path. */
export function setAuthCookies(res: NextResponse, access: string, refresh: string) {
  res.cookies.set(ACCESS_COOKIE, access, cookieOptions(ACCESS_TTL_SECONDS));
  res.cookies.set(REFRESH_COOKIE, refresh, cookieOptions(REFRESH_TTL_DAYS * 24 * 3600, '/api/v1/auth'));
}

export function clearAuthCookies(res: NextResponse) {
  res.cookies.set(ACCESS_COOKIE, '', { ...cookieOptions(0), maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, '', { ...cookieOptions(0, '/api/v1/auth'), maxAge: 0 });
}
