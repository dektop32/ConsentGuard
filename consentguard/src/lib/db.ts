import { PrismaClient } from '@prisma/client';

// One Prisma client per process. In development, Next.js hot reloads modules,
// so we stash the client on globalThis to avoid opening a new connection each time.
const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.__prisma = prisma;
