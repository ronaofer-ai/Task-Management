/**
 * Seed: the organization with the Israeli holidays, and the first system admin.
 * Values come from environment variables; defaults for local use are in .env.example.
 * Running it again updates the admin instead of duplicating it.
 */
import { israeliHolidays, meetsPasswordRules } from '@taskflow/domain';
import { createPrismaClient } from './client.js';
import { hashPassword } from './password-hash.js';

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

async function main(): Promise<void> {
  const prisma = createPrismaClient(required('DATABASE_URL'));
  const orgName = process.env.SEED_ORG_NAME ?? 'Acme Technologies';
  const email = required('SEED_ADMIN_EMAIL').trim().toLowerCase();
  const password = required('SEED_ADMIN_PASSWORD');
  const name = process.env.SEED_ADMIN_NAME ?? 'אבי שרון';
  const title = process.env.SEED_ADMIN_TITLE ?? 'מנהל מערכת';
  if (!meetsPasswordRules(password)) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 10 characters and mix letters and digits');
  }

  const org = (await prisma.org.findFirst({ where: { name: orgName } })) ?? (await prisma.org.create({ data: { name: orgName } }));
  // Only when the calendar is empty, so holidays the admin removed do not come back.
  if ((await prisma.holiday.count({ where: { orgId: org.id } })) === 0) {
    const year = new Date().getFullYear();
    await prisma.holiday.createMany({
      data: [...israeliHolidays(year), ...israeliHolidays(year + 1)].map((h) => ({ ...h, date: new Date(h.date), orgId: org.id })),
    });
  }
  const user = await prisma.user.upsert({
    where: { email },
    update: { name, title, systemRole: 'admin', status: 'active', failedSignIns: 0, lockedUntil: null },
    create: { orgId: org.id, email, name, title, systemRole: 'admin', status: 'active', emailVerified: true, locale: 'he' },
  });
  const passwordHash = await hashPassword(password);
  const existing = await prisma.account.findFirst({ where: { userId: user.id, providerId: 'credential' } });
  if (existing) {
    await prisma.account.update({ where: { id: existing.id }, data: { password: passwordHash } });
  } else {
    await prisma.account.create({ data: { userId: user.id, accountId: user.id, providerId: 'credential', password: passwordHash } });
  }
  console.log(`Seeded org "${org.name}" and admin ${email}`);
  await prisma.$disconnect();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
