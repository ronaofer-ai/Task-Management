import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { PrismaClient } from '@taskflow/db';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createUser, startDatabase } from './setup-db.js';

const PASSWORD = 'Correct-Horse-42';
const ORIGIN = 'http://localhost:5173';

let container: StartedPostgreSqlContainer;
let prisma: PrismaClient;
let app: INestApplication;
let server: Parameters<typeof request>[0];

beforeAll(async () => {
  const db = await startDatabase();
  container = db.container;
  prisma = db.prisma;
  const org = await prisma.org.create({ data: { name: 'Acme Technologies' } });
  await createUser(prisma, org.id, { email: 'admin@acme.test', password: PASSWORD, name: 'Admin User', systemRole: 'admin' });
  await createUser(prisma, org.id, { email: 'locked@acme.test', password: PASSWORD, name: 'Lock Test' });
  await createUser(prisma, org.id, { email: 'off@acme.test', password: PASSWORD, name: 'Disabled User', status: 'disabled' });
  await createUser(prisma, org.id, { email: 'new@acme.test', password: PASSWORD, name: 'Invited User', status: 'invited' });

  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: db.url,
    BETTER_AUTH_SECRET: 'integration-test-secret-0123456789abcdef',
    BETTER_AUTH_URL: ORIGIN,
    WEB_ORIGIN: ORIGIN,
    PWNED_CHECK: 'false',
  });
  ({ app } = await createApp(config));
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  await container?.stop();
});

const signIn = (email: string, password = PASSWORD) =>
  request(server).post('/api/v1/session').set('Origin', ORIGIN).send({ email, password });

describe('session and profile API', () => {
  it('reports health', async () => {
    await request(server).get('/api/v1/health').expect(200, { status: 'ok' });
  });

  it('requires a session for /me, in the uniform error format', async () => {
    const res = await request(server).get('/api/v1/me').expect(401);
    expect(res.body).toEqual({ code: 'UNAUTHENTICATED', message: expect.any(String), messageKey: 'errors.unauthenticated' });
  });

  it('rejects invalid input with 400', async () => {
    const res = await request(server).post('/api/v1/session').send({ email: 'not-an-email', password: 'x' }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('says clearly that an email was not invited, and that a password is wrong', async () => {
    const a = await signIn('nobody@acme.test').expect(401);
    const b = await signIn('admin@acme.test', 'Wrong-pass-1').expect(401);
    expect(a.body).toMatchObject({ code: 'ACCOUNT_NOT_FOUND', messageKey: 'auth.errors.ACCOUNT_NOT_FOUND' });
    expect(b.body.code).toBe('INVALID_CREDENTIALS');
    await prisma.user.update({ where: { email: 'admin@acme.test' }, data: { failedSignIns: 0 } });
  });

  it('signs in with a secure session cookie and returns the user with allowedActions', async () => {
    const res = await signIn('admin@acme.test').expect(200);
    const cookie = res.headers['set-cookie'] as unknown as string[];
    const session = cookie.find((c) => c.startsWith('taskflow.session_token='))!;
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/SameSite=Lax/i);
    expect(res.body).toMatchObject({
      email: 'admin@acme.test',
      systemRole: 'admin',
      locale: 'he',
      org: { name: 'Acme Technologies' },
      allowedActions: ['profile.updateName', 'profile.updateLocale', 'org.manageUsers', 'org.manageTeams', 'org.manageSettings'],
    });
  });

  it('keeps the language choice for the user across sessions (ORG-5)', async () => {
    const agent = request.agent(server);
    await agent.post('/api/v1/session').set('Origin', ORIGIN).send({ email: 'admin@acme.test', password: PASSWORD }).expect(200);
    await agent.patch('/api/v1/me').set('Origin', ORIGIN).send({ locale: 'en' }).expect(200);
    await agent.delete('/api/v1/session').set('Origin', ORIGIN).expect(204);
    await agent.get('/api/v1/me').expect(401);
    const again = await signIn('admin@acme.test').expect(200);
    expect(again.body.locale).toBe('en');
  });

  it('accepts only name and locale on profile updates', async () => {
    const agent = request.agent(server);
    await agent.post('/api/v1/session').set('Origin', ORIGIN).send({ email: 'admin@acme.test', password: PASSWORD }).expect(200);
    const res = await agent.patch('/api/v1/me').set('Origin', ORIGIN).send({ systemRole: 'guest' }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    const named = await agent.patch('/api/v1/me').set('Origin', ORIGIN).send({ name: 'אבי שרון' }).expect(200);
    expect(named.body.name).toBe('אבי שרון');
  });

  it('locks the account for 15 minutes after 5 wrong passwords, even for the right one', async () => {
    for (let i = 0; i < 4; i++) await signIn('locked@acme.test', 'Wrong-pass-1').expect(401);
    const fifth = await signIn('locked@acme.test', 'Wrong-pass-1').expect(423);
    expect(fifth.body).toMatchObject({ code: 'ACCOUNT_LOCKED', details: { minutes: 15, secondsLeft: 900 } });
    const locked = await signIn('locked@acme.test').expect(423);
    expect(locked.body.details.secondsLeft).toBeGreaterThan(890);
    expect(locked.body.details.secondsLeft).toBeLessThanOrEqual(900);
    await signIn('locked@acme.test').expect(423);
    await prisma.user.update({ where: { email: 'locked@acme.test' }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    await signIn('locked@acme.test').expect(200);
  });

  it('refuses disabled and invited users', async () => {
    expect((await signIn('off@acme.test').expect(403)).body.code).toBe('ACCOUNT_DISABLED');
    expect((await signIn('new@acme.test').expect(403)).body.code).toBe('INVITATION_PENDING');
  });

  it('does not expose Better Auth sign-in directly (it would skip the lockout)', async () => {
    await request(server).post('/api/v1/auth/sign-in/email').send({ email: 'admin@acme.test', password: PASSWORD }).expect(404);
  });

  it('has no self sign-up', async () => {
    const res = await request(server)
      .post('/api/v1/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({ email: 'x@acme.test', password: PASSWORD, name: 'X' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await prisma.user.findUnique({ where: { email: 'x@acme.test' } })).toBeNull();
  });
});
