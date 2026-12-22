import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { createPrismaClient, hashPassword, type PrismaClient } from '@taskflow/db';

const dbPackageDir = fileURLToPath(new URL('../../../packages/db', import.meta.url));

/** A throwaway Postgres in Docker with the real migrations applied. */
export async function startDatabase(): Promise<{ container: StartedPostgreSqlContainer; url: string; prisma: PrismaClient }> {
  const container = await new PostgreSqlContainer('postgres:17').start();
  const url = container.getConnectionUri();
  const migrate = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
  });
  if (migrate.status !== 0) throw new Error(`migrate failed: ${migrate.stderr || migrate.stdout}`);
  return { container, url, prisma: createPrismaClient(url) };
}

export async function createUser(
  prisma: PrismaClient,
  orgId: string,
  data: { email: string; password: string; name: string; status?: 'active' | 'invited' | 'disabled'; systemRole?: 'user' | 'admin' },
) {
  const user = await prisma.user.create({
    data: { orgId, email: data.email, name: data.name, status: data.status ?? 'active', systemRole: data.systemRole ?? 'user', emailVerified: true },
  });
  await prisma.account.create({
    data: { userId: user.id, accountId: user.id, providerId: 'credential', password: await hashPassword(data.password) },
  });
  return user;
}
