import { createPrismaClient, type PrismaClient } from '@taskflow/db';

export const PRISMA = Symbol('PRISMA');
export type { PrismaClient };
export { createPrismaClient };
