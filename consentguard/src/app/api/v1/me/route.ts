import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ok, handle, parseBody } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { cityString, languageSchema, nameSchema, phoneSchema } from '@/lib/schemas';
import { toUserDto } from '@/lib/users';

const Patch = z
  .object({
    name: nameSchema.optional(),
    city: cityString.optional(),
    phone: phoneSchema.optional(),
    language: languageSchema.optional(),
    theme: z.enum(['light', 'dark', 'system']).optional(),
    notifyEmail: z.boolean().optional(),
    notifyInApp: z.boolean().optional(),
  })
  .strict();

export const GET = handle(async (req) => {
  const p = await requireUser(req);
  return ok(toUserDto(await prisma.user.findUniqueOrThrow({ where: { id: p.id } })));
});

/** Profile and preferences (name, language, theme, notification toggles). */
export const PATCH = handle(async (req) => {
  const p = await requireUser(req);
  const body = await parseBody(req, Patch);
  const updated = await prisma.user.update({ where: { id: p.id }, data: body });
  return ok(toUserDto(updated));
});
