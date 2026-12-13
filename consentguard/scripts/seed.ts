// `npm run db:seed` - seeds demo data into an empty database.
import { prisma } from '../src/lib/db';
import { seedDemo } from '../src/lib/seed';

seedDemo()
  .then((r) => console.log(`Seeded ${r.users} users, ${r.audit} audit entries, ${r.receipts} receipts.`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
