import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Project, ProjectCandidates, ProjectList } from '@taskflow/contracts';
import type { PrismaClient } from '@taskflow/db';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createUser, startDatabase } from './setup-db.js';

const PASSWORD = 'Correct-Horse-42';
const ORIGIN = 'http://localhost:5173';
const API = '/api/v1/projects';
const NOBODY = '00000000-0000-4000-8000-000000000000';

type Agent = ReturnType<typeof request.agent>;
let container: StartedPostgreSqlContainer;
let prisma: PrismaClient;
let app: INestApplication;
let orgId: string;
const ids: Record<string, string> = {};
const as: Record<string, Agent> = {};
let nextKey = 0;

/** AA, AB, AC… */
const newKey = () => String.fromCharCode(65 + Math.floor(nextKey / 26), 65 + (nextKey++ % 26));
const create = async (change: object = {}, who = 'admin') =>
  (await as[who]!.post(API).send({ name: 'Customer portal', key: newKey(), ...change }).expect(201)).body as Project;
const list = async (who: string) => (await as[who]!.get(API).expect(200)).body as ProjectList;
const seenBy = async (who: string, id: string) => (await list(who)).projects.find((p) => p.id === id);
const setRole = (p: Project, user: string, role: string, who = 'admin') => as[who]!.put(`${API}/${p.id}/members/${ids[user]}`).send({ role });
const save = (p: Project, change: object) => {
  const { name, description, visibility, stuckThresholdDays, alertPointPct, updatedAt } = p;
  return as.admin!.patch(`${API}/${p.id}`).send({ name, description, visibility, stuckThresholdDays, alertPointPct, updatedAt, ...change });
};
const roles = (p: Project) => Object.fromEntries(p.members.map((m) => [m.name, m.role]));
const log = (entityId: string) => prisma.historyEvent.findMany({ where: { entityId }, orderBy: { createdAt: 'asc' } });

beforeAll(async () => {
  const db = await startDatabase();
  container = db.container;
  prisma = db.prisma;
  orgId = (await prisma.org.create({ data: { name: 'Acme Technologies' } })).id;
  ({ app } = await createApp(
    loadConfig({
      NODE_ENV: 'test', DATABASE_URL: db.url, BETTER_AUTH_SECRET: 'integration-test-secret-0123456789abcdef',
      BETTER_AUTH_URL: ORIGIN, WEB_ORIGIN: ORIGIN, PWNED_CHECK: 'false',
    }),
    { send: async () => {} },
  ));
  await app.init();
  for (const name of ['admin', 'dana', 'noa', 'yoav', 'outsider']) {
    ids[name] = (await createUser(prisma, orgId, { email: `${name}@acme.test`, password: PASSWORD, name, systemRole: name === 'admin' ? 'admin' : 'user' })).id;
    as[name] = request.agent(app.getHttpServer());
    await as[name].post('/api/v1/session').set('Origin', ORIGIN).send({ email: `${name}@acme.test`, password: PASSWORD }).expect(200);
  }
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  await container?.stop();
});

describe('creating projects (PRJ-1)', () => {
  it('makes the creator the manager, with the default settings, and records it', async () => {
    const p = await create({ name: ' Portal ', key: 'cp', description: 'Self service' });
    expect(p).toMatchObject({
      name: 'Portal', key: 'CP', description: 'Self service', visibility: 'private', archived: false, myRole: 'manager',
      stuckThresholdDays: 5, alertPointPct: 80, tasksTotal: 0, nextMilestone: null, managers: [{ id: ids.admin }],
    });
    expect((await log(p.id)).map((h) => h.type)).toEqual(['project.created']);
  });

  it('is open to system admins and to project managers only', async () => {
    expect((await list('yoav')).allowedActions).toEqual([]);
    expect((await as.yoav!.post(API).send({}).expect(403)).body.messageKey).toBe('projects.errors.CANNOT_CREATE');
    const p = await create();
    await setRole(p, 'yoav', 'manager').expect(200);
    expect((await list('yoav')).allowedActions).toEqual(['project.create']);
    await create({}, 'yoav');
  });

  it('refuses a key that is taken, also when two arrive together', async () => {
    const key = newKey();
    const send = () => as.admin!.post(API).send({ name: 'Same key', key });
    const results = await Promise.all([send(), send()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe('PROJECT_KEY_TAKEN');
    await as.admin!.post(API).send({ name: 'x', key: 'TOOLONG' }).expect(400);
  });
});

describe('visibility (PRJ-3, PRJ-7)', () => {
  it('hides a private project from everyone outside it and answers 403, also to a system admin', async () => {
    const manager = await create();
    await setRole(manager, 'dana', 'manager').expect(200);
    const p = await create({}, 'dana');
    for (const who of ['outsider', 'admin']) {
      expect(await seenBy(who, p.id)).toBeUndefined();
      const res = await as[who]!.get(`${API}/${p.id}`).expect(403);
      expect(res.body).toEqual({ code: 'FORBIDDEN', message: 'Not allowed', messageKey: 'projects.errors.NO_ACCESS' });
    }
    await request(app.getHttpServer()).get(`${API}/${p.id}`).expect(401);
    await as.admin!.get(`${API}/${NOBODY}`).expect(404);
  });

  it('opens an org project to every employee, read-only', async () => {
    const p = await create({ visibility: 'org' });
    expect(await seenBy('outsider', p.id)).toMatchObject({ myRole: null, allowedActions: ['project.view'] });
    expect((await as.outsider!.get(`${API}/${p.id}`).expect(200)).body.allowedActions).toEqual(['project.view']);
  });

  it('shows the project to members and consultants, who cannot manage it', async () => {
    const p = await create();
    await setRole(p, 'noa', 'member').expect(200);
    await setRole(p, 'yoav', 'consultant').expect(200);
    expect(await seenBy('noa', p.id)).toMatchObject({ myRole: 'member', allowedActions: ['project.view', 'project.createTask'] });
    expect(await seenBy('yoav', p.id)).toMatchObject({ myRole: 'consultant', allowedActions: ['project.view'] });
  });

  it('answers 403 to everyone but a manager on every change, before reading the input', async () => {
    const p = await create({ visibility: 'org' });
    await setRole(p, 'noa', 'member').expect(200);
    await setRole(p, 'yoav', 'consultant').expect(200);
    const url = `${API}/${p.id}`;
    const calls = [
      ['patch', url], ['post', `${url}/archive`], ['post', `${url}/restore`], ['get', `${url}/candidates`], ['put', `${url}/members/${ids.noa}`],
      ['delete', `${url}/members/${ids.noa}`], ['post', `${url}/teams`], ['post', `${url}/milestones`], ['delete', `${url}/milestones/${NOBODY}`],
    ] as const;
    for (const who of ['noa', 'yoav', 'outsider']) {
      for (const [method, path] of calls) {
        const res = await as[who]![method](path);
        expect([who, path, res.status, res.body.messageKey]).toEqual([who, path, 403, 'projects.errors.MANAGERS_ONLY']);
      }
    }
  });
});

describe('members (PRJ-2)', () => {
  it('adds a whole team, keeps existing roles and skips disabled users', async () => {
    const gone = await createUser(prisma, orgId, { email: 'gone@acme.test', password: PASSWORD, name: 'gone', status: 'disabled' });
    const team = await prisma.team.create({
      data: { orgId, name: 'Engineering', members: { create: [ids.noa!, ids.yoav!, ids.dana!, gone.id].map((userId) => ({ userId, orgId })) } },
    });
    const p = await create();
    await setRole(p, 'yoav', 'consultant').expect(200);
    const before = (await as.admin!.get(`${API}/${p.id}/candidates`).expect(200)).body as ProjectCandidates;
    expect(before.users.map((u) => u.name)).toEqual(['dana', 'noa', 'outsider']);
    expect(before.teams).toContainEqual({ id: team.id, name: 'Engineering', membersCount: 3 });
    const after = (await as.admin!.post(`${API}/${p.id}/teams`).send({ teamId: team.id }).expect(200)).body as Project;
    expect(roles(after)).toEqual({ admin: 'manager', dana: 'member', noa: 'member', yoav: 'consultant' });
    expect((await log(p.id)).filter((h) => h.type === 'project.member_added')).toHaveLength(3);
    await setRole(p, 'admin', 'manager').expect(200);
    await as.admin!.put(`${API}/${p.id}/members/${gone.id}`).send({ role: 'member' }).expect(404);
  });

  it('always keeps an active manager', async () => {
    const p = await create();
    const me = `${API}/${p.id}/members/${ids.admin}`;
    expect((await as.admin!.delete(me).expect(409)).body.code).toBe('LAST_MANAGER');
    expect((await setRole(p, 'admin', 'member').expect(409)).body.code).toBe('LAST_MANAGER');
    const disabled = await createUser(prisma, orgId, { email: 'off@acme.test', password: PASSWORD, name: 'off' });
    await as.admin!.put(`${API}/${p.id}/members/${disabled.id}`).send({ role: 'manager' }).expect(200);
    await prisma.user.update({ where: { id: disabled.id }, data: { status: 'disabled' } });
    await as.admin!.delete(me).expect(409);
    await setRole(p, 'dana', 'manager').expect(200);
    expect((await as.admin!.delete(me).expect(200)).body.allowedActions).toEqual([]);
    await as.admin!.get(`${API}/${p.id}`).expect(403);
  });

  it('keeps one of two managers who leave at the same time', async () => {
    const p = await create();
    await setRole(p, 'dana', 'manager').expect(200);
    const results = await Promise.all([
      as.admin!.delete(`${API}/${p.id}/members/${ids.admin}`),
      as.dana!.delete(`${API}/${p.id}/members/${ids.dana}`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.projectMember.count({ where: { projectId: p.id, role: 'manager' } })).toBe(1);
  });
});

describe('settings, milestones and the archive (PRJ-4, PRJ-5, PRJ-6)', () => {
  it('saves settings, records only what changed, and refuses an edit based on an old version', async () => {
    const p = await create();
    const saved = (await save(p, { visibility: 'org', stuckThresholdDays: 3 }).expect(200)).body as Project;
    expect(saved).toMatchObject({ visibility: 'org', stuckThresholdDays: 3, alertPointPct: 80 });
    expect((await log(p.id)).at(-1)).toMatchObject({
      type: 'project.settings_changed', actorId: ids.admin,
      before: { visibility: 'private', stuckThresholdDays: 5 }, after: { visibility: 'org', stuckThresholdDays: 3 },
    });
    expect((await save(p, { name: 'Stale edit' }).expect(409)).body.code).toBe('CONFLICT');
    await save(saved, { stuckThresholdDays: 31 }).expect(400);
  });

  it('adds and deletes milestones, sorted by date, and reports the next one', async () => {
    const p = await create();
    const url = `${API}/${p.id}/milestones`;
    for (const [name, dueDate] of [['Go live', '2099-05-01'], ['Beta', '2099-02-01'], ['Kickoff', '2020-01-01']]) {
      await as.admin!.post(url).send({ name, dueDate }).expect(201);
    }
    const now = (await as.admin!.get(`${API}/${p.id}`).expect(200)).body as Project;
    expect(now.milestones.map((m) => m.name)).toEqual(['Kickoff', 'Beta', 'Go live']);
    expect(now.nextMilestone).toMatchObject({ name: 'Beta', dueDate: '2099-02-01', tasksTotal: 0 });
    const after = (await as.admin!.delete(`${url}/${now.milestones[1]!.id}`).expect(200)).body as Project;
    expect(after.nextMilestone?.name).toBe('Go live');
    await as.admin!.delete(`${url}/${now.milestones[1]!.id}`).expect(404);
    await as.admin!.post(url).send({ name: '', dueDate: '2099-02-31' }).expect(400);
    expect((await log(p.id)).at(-1)).toMatchObject({ type: 'project.milestone_deleted', before: { name: 'Beta', dueDate: '2099-02-01' } });
  });

  it('makes an archived project read-only until it is restored', async () => {
    const p = await create({ visibility: 'org' });
    const url = `${API}/${p.id}`;
    const archived = (await as.admin!.post(`${url}/archive`).expect(200)).body as Project;
    expect(archived.allowedActions).toEqual(['project.view', 'project.viewSettings', 'project.restore']);
    await save(archived, { name: 'Changed' }).expect(403);
    await as.admin!.post(`${url}/milestones`).send({ name: 'M', dueDate: '2099-01-01' }).expect(403);
    await as.admin!.post(`${url}/archive`).expect(403);
    expect(await seenBy('outsider', p.id)).toMatchObject({ archived: true, allowedActions: ['project.view'] });
    expect((await as.admin!.post(`${url}/restore`).expect(200)).body.archived).toBe(false);
    expect((await log(p.id)).map((h) => h.type)).toEqual(['project.created', 'project.archived', 'project.restored']);
  });
});
