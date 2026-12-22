import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { AdminUser, OrgSettings, Team } from '@taskflow/contracts';
import type { PrismaClient } from '@taskflow/db';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import type { MailMessage } from '../src/mail/mailer.js';
import { createUser, startDatabase } from './setup-db.js';

const PASSWORD = 'Correct-Horse-42';
const ORIGIN = 'http://localhost:5173';
const API = '/api/v1';

let container: StartedPostgreSqlContainer;
let prisma: PrismaClient;
let app: INestApplication;
let server: Parameters<typeof request>[0];
let orgId: string;
let adminId: string;
let memberId: string;
let admin: ReturnType<typeof request.agent>;
let member: ReturnType<typeof request.agent>;
const outbox: MailMessage[] = [];
let mailDown = false;

const signIn = (email: string, password = PASSWORD) => request(server).post(`${API}/session`).set('Origin', ORIGIN).send({ email, password });
async function agentFor(email: string) {
  const agent = request.agent(server);
  await agent.post(`${API}/session`).set('Origin', ORIGIN).send({ email, password: PASSWORD }).expect(200);
  return agent;
}
const tokenFromMail = () => /invite#([\w-]+)/.exec(outbox.at(-1)!.text)![1]!;
const invite = async (body: object) => (await admin.post(`${API}/users/invitations`).send(body).expect(201)).body as AdminUser;
const lookup = (token: string) => request(server).post(`${API}/invitations/lookup`).send({ token });
const accept = (token: string, change: object = {}) =>
  request(server).post(`${API}/invitations/accept`).set('Origin', ORIGIN).send({ token, name: 'New Person', password: PASSWORD, locale: 'en', ...change });
const history = (entityId: string) => prisma.historyEvent.findMany({ where: { entityId }, orderBy: { createdAt: 'asc' } });

beforeAll(async () => {
  const db = await startDatabase();
  container = db.container;
  prisma = db.prisma;
  orgId = (await prisma.org.create({ data: { name: 'Acme Technologies' } })).id;
  adminId = (await createUser(prisma, orgId, { email: 'admin@acme.test', password: PASSWORD, name: 'Admin User', systemRole: 'admin' })).id;
  memberId = (await createUser(prisma, orgId, { email: 'member@acme.test', password: PASSWORD, name: 'Member User' })).id;
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: db.url,
    BETTER_AUTH_SECRET: 'integration-test-secret-0123456789abcdef',
    BETTER_AUTH_URL: ORIGIN,
    WEB_ORIGIN: ORIGIN,
    PWNED_CHECK: 'false',
  });
  ({ app } = await createApp(config, {
    send: async (message) => {
      if (mailDown) throw new Error('smtp down');
      outbox.push(message);
    },
  }));
  await app.init();
  server = app.getHttpServer();
  admin = await agentFor('admin@acme.test');
  member = await agentFor('member@acme.test');
});

beforeEach(() => {
  mailDown = false;
  outbox.length = 0;
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  await container?.stop();
});

describe('permissions', () => {
  it('answers 403 to non-admins and 401 without a session on every management endpoint', async () => {
    const id = memberId;
    const calls = [
      ['get', '/users'], ['post', '/users/invitations'], ['post', `/users/${id}/invitation`], ['patch', `/users/${id}`],
      ['post', `/users/${id}/disable`], ['post', `/users/${id}/enable`], ['get', '/teams'], ['post', '/teams'], ['patch', `/teams/${id}`],
      ['put', `/teams/${id}/members/${id}`], ['delete', `/teams/${id}/members/${id}`], ['put', `/teams/${id}/lead`],
      ['get', '/org/settings'], ['put', '/org/settings'],
    ] as const;
    for (const [method, path] of calls) {
      const res = await member[method](API + path);
      expect([path, res.status, res.body.code]).toEqual([path, 403, 'FORBIDDEN']);
      expect((await request(server)[method](API + path)).status).toBe(401);
    }
  });

  it('gives a member no management actions', async () => {
    expect((await member.get(`${API}/me`).expect(200)).body.allowedActions).toEqual(['profile.updateName', 'profile.updateLocale']);
  });
});

describe('invitations (ORG-2)', () => {
  it('invite, mail, join, sign in; the joined user is listed as active', async () => {
    const team = (await admin.post(`${API}/teams`).send({ name: 'Product' }).expect(201)).body as Team;
    const user = await invite({ email: 'Dana@Acme.test', name: 'Dana Levi', teamId: team.id });
    expect(user).toMatchObject({ email: 'dana@acme.test', status: 'invited', systemRole: 'user', teams: [{ name: 'Product', isLead: false }] });
    expect(outbox).toHaveLength(1);
    expect(outbox[0]!.to).toBe('dana@acme.test');
    expect((await signIn('dana@acme.test').expect(403)).body.code).toBe('INVITATION_PENDING');

    const token = tokenFromMail();
    expect((await lookup(token).expect(200)).body).toEqual({
      email: 'dana@acme.test', name: 'Dana Levi', orgName: 'Acme Technologies', inviterName: 'Admin User', teamName: 'Product',
    });
    const joined = await accept(token).expect(200);
    expect(joined.body).toMatchObject({ email: 'dana@acme.test', name: 'New Person', locale: 'en', systemRole: 'user' });
    expect(joined.headers['set-cookie']).toBeDefined();
    await signIn('dana@acme.test').expect(200);
    const listed = ((await admin.get(`${API}/users`).expect(200)).body as AdminUser[]).find((u) => u.id === user.id);
    expect(listed?.status).toBe('active');
    expect((await history(user.id)).map((h) => h.type)).toEqual(['user.invited', 'user.joined']);

    expect((await lookup(token).expect(410)).body.code).toBe('INVITATION_USED');
    expect((await accept(token).expect(410)).body.code).toBe('INVITATION_USED');
  });

  it('stores only a hash of the token and a 7-day expiry', async () => {
    const user = await invite({ email: 'hash@acme.test' });
    const row = await prisma.invitation.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.tokenHash).not.toContain(tokenFromMail());
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeCloseTo(7 * 86_400_000, -4);
  });

  it('refuses expired, replaced and made-up links', async () => {
    const user = await invite({ email: 'late@acme.test' });
    const first = tokenFromMail();
    await admin.post(`${API}/users/${user.id}/invitation`).expect(200);
    const second = tokenFromMail();
    expect((await lookup(first).expect(404)).body.code).toBe('INVITATION_INVALID');
    await lookup(second).expect(200);
    await prisma.invitation.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await accept(second).expect(410)).body.code).toBe('INVITATION_EXPIRED');
    await lookup('x'.repeat(43)).expect(404);
  });

  it('enforces the password rules on joining', async () => {
    await invite({ email: 'weak@acme.test' });
    expect((await accept(tokenFromMail(), { password: 'short1' }).expect(400)).body.code).toBe('WEAK_PASSWORD');
  });

  it('activates once when the form is submitted twice at the same time', async () => {
    const user = await invite({ email: 'twice@acme.test' });
    const token = tokenFromMail();
    const results = await Promise.all([accept(token), accept(token)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 410]);
    expect(await prisma.account.count({ where: { userId: user.id } })).toBe(1);
  });

  it('refuses an email that already exists', async () => {
    expect((await admin.post(`${API}/users/invitations`).send({ email: 'MEMBER@acme.test' }).expect(409)).body.code).toBe('EMAIL_TAKEN');
  });

  it('keeps the invitation when the mail fails, so it can be resent', async () => {
    mailDown = true;
    expect((await admin.post(`${API}/users/invitations`).send({ email: 'nomail@acme.test' }).expect(502)).body.code).toBe('MAIL_FAILED');
    mailDown = false;
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'nomail@acme.test' } });
    await admin.post(`${API}/users/${user.id}/invitation`).expect(200);
    await lookup(tokenFromMail()).expect(200);
  });
});

describe('managing users (ORG-4)', () => {
  it('disabling ends open sessions at once and blocks sign-in; enabling restores access', async () => {
    const { id } = await createUser(prisma, orgId, { email: 'leaver@acme.test', password: PASSWORD, name: 'Leaver' });
    const agent = await agentFor('leaver@acme.test');
    expect((await admin.post(`${API}/users/${id}/disable`).expect(200)).body.status).toBe('disabled');
    await agent.get(`${API}/me`).expect(401);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    expect((await signIn('leaver@acme.test').expect(403)).body.code).toBe('ACCOUNT_DISABLED');
    expect((await admin.post(`${API}/users/${id}/enable`).expect(200)).body.status).toBe('active');
    await signIn('leaver@acme.test').expect(200);
    expect((await history(id)).map((h) => h.type)).toEqual(['user.disabled', 'user.enabled']);
  });

  it('a disabled invitee cannot join, and goes back to invited when enabled', async () => {
    const user = await invite({ email: 'paused@acme.test' });
    const token = tokenFromMail();
    await admin.post(`${API}/users/${user.id}/disable`).expect(200);
    await accept(token).expect(404);
    expect((await admin.post(`${API}/users/${user.id}/enable`).expect(200)).body.status).toBe('invited');
    await accept(token).expect(200);
  });

  it('changes a role, records it, and the new permissions apply at once', async () => {
    const { id } = await createUser(prisma, orgId, { email: 'promo@acme.test', password: PASSWORD, name: 'Promo' });
    const agent = await agentFor('promo@acme.test');
    await agent.get(`${API}/users`).expect(403);
    await admin.patch(`${API}/users/${id}`).send({ systemRole: 'admin' }).expect(200);
    await agent.get(`${API}/users`).expect(200);
    expect((await history(id))[0]).toMatchObject({ type: 'user.role_changed', actorId: adminId, before: { systemRole: 'user' }, after: { systemRole: 'admin' } });
    await admin.patch(`${API}/users/${id}`).send({ systemRole: 'guest' }).expect(400);
  });

  it('does not let admins disable themselves or change their own role', async () => {
    await admin.post(`${API}/users/${adminId}/disable`).expect(403);
    await admin.patch(`${API}/users/${adminId}`).send({ systemRole: 'user' }).expect(403);
  });

  it('answers 404 for users that do not exist', async () => {
    await admin.post(`${API}/users/not-an-id/disable`).expect(404);
    await admin.post(`${API}/users/00000000-0000-4000-8000-000000000000/disable`).expect(404);
  });
});

describe('teams (ORG-3, ORG-7)', () => {
  const leads = (team: Team) => team.members.filter((m) => m.isLead).map((m) => m.id);

  it('creates, renames, and keeps at most one lead, who must be a member', async () => {
    const team = (await admin.post(`${API}/teams`).send({ name: 'Dev' }).expect(201)).body as Team;
    const url = `${API}/teams/${team.id}`;
    expect((await admin.patch(url).send({ name: 'Engineering' }).expect(200)).body.name).toBe('Engineering');
    expect((await admin.put(`${url}/lead`).send({ userId: memberId }).expect(409)).body.code).toBe('NOT_TEAM_MEMBER');

    await admin.put(`${url}/members/${memberId}`).expect(200);
    await admin.put(`${url}/members/${adminId}`).expect(200);
    expect(leads((await admin.put(`${url}/lead`).send({ userId: memberId }).expect(200)).body)).toEqual([memberId]);
    expect(leads((await admin.put(`${url}/lead`).send({ userId: adminId }).expect(200)).body)).toEqual([adminId]);
    expect(leads((await admin.put(`${url}/lead`).send({ userId: null }).expect(200)).body)).toEqual([]);

    await admin.put(`${url}/lead`).send({ userId: memberId }).expect(200);
    const after = (await admin.delete(`${url}/members/${memberId}`).expect(200)).body as Team;
    expect(after.members.map((m) => m.id)).toEqual([adminId]);
    expect((await history(team.id)).filter((h) => h.type === 'team.lead_changed')).toHaveLength(4);
  });

  it('lets a user belong to several teams', async () => {
    for (const name of ['A', 'B']) {
      const team = (await admin.post(`${API}/teams`).send({ name }).expect(201)).body as Team;
      await admin.put(`${API}/teams/${team.id}/members/${memberId}`).expect(200);
    }
    const user = ((await admin.get(`${API}/users`)).body as AdminUser[]).find((u) => u.id === memberId)!;
    expect(user.teams.map((t) => t.name)).toEqual(expect.arrayContaining(['A', 'B']));
  });

  it('enforces one lead per team in the database too', async () => {
    const team = await prisma.team.create({ data: { orgId, name: 'Raw' } });
    await prisma.teamMember.create({ data: { teamId: team.id, userId: adminId, orgId, role: 'lead' } });
    await expect(prisma.teamMember.create({ data: { teamId: team.id, userId: memberId, orgId, role: 'lead' } })).rejects.toThrow();
  });

  it('ends with one lead when two are set at the same time', async () => {
    const team = (await admin.post(`${API}/teams`).send({ name: 'Race' }).expect(201)).body as Team;
    const url = `${API}/teams/${team.id}`;
    await admin.put(`${url}/members/${memberId}`).expect(200);
    await admin.put(`${url}/members/${adminId}`).expect(200);
    const results = await Promise.all([memberId, adminId].map((userId) => admin.put(`${url}/lead`).send({ userId })));
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(await prisma.teamMember.count({ where: { teamId: team.id, role: 'lead' } })).toBe(1);
  });
});

describe('organization settings (screen 14)', () => {
  const get = async () => (await admin.get(`${API}/org/settings`).expect(200)).body as OrgSettings;
  const put = (body: OrgSettings) => admin.put(`${API}/org/settings`).send(body);

  it('starts with Sunday to Thursday, 08:00–18:00, Israel time', async () => {
    expect(await get()).toMatchObject({ workDays: [0, 1, 2, 3, 4], workHours: { start: '08:00', end: '18:00' }, timezone: 'Asia/Jerusalem' });
  });

  it('saves settings and holidays, and records only what changed', async () => {
    const before = await get();
    const holiday = { date: '2027-05-02', nameHe: 'יום גיבוש', nameEn: 'יום גיבוש' };
    const saved = (await put({ ...before, workDays: [1, 0], holidays: [holiday] }).expect(200)).body as OrgSettings;
    expect(saved).toMatchObject({ workDays: [0, 1], holidays: [holiday] });
    expect(await get()).toEqual(saved);
    const removed = (await put({ ...saved, holidays: [] }).expect(200)).body as OrgSettings;
    expect(removed.holidays).toEqual([]);
    const log = await history(orgId);
    expect(log).toHaveLength(2);
    expect(log[0]).toMatchObject({
      type: 'org.settings_changed', before: { workDays: [0, 1, 2, 3, 4], holidaysRemoved: [] }, after: { workDays: [0, 1], holidaysAdded: [holiday] },
    });
    expect(Object.keys(log[1]!.after as object)).toEqual(['holidaysAdded']);
  });

  it('refuses an edit based on an old version and invalid values', async () => {
    const stale = await get();
    await put({ ...stale, name: 'Acme Ltd' }).expect(200);
    expect((await put({ ...stale, name: 'Other' }).expect(409)).body.code).toBe('CONFLICT');
    const now = await get();
    await put({ ...now, workDays: [] }).expect(400);
    await put({ ...now, workHours: { start: '18:00', end: '08:00' } }).expect(400);
  });
});
