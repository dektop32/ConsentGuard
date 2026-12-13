import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, parseBody, rateLimit } from '@/lib/http';
import { isLocked, LOCKOUT_MINUTES, registerFailedLogin, signAccessToken, issueRefreshToken, verifyPassword, ACCESS_TTL_SECONDS } from '@/lib/auth';
import { emailSchema } from '@/lib/schemas';
import { ROLES } from '@/lib/constants';
import { setAuthCookies } from '@/lib/session';
import { toUserDto } from '@/lib/users';

const Body = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(200),
    // The login screen is role-based: the chosen role must match the account.
    role: z.enum(ROLES).optional(),
  })
  .strict();

export const POST = handle(async (req) => {
  rateLimit(req, 'login', 20);
  const body = await parseBody(req, Body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });

  // Generic message for unknown or inactive accounts, so attackers cannot enumerate emails.
  if (!user || user.status !== 'ACTIVE') {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  if (isLocked(user.lockedUntil)) {
    throw new ApiError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.`);
  }
  const valid = await verifyPassword(body.password, user.passwordHash);
  if (!valid) {
    const { locked } = await registerFailedLogin(user.id);
    if (locked) throw new ApiError(423, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.`);
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  if (body.role && body.role !== user.role) {
    throw new ApiError(403, 'ROLE_MISMATCH', `This account is not a ${body.role.toLowerCase()} account. Pick the right role tab.`);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  const access = await signAccessToken(user);
  const refresh = await issueRefreshToken(user.id);
  const res = NextResponse.json({
    data: { user: toUserDto({ ...user, lastLoginAt: new Date() }), expiresIn: ACCESS_TTL_SECONDS },
  });
  setAuthCookies(res, access, refresh);
  return res;
});
