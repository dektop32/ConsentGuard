// Wipes every table and re-seeds demo data. Destructive: intended for demos and local dev.
import { prisma } from '../src/lib/db';
import { seedDemo } from '../src/lib/seed';

async function main() {
  // Delete children before parents to respect foreign keys.
  await prisma.webhookDelivery.deleteMany();
  await prisma.webhook.deleteMany();
  await prisma.receipt.deleteMany();
  await prisma.consent.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.dataRequest.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.apiKey.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.policyVersion.deleteMany();
  await prisma.purpose.deleteMany();
  await prisma.user.deleteMany();
  const r = await seedDemo();
  console.log(`Reset complete: ${r.users} users, ${r.audit} audit entries, ${r.receipts} receipts.`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
