import { z } from 'zod';
import { prisma } from '@/lib/db';
import { handle, ok, parseQuery } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { can } from '@/lib/constants';

const Q = z.object({ q: z.string().trim().min(1).max(80) });

/** Global search for the top bar and command palette: purposes, and users for staff roles. */
export const GET = handle(async (req) => {
  const p = await requireUser(req);
  const { q } = parseQuery(req, Q);
  const purposes = await prisma.purpose.findMany({ where: { OR: [{ name: { contains: q } }, { code: { contains: q.toUpperCase() } }] }, take: 6, select: { id: true, name: true, code: true } });
  const users = can(p.role, 'users:read')
    ? await prisma.user.findMany({ where: { role: 'USER', OR: [{ name: { contains: q } }, { email: { contains: q.toLowerCase() } }] }, take: 6, select: { id: true, name: true, email: true, city: true } })
    : [];
  return ok({ purposes, users });
});
