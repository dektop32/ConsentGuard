import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ok, handle, parseBody, parseQuery, paged, pageMeta, ApiError } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { appendAudit } from '@/lib/audit';
import { toPurposeDto } from '@/lib/purpose-dto';
import { TONES } from '@/lib/constants';

const Q = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  sort: z.enum(['position', 'name', 'retentionDays', 'updatedAt', 'mandatory']).default('position'),
  dir: z.enum(['asc', 'desc']).default('asc'),
  active: z.enum(['true', 'false']).optional(),
});

/** Purposes: searchable, sortable list (read: admin, officer, auditor). */
export const GET = handle(async (req) => {
  await requireCapability(req, 'purposes:read');
  const q = parseQuery(req, Q);
  const where = {
    ...(q.q ? { OR: [{ name: { contains: q.q } }, { description: { contains: q.q } }, { code: { contains: q.q.toUpperCase() } }] } : {}),
    ...(q.active ? { active: q.active === 'true' } : {}),
  };
  const orderBy = { [q.sort]: q.dir };
  const [total, rows] = await Promise.all([
    prisma.purpose.count({ where }),
    prisma.purpose.findMany({ where, orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
  ]);
  return paged(rows.map(toPurposeDto), pageMeta(total, q.page, q.pageSize));
});

const Create = z
  .object({
    name: z.string().trim().min(3).max(80),
    description: z.string().trim().min(10).max(600),
    whyNeeded: z.string().trim().min(10).max(400),
    dataCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
    retentionDays: z.number().int().min(1).max(3650),
    consentValidityDays: z.number().int().min(1).max(3650).default(365),
    mandatory: z.boolean().default(false),
    icon: z.string().max(40).default('shield-check'),
    tone: z.enum(TONES).default('indigo'),
  })
  .strict();

export const POST = handle(async (req) => {
  const p = await requireCapability(req, 'purposes:write');
  const body = await parseBody(req, Create);
  const base = body.name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'PURPOSE';
  let code = base;
  for (let i = 2; await prisma.purpose.findUnique({ where: { code } }); i++) code = `${base}_${i}`;
  const last = await prisma.purpose.findFirst({ orderBy: { position: 'desc' }, select: { position: true } });
  const row = await prisma.purpose.create({
    data: { ...body, code, dataCategories: JSON.stringify(body.dataCategories), position: (last?.position ?? 0) + 1 },
  });
  await appendAudit({ action: 'purpose.created', actorId: p.id, actorRole: p.role, purposeId: row.id, summary: `Purpose created: ${row.name}` });
  return ok(toPurposeDto(row), { status: 201 });
});
