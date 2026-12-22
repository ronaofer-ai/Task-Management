import { removeTestData, testDb } from './global-setup';

export default async function globalTeardown(): Promise<void> {
  const prisma = testDb();
  await removeTestData(prisma);
  await prisma.$disconnect();
}
