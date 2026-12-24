import { createPrismaClient, hashPassword } from '@taskflow/db';

export const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'avi@acme.co.il';
export const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Taskflow-Admin-2026';
export const LOCK_EMAIL = 'lock-test@acme.co.il';
/** An active user without the admin role. */
export const MEMBER_EMAIL = 'e2e-member@acme.co.il';
/** Every user, team and project the tests create starts with these, so they can be found and removed. */
export const E2E_USER_PREFIX = 'e2e-';
export const E2E_TEAM_PREFIX = 'E2E ';
export const E2E_PROJECT_PREFIX = 'E2E ';

type Db = ReturnType<typeof createPrismaClient>;

export function testDb(): Db {
  return createPrismaClient(process.env.DATABASE_URL ?? 'postgresql://taskflow:taskflow@localhost:5432/taskflow');
}

/** Removes only what the tests created. */
export async function removeTestData(prisma: Db): Promise<void> {
  const users = await prisma.user.findMany({ where: { email: { startsWith: E2E_USER_PREFIX } }, select: { id: true } });
  const teams = await prisma.team.findMany({ where: { name: { startsWith: E2E_TEAM_PREFIX } }, select: { id: true } });
  const projects = await prisma.project.findMany({ where: { name: { startsWith: E2E_PROJECT_PREFIX } }, select: { id: true, tasks: { select: { id: true } } } });
  const userIds = users.map((u) => u.id);
  const ids = [...userIds, ...teams.map((t) => t.id), ...projects.flatMap((p) => [p.id, ...p.tasks.map((t) => t.id)])];
  await prisma.historyEvent.deleteMany({ where: { OR: [{ actorId: { in: userIds } }, { entityId: { in: ids } }] } });
  await prisma.project.deleteMany({ where: { id: { in: ids } } });
  await prisma.team.deleteMany({ where: { id: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function userWithPassword(prisma: Db, orgId: string, email: string, name: string): Promise<void> {
  const user = await prisma.user.upsert({
    where: { email },
    update: { failedSignIns: 0, lockedUntil: null, status: 'active' },
    create: { orgId, email, name, status: 'active', emailVerified: true },
  });
  await prisma.account.deleteMany({ where: { userId: user.id } });
  await prisma.account.create({
    data: { userId: user.id, accountId: user.id, providerId: 'credential', password: await hashPassword(ADMIN_PASSWORD) },
  });
}

/** Puts the seeded admin back to Hebrew and unlocked, and (re)creates the users the tests need. */
export default async function globalSetup(): Promise<void> {
  const prisma = testDb();
  const admin = await prisma.user.update({
    where: { email: ADMIN_EMAIL },
    data: { locale: 'he', failedSignIns: 0, lockedUntil: null },
  });
  await removeTestData(prisma);
  await userWithPassword(prisma, admin.orgId, LOCK_EMAIL, 'בדיקת נעילה');
  await userWithPassword(prisma, admin.orgId, MEMBER_EMAIL, 'חבר בדיקה');
  await prisma.$disconnect();
}
