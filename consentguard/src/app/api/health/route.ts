import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Deployment health check. Verifies the database answers a trivial query. */
export async function GET() {
  const started = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({
      status: 'ok',
      database: 'ok',
      latencyMs: Date.now() - started,
      version: process.env.npm_package_version ?? '1.0.0',
      engine: process.env.DATABASE_URL?.startsWith('postgres') ? 'postgresql' : 'sqlite',
      time: new Date().toISOString(),
    });
  } catch {
    return Response.json({ status: 'degraded', database: 'unreachable', time: new Date().toISOString() }, { status: 503 });
  }
}
