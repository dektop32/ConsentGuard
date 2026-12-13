// Chooses the Prisma schema for the database in DATABASE_URL.
// - postgres:// or postgresql:// -> prisma/postgres/schema.prisma (migrations in prisma/postgres/migrations)
// - anything else (default)      -> prisma/schema.prisma (SQLite, migrations in prisma/migrations)
// Copies the selected schema to prisma/schema.prisma so `prisma generate` builds
// the matching client. Set DB_PROVIDER=postgresql to force Postgres at build time.
import { copyFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const url = process.env.DATABASE_URL ?? '';
const forced = process.env.DB_PROVIDER;
const isPg = forced === 'postgresql' || /^postgres(ql)?:\/\//.test(url);
const source = isPg ? 'prisma/postgres/schema.prisma' : 'prisma/schema.prisma';
if (isPg) copyFileSync(source, 'prisma/schema.prisma');
console.log(`[db] provider=${isPg ? 'postgresql' : 'sqlite'} schema=${source}`);
execSync('npx prisma generate', { stdio: 'inherit' });
