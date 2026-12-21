import { createPrismaClient, hashPassword } from '@taskflow/db';

export const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'avi@acme.co.il';
export const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Taskflow-Admin-2026';
export const LOCK_EMAIL = 'lock-test@acme.co.il';

/** Puts the seeded admin back to Hebrew and unlocked, and (re)creates a user for the lockout test. */
export default async function globalSetup(): Promise<void> {
  const url = process.env.DATABASE_URL ?? 'postgresql://taskflow:taskflow@localhost:5432/taskflow';
  const prisma = createPrismaClient(url);
  const admin = await prisma.user.update({
    where: { email: ADMIN_EMAIL },
    data: { locale: 'he', failedSignIns: 0, lockedUntil: null },
  });
  const lockUser = await prisma.user.upsert({
    where: { email: LOCK_EMAIL },
    update: { failedSignIns: 0, lockedUntil: null, status: 'active' },
    create: { orgId: admin.orgId, email: LOCK_EMAIL, name: 'בדיקת נעילה', status: 'active', emailVerified: true },
  });
  await prisma.account.deleteMany({ where: { userId: lockUser.id } });
  await prisma.account.create({
    data: { userId: lockUser.id, accountId: lockUser.id, providerId: 'credential', password: await hashPassword(ADMIN_PASSWORD) },
  });
  await prisma.$disconnect();
}
