import { z } from 'zod';

export const ConsentActionBody = z.object({ purposeId: z.string().min(1).max(64) }).strict();

export const BulkBody = z
  .object({
    userId: z.string().min(1).max(64).optional(),
    items: z
      .array(z.object({ purposeId: z.string().min(1).max(64), action: z.enum(['grant', 'withdraw']) }))
      .min(1, 'Pick at least one purpose.')
      .max(20),
  })
  .strict();
