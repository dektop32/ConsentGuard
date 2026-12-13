import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ApiError, handle, ok, paged, parseBody, parseQuery, pageMeta } from '@/lib/http';
import { requireCapability, hashPassword } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { toUserDto } from '@/lib/users';
import { emailSchema, nameSchema, cityString } from '@/lib/schemas';
import { ROLES } from '@/lib/constants';
import { randomBytes } from 'crypto';

const Q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ERASED']).optional(),
  role: z.enum(ROLES).optional(),
  sort: z.enum(['name', 'createdAt', 'email', 'lastLoginAt']).default('createdAt'),
  dir: z.enum(['asc', 'desc']).default('desc'),
});

/** Users table: search, filter by status and role, sort, paginate. Includes each principal's granted count. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'users:read');
  const q = parseQuery(req, Q);
  const where = {
    ...(q.q ? { OR: [{ name: { contains: q.q } }, { email: { contains: q.q.toLowerCase() } }, { city: { contains: q.q } }] } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.role ? { role: q.role } : {}),
  };
  const [total, rows, grants] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, orderBy: { [q.sort]: q.dir }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.consent.groupBy({ by: ['userId'], where: { status: 'GRANTED' }, _count: { _all: true } }),
  ]);
  const grantMap = new Map(grants.map((g) => [g.userId, g._count._all]));
  return paged(
    rows.map((u) => ({ ...toUserDto(u), grantedCount: grantMap.get(u.id) ?? 0 })),
    pageMeta(total, q.page, q.pageSize),
  );
});

const Create = z
  .object({
    name: nameSchema,
    email: emailSchema,
    city: cityString.default(''),
    role: z.enum(ROLES).default('USER'),
  })
  .strict();

/** Creates an account. A one-time temporary password is returned so the admin can hand it over. */
export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'users:write');
  const body = await parseBody(req, Create);
  if (body.role !== 'USER' && p.role !== 'ADMIN') throw new ApiError(403, 'FORBIDDEN', 'Only admins can create staff accounts.');
  if (await prisma.user.findUnique({ where: { email: body.email } })) throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
  const tempPassword = `Cg-${randomBytes(6).toString('base64url')}1`;
  const user = await prisma.user.create({ data: { ...body, passwordHash: await hashPassword(tempPassword) } });
  if (user.role === 'USER') {
    const purposes = await prisma.purpose.findMany({ where: { active: true } });
    for (const pu of purposes) {
      if (pu.mandatory) continue;
      await prisma.consent.create({ data: { userId: user.id, purposeId: pu.id, status: 'PENDING', policyVersion: 1 } });
    }
  }
  await appendAudit({ action: 'user.created', actorId: p.id, actorRole: p.role, subjectId: user.id, summary: `${user.role === 'USER' ? 'Data principal' : 'Staff'} account created` });
  return ok({ user: toUserDto(user), tempPassword }, { status: 201 });
});
