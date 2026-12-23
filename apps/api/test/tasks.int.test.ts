import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Board, Project, Task, TaskHistory, TaskOptions } from '@taskflow/contracts';
import type { PrismaClient } from '@taskflow/db';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createUser, startDatabase } from './setup-db.js';

const PASSWORD = 'Correct-Horse-42';
const ORIGIN = 'http://localhost:5173';
const API = '/api/v1';
const NOBODY = '00000000-0000-4000-8000-000000000000';
const DUE = '2099-06-10';
const EDITS = ['task.editDetails', 'task.changeDueDate', 'task.changeAlertPoint', 'task.changePeople'];

type Agent = ReturnType<typeof request.agent>;
let container: StartedPostgreSqlContainer;
let prisma: PrismaClient;
let app: INestApplication;
let orgId: string;
const ids: Record<string, string> = {};
const as: Record<string, Agent> = {};
let nextKey = 0;

const newKey = () => String.fromCharCode(65 + Math.floor(nextKey / 26), 65 + (nextKey++ % 26));
/** Managed by admin; dana and noa are members, yoav is a consultant; lead and outsider are not in it. */
const newProject = async (change: object = {}) => {
  const p = (await as.admin!.post(`${API}/projects`).send({ name: 'Customer portal', key: newKey(), ...change }).expect(201)).body as Project;
  for (const [who, role] of [['dana', 'member'], ['noa', 'member'], ['yoav', 'consultant']]) {
    await as.admin!.put(`${API}/projects/${p.id}/members/${ids[who!]}`).send({ role }).expect(200);
  }
  return p;
};
const post = (p: Project, change: object = {}, who = 'dana') =>
  as[who]!.post(`${API}/projects/${p.id}/tasks`).send({ title: 'Login page', dueDate: DUE, ...change });
const create = async (p: Project, change: object = {}, who = 'dana') => (await post(p, change, who).expect(201)).body as Task;
const get = async (who: string, id: string) => (await as[who]!.get(`${API}/tasks/${id}`).expect(200)).body as Task;
const patch = (who: string, t: Task, change: object) => as[who]!.patch(`${API}/tasks/${t.id}`).send({ updatedAt: t.updatedAt, ...change });
const board = async (who: string, p: Project) => ((await as[who]!.get(`${API}/projects/${p.id}/board`).expect(200)).body as Board).tasks;
const history = async (who: string, id: string) => ((await as[who]!.get(`${API}/tasks/${id}/history`).expect(200)).body as TaskHistory).events;
const names = (people: { name: string }[]) => people.map((p) => p.name).sort();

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
  for (const name of ['admin', 'dana', 'noa', 'yoav', 'lead', 'outsider']) {
    ids[name] = (await createUser(prisma, orgId, { email: `${name}@acme.test`, password: PASSWORD, name, systemRole: name === 'admin' ? 'admin' : 'user' })).id;
    as[name] = request.agent(app.getHttpServer());
    await as[name].post('/api/v1/session').set('Origin', ORIGIN).send({ email: `${name}@acme.test`, password: PASSWORD }).expect(200);
  }
  // lead heads the team noa works in.
  await prisma.team.create({
    data: { orgId, name: 'Engineering', members: { create: [{ userId: ids.lead!, orgId, role: 'lead' }, { userId: ids.noa!, orgId }] } },
  });
});

afterAll(async () => {
  await app?.close();
  await prisma?.$disconnect();
  await container?.stop();
});

describe('creating tasks (TSK-1 to TSK-3)', () => {
  it('needs a title and a due date only; the creator is the owner and it starts today', async () => {
    const p = await newProject();
    const t = await create(p, { title: ' Login page ' });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());
    expect(t).toMatchObject({
      key: `${p.key}-1`, title: 'Login page', status: 'todo', startDate: today, dueDate: DUE, owner: { name: 'dana' }, assignees: [], watchers: [],
      alert: null, milestone: null, deferCount: 0, overdue: false, myRoles: ['owner'], allowedActions: ['task.view', ...EDITS],
      project: { id: p.id, alertPointPct: 80, canOpen: true },
    });
    expect((await create(p)).key).toBe(`${p.key}-2`);
    for (const change of [{ title: ' ' }, { dueDate: undefined }, { ownerId: null }, { status: 'done' }, { alert: { type: 'pct', value: 101 } }]) {
      await post(p, change).expect(400);
    }
    expect((await post(p, { startDate: '2099-06-11' }).expect(400)).body.messageKey).toBe('tasks.errors.DATES_ORDER');
  });

  it('saves every optional field, in the column it was opened from', async () => {
    const p = await newProject();
    const { milestones } = (await as.admin!.post(`${API}/projects/${p.id}/milestones`).send({ name: 'Beta', dueDate: DUE }).expect(201)).body as Project;
    const t = await create(p, {
      status: 'prog', ownerId: ids.noa, assigneeIds: [ids.noa, ids.dana], watcherIds: [ids.outsider], startDate: '2099-06-01',
      description: 'Text', alert: { type: 'hours', value: 16 }, milestoneId: milestones[0]!.id,
    });
    expect(t).toMatchObject({
      status: 'prog', owner: { name: 'noa' }, description: 'Text', alert: { type: 'hours', value: 16 }, milestone: { name: 'Beta' }, myRoles: ['assignee'],
    });
    expect([names(t.assignees), names(t.watchers)]).toEqual([['dana', 'noa'], ['outsider']]);
  });

  it('gives tasks created together different numbers, and leaves the project settings version alone', async () => {
    const p = (await as.admin!.get(`${API}/projects/${(await newProject()).id}`).expect(200)).body as Project;
    const keys = (await Promise.all([create(p), create(p, {}, 'noa'), create(p, {}, 'admin')])).map((t) => t.key).sort();
    expect(keys).toEqual([1, 2, 3].map((n) => `${p.key}-${n}`));
    expect(((await as.admin!.get(`${API}/projects/${p.id}`)).body as Project).updatedAt).toBe(p.updatedAt);
  });

  it('is closed to consultants, to people outside the project and in an archived project', async () => {
    const p = await newProject({ visibility: 'org' });
    for (const who of ['yoav', 'outsider']) {
      expect((await post(p, {}, who).expect(403)).body.messageKey).toBe('tasks.errors.CANNOT_CREATE');
      await as[who]!.get(`${API}/projects/${p.id}/task-options`).expect(403);
    }
    const t = await create(p);
    await as.admin!.post(`${API}/projects/${p.id}/archive`).expect(200);
    await post(p).expect(403);
    await patch('dana', t, { title: 'Changed' }).expect(403);
    expect((await get('dana', t.id)).allowedActions).toEqual(['task.view']);
  });
});

describe('one owner and separate lists (RACI-1 to RACI-5)', () => {
  it('keeps exactly one owner in the database as well', async () => {
    const p = await newProject();
    const t = await create(p);
    await expect(prisma.taskAssignment.create({ data: { taskId: t.id, userId: ids.noa!, orgId, role: 'owner' } })).rejects.toThrow();
    await expect(prisma.taskAssignment.deleteMany({ where: { taskId: t.id } })).rejects.toThrow();
    const data = { orgId, projectId: p.id, number: 900, title: 'No owner', startDate: new Date(DUE), dueDate: new Date(DUE) };
    await expect(prisma.task.create({ data })).rejects.toThrow();
    expect((await get('dana', t.id)).owner.name).toBe('dana');
    await prisma.project.delete({ where: { id: p.id } });
  });

  it('takes the owner and assignees from the project, and watchers from the whole organization', async () => {
    const p = await newProject();
    const { people } = (await as.dana!.get(`${API}/projects/${p.id}/task-options`).expect(200)).body as TaskOptions;
    expect(Object.fromEntries(people.map((x) => [x.name, [x.inProject, x.assignable]]))).toEqual({
      admin: [true, true], dana: [true, true], noa: [true, true], yoav: [true, false], lead: [false, false], outsider: [false, false],
    });
    for (const change of [{ ownerId: ids.outsider }, { assigneeIds: [ids.outsider] }, { assigneeIds: [ids.yoav] }]) {
      expect((await post(p, change).expect(400)).body.messageKey).toBe('tasks.errors.NOT_IN_PROJECT');
    }
    await post(p, { watcherIds: [NOBODY] }).expect(400);
  });

  it('refuses someone as both assignee and watcher, and lets them move between the lists', async () => {
    const p = await newProject();
    const both = { assigneeIds: [ids.noa], watcherIds: [ids.noa] };
    expect((await post(p, both).expect(400)).body.messageKey).toBe('tasks.errors.ASSIGNEE_AND_WATCHER');
    const t = await create(p, { assigneeIds: [ids.noa] });
    await patch('dana', t, { watcherIds: [ids.noa] }).expect(400);
    const moved = (await patch('dana', t, { assigneeIds: [], watcherIds: [ids.noa] }).expect(200)).body as Task;
    expect([moved.assignees, names(moved.watchers)]).toEqual([[], ['noa']]);
  });

  it('hands the task over: the new owner edits, the old one only views', async () => {
    const t = await create(await newProject());
    const after = (await patch('dana', t, { ownerId: ids.noa }).expect(200)).body as Task;
    expect(after).toMatchObject({ owner: { name: 'noa' }, allowedActions: ['task.view'] });
    await patch('dana', after, { title: 'Mine' }).expect(403);
    await patch('noa', after, { title: 'Hers' }).expect(200);
  });
});

describe('who may see and edit (PRM)', () => {
  it('answers 403 to assignees, watchers and unassigned members on every field, before reading the input', async () => {
    const p = await newProject();
    const t = await create(p, { ownerId: ids.admin, assigneeIds: [ids.dana], watcherIds: [ids.outsider] }, 'admin');
    for (const who of ['dana', 'noa', 'outsider']) {
      expect((await get(who, t.id)).allowedActions).toEqual(['task.view']);
      for (const field of ['title', 'description', 'startDate', 'dueDate', 'milestoneId', 'alert', 'ownerId', 'assigneeIds', 'watcherIds']) {
        const res = await as[who]!.patch(`${API}/tasks/${t.id}`).send({ [field]: '?' });
        expect([who, field, res.status, res.body.messageKey]).toEqual([who, field, 403, 'tasks.errors.CANNOT_EDIT']);
      }
      await as[who]!.get(`${API}/tasks/${t.id}/options`).expect(403);
    }
  });

  it('shows a watcher outside a private project only their task (RACI-3)', async () => {
    const p = await newProject();
    const mine = await create(p, { watcherIds: [ids.outsider] });
    const other = await create(p);
    expect(await get('outsider', mine.id)).toMatchObject({ myRoles: ['watcher'], project: { canOpen: false } });
    await as.outsider!.get(`${API}/tasks/${mine.id}/history`).expect(200);
    for (const path of [`tasks/${other.id}`, `tasks/${other.id}/history`, `projects/${p.id}`, `projects/${p.id}/board`]) {
      await as.outsider!.get(`${API}/${path}`).expect(403);
    }
    await request(app.getHttpServer()).get(`${API}/tasks/${mine.id}`).expect(401);
    await as.dana!.get(`${API}/tasks/${NOBODY}`).expect(404);
  });

  it('gives a team lead the owner rights on their people’s tasks, also outside the project (PRM-5)', async () => {
    const p = await newProject();
    const theirs = await create(p, { assigneeIds: [ids.noa] });
    const other = await create(p, { watcherIds: [ids.noa] });
    expect((await get('lead', theirs.id)).allowedActions).toEqual(['task.view', ...EDITS]);
    await as.lead!.get(`${API}/tasks/${theirs.id}/options`).expect(200);
    await patch('lead', theirs, { dueDate: '2099-07-01', reason: 'Waiting for a supplier' }).expect(200);
    expect((await history('dana', theirs.id))[0]).toMatchObject({ field: 'dueDate', actor: { name: 'lead' }, actingRole: 'teamLead' });
    await as.lead!.get(`${API}/tasks/${other.id}`).expect(403);
    await patch('lead', other, { title: 'No' }).expect(403);
  });

  it('shows members the whole board and a consultant only tasks they are in (PRM-6, PRJ-7)', async () => {
    const p = await newProject();
    await create(p);
    const tagged = await create(p, { watcherIds: [ids.yoav] });
    expect(await board('noa', p)).toHaveLength(2);
    expect((await board('yoav', p)).map((t) => t.id)).toEqual([tagged.id]);
  });
});

describe('changes and their history (TSK-7)', () => {
  it('records each changed field with who, when, before, after and the acting role', async () => {
    const p = await newProject();
    const { milestones } = (await as.admin!.post(`${API}/projects/${p.id}/milestones`).send({ name: 'Beta', dueDate: DUE }).expect(201)).body as Project;
    let t = await create(p, { startDate: '2099-06-01' });
    const steps: [string, object][] = [
      ['title', { title: 'Sign-in page' }], ['description', { description: 'New text' }], ['startDate', { startDate: '2099-06-02' }],
      ['alert', { alert: { type: 'hours', value: 8 } }], ['milestone', { milestoneId: milestones[0]!.id }],
      ['assignees', { assigneeIds: [ids.noa] }], ['watchers', { watcherIds: [ids.outsider] }],
    ];
    for (const [, change] of steps) t = (await patch('admin', t, change).expect(200)).body as Task;
    t = (await patch('dana', t, { ownerId: ids.noa }).expect(200)).body as Task;
    const events = (await history('noa', t.id)).reverse();
    expect(events.map((e) => [e.field, e.actor.name, e.actingRole])).toEqual([
      ['created', 'dana', 'member'], ...steps.map(([field]) => [field, 'admin', 'manager']), ['owner', 'dana', 'owner'],
    ]);
    expect(events[1]).toMatchObject({ before: 'Login page', after: 'Sign-in page' });
    expect(events[4]).toMatchObject({ before: null, after: { type: 'hours', value: 8 } });
    expect(events[5]).toMatchObject({ before: null, after: { name: 'Beta' } });
    expect(events[6]).toMatchObject({ before: [], after: [{ name: 'noa' }] });
    expect(events[8]).toMatchObject({ before: { name: 'dana' }, after: { name: 'noa' } });
    expect(Number.isNaN(Date.parse(events[0]!.createdAt))).toBe(false);
    const row = await prisma.historyEvent.findFirstOrThrow({ where: { entityId: t.id } });
    await expect(prisma.historyEvent.update({ where: { id: row.id }, data: { reason: 'edited' } })).rejects.toThrow();
  });

  it('needs a reason for a new due date and counts it as a deferral', async () => {
    const t = await create(await newProject());
    expect((await patch('dana', t, { dueDate: '2099-07-01' }).expect(400)).body.messageKey).toBe('tasks.errors.REASON_REQUIRED');
    await patch('dana', t, { dueDate: '2099-07-01', reason: 'x'.repeat(501) }).expect(400);
    const after = (await patch('dana', t, { dueDate: '2099-07-01', reason: 'Scope grew' }).expect(200)).body as Task;
    expect(after).toMatchObject({ dueDate: '2099-07-01', deferCount: 1 });
    expect((await history('dana', t.id))[0]).toMatchObject({ field: 'dueDate', before: DUE, after: '2099-07-01', reason: 'Scope grew' });
  });

  it('records nothing when nothing changed, and refuses an edit based on an old version', async () => {
    const t = await create(await newProject());
    expect((await patch('dana', t, { title: 'Login page' }).expect(200)).body.updatedAt).toBe(t.updatedAt);
    expect(await history('dana', t.id)).toHaveLength(1);
    await patch('dana', t, { title: 'First' }).expect(200);
    expect((await patch('dana', t, { title: 'Second' }).expect(409)).body.messageKey).toBe('tasks.errors.CONFLICT');
  });

  it('pages a long history without gaps', async () => {
    const t = await create(await newProject());
    await prisma.historyEvent.createMany({
      data: Array.from({ length: 59 }, (_, i) => ({
        orgId, actorId: ids.dana!, entityType: 'task', entityId: t.id, type: 'task.updated', actingRole: 'owner',
        before: { title: `${i}` }, after: { title: `${i + 1}` },
      })),
    });
    const url = `${API}/tasks/${t.id}/history`;
    const first = (await as.dana!.get(url).expect(200)).body as TaskHistory;
    const second = (await as.dana!.get(`${url}?cursor=${first.nextCursor}`).expect(200)).body as TaskHistory;
    expect([first.events.length, second.events.length, second.nextCursor]).toEqual([50, 10, null]);
    expect(new Set([...first.events, ...second.events].map((e) => e.id)).size).toBe(60);
    await as.dana!.get(`${url}?cursor=${NOBODY}`).expect(404);
  });
});

describe('leaving a project (CHG-4)', () => {
  it('waits until open tasks are reassigned; watching and completed tasks do not hold anyone', async () => {
    const p = await newProject();
    const leave = (who: string) => as.admin!.delete(`${API}/projects/${p.id}/members/${ids[who]}`);
    const owned = await create(p, { assigneeIds: [ids.noa] });
    await create(p, { ownerId: ids.admin, watcherIds: [ids.dana] }, 'admin');
    const done = await create(p);
    await prisma.task.update({ where: { id: done.id }, data: { status: 'done', completedAt: new Date() } });
    for (const who of ['dana', 'noa']) {
      const { body } = await leave(who).expect(409);
      expect(body).toMatchObject({ code: 'MEMBER_HAS_TASKS', details: { tasks: [{ id: owned.id, key: owned.key, title: owned.title }] } });
    }
    await patch('admin', owned, { ownerId: ids.admin, assigneeIds: [] }).expect(200);
    await leave('dana').expect(200);
    await leave('noa').expect(200);
    // the completed task still shows who owned it
    const { body } = await as.admin!.get(`${API}/tasks/${done.id}`).expect(200);
    expect(body.owner.id).toBe(ids.dana);
  });
});

describe('progress of milestones and projects (PRJ-4)', () => {
  it('counts tasks, and releases them when the milestone is deleted', async () => {
    const p = await newProject();
    const url = `${API}/projects/${p.id}`;
    const { milestones } = (await as.admin!.post(`${url}/milestones`).send({ name: 'Beta', dueDate: DUE }).expect(201)).body as Project;
    const milestoneId = milestones[0]!.id;
    const [done, open] = [await create(p, { milestoneId }), await create(p, { milestoneId })];
    await create(p);
    await prisma.task.update({ where: { id: done.id }, data: { status: 'done', completedAt: new Date() } });
    const now = (await as.admin!.get(url).expect(200)).body as Project;
    expect(now).toMatchObject({ tasksDone: 1, tasksTotal: 3, milestones: [{ tasksDone: 1, tasksTotal: 2 }] });
    await as.admin!.delete(`${url}/milestones/${milestoneId}`).expect(200);
    expect((await get('dana', open.id)).milestone).toBeNull();
    expect((await history('dana', open.id))[0]).toMatchObject({ field: 'milestone', before: { name: 'Beta' }, after: null, actingRole: 'manager' });
    await post(p, { milestoneId }).expect(400);
  });
});
