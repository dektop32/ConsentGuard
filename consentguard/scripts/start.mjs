// Production entrypoint: apply migrations for the active database, then start Next.js.
// Used by the Dockerfile and render.yaml. Fails fast if migrations fail.
import { spawn, execSync } from 'node:child_process';

const url = process.env.DATABASE_URL ?? '';
const isPg = /^postgres(ql)?:\/\//.test(url);
const schema = isPg ? 'prisma/postgres/schema.prisma' : 'prisma/schema.prisma';

console.log(`[start] applying migrations (${isPg ? 'postgresql' : 'sqlite'})`);
try {
  execSync(`npx prisma migrate deploy --schema ${schema}`, { stdio: 'inherit' });
} catch {
  console.error('[start] migration failed; not starting the server');
  process.exit(1);
}

const port = process.env.PORT ?? '3000';
const child = spawn('npx', ['next', 'start', '-H', '0.0.0.0', '-p', port], { stdio: 'inherit' });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 0));
