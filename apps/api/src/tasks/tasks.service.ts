import { Inject, Injectable } from '@nestjs/common';
import {
  boardSchema,
  ERROR_CODES,
  taskHistorySchema,
  taskOptionsSchema,
  taskSchema,
  type AlertPoint,
  type Board,
  type createTaskSchema,
  type Task,
  type TaskHistory,
  type TaskOptions,
  type updateTaskSchema,
} from '@taskflow/contracts';
import { editingRole, isOverdue, peopleOverlap, todayIn, type ActingRole, type ProjectAction, type TaskAction, type TaskRole } from '@taskflow/domain';
import type { Prisma, User } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { isoDate } from '../common/dates.js';
import { notFound } from '../common/id-param.js';
import { validate } from '../common/validate.js';
import { recordHistory } from '../history/history.js';
import { PolicyService } from '../policy/policy.service.js';
import { PRISMA, type PrismaClient } from '../prisma.js';
import { addable } from '../projects/projects.service.js';

type Db = Prisma.TransactionClient;

const HISTORY_PAGE = 50;

/** The project, with only the signed-in user's membership. */
const projectInclude = (actor: User) =>
  ({ org: { select: { timezone: true, workEnd: true } }, members: { where: { userId: actor.id } } }) satisfies Prisma.ProjectInclude;
const taskInclude = {
  assignments: { include: { user: { select: { id: true, name: true } } }, orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }] },
  milestone: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;

type ProjectRow = Prisma.ProjectGetPayload<{ include: ReturnType<typeof projectInclude> }>;
type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;
type FullRow = TaskRow & { project: ProjectRow };

const projectAccess = (project: ProjectRow) => ({
  visibility: project.visibility,
  archived: project.archivedAt !== null,
  role: project.members[0]?.role ?? null,
});

const peopleIn = (row: TaskRow, role: TaskRole) => row.assignments.filter((a) => a.role === role).map((a) => a.user);
const alertOf = (row: TaskRow): AlertPoint | null =>
  row.alertType && row.alertValue !== null ? { type: row.alertType, value: row.alertValue } : null;

/** The task's fields as the change log keeps them: people as ids, a milestone with its name at the time. */
const snapshot = (row: TaskRow) => ({
  title: row.title,
  description: row.description,
  startDate: isoDate(row.startDate),
  dueDate: isoDate(row.dueDate),
  milestone: row.milestone,
  alert: alertOf(row),
  owner: peopleIn(row, 'owner')[0]!.id,
  assignees: peopleIn(row, 'assignee').map((p) => p.id),
  watchers: peopleIn(row, 'watcher').map((p) => p.id),
});
type Snapshot = ReturnType<typeof snapshot>;
type Field = keyof Snapshot;

const sameValue = (a: unknown, b: unknown) => {
  const plain = (value: unknown) => JSON.stringify(Array.isArray(value) ? [...value].sort() : value);
  return plain(a) === plain(b);
};

const invalid = (message: string, messageKey: string) => new ApiException(400, ERROR_CODES.validation, message, messageKey);

@Injectable()
export class TasksService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  /** BRD-1, BRD-2. A consultant gets only the tasks they are named in (PRJ-7). */
  async board(actor: User, projectId: string): Promise<Board> {
    const project = await this.loadProject(this.prisma, actor, projectId, 'project.view');
    const [rows, led] = await Promise.all([
      this.prisma.task.findMany({ where: { projectId, deletedAt: null }, include: taskInclude, orderBy: { number: 'asc' } }),
      this.ledPeople(this.prisma, actor),
    ]);
    const visible = rows.filter((row) => this.policy.can(actor, 'task.view', this.access(actor, { ...row, project }, led)));
    return boardSchema.parse({ tasks: visible.map((row) => this.card(row, project)) });
  }

  async get(actor: User, id: string): Promise<Task> {
    const { row, led } = await this.load(this.prisma, actor, id, 'task.view');
    return this.toDto(actor, row, led);
  }

  /** TSK-1, TSK-2. */
  create(actor: User, projectId: string, schema: typeof createTaskSchema, body: unknown): Promise<Task> {
    return this.prisma.$transaction(async (tx) => {
      // Locked until the end, so two tasks never take the same number and the milestone stays in place.
      await tx.$queryRaw`SELECT 1 FROM "projects" WHERE "id" = ${projectId}::uuid FOR UPDATE`;
      const project = await this.loadProject(tx, actor, projectId, 'project.createTask');
      const input = validate(schema, body);
      const ownerId = input.ownerId ?? actor.id;
      const startDate = input.startDate ?? todayIn(project.org.timezone, new Date());
      assertDates(startDate, input.dueDate);
      assertNoOverlap(input.assigneeIds, input.watcherIds);
      await this.assertPeople(tx, actor, projectId, [ownerId, ...input.assigneeIds], input.watcherIds);
      if (input.milestoneId) await this.assertMilestone(tx, projectId, input.milestoneId);
      // Raw, because a new task must not count as a change to the project's settings (`updatedAt`).
      const [taken] = await tx.$queryRaw<{ number: number }[]>`
        UPDATE "projects" SET "next_task_number" = "next_task_number" + 1
        WHERE "id" = ${projectId}::uuid RETURNING "next_task_number" - 1 AS "number"`;
      const { id } = await tx.task.create({
        data: {
          orgId: actor.orgId,
          projectId,
          number: taken!.number,
          title: input.title,
          description: input.description,
          status: input.status,
          startDate: new Date(startDate),
          dueDate: new Date(input.dueDate),
          milestoneId: input.milestoneId,
          alertType: input.alert?.type ?? null,
          alertValue: input.alert?.value ?? null,
          assignments: {
            create: [
              assignment(actor, ownerId, 'owner'),
              ...input.assigneeIds.map((userId) => assignment(actor, userId, 'assignee')),
              ...input.watcherIds.map((userId) => assignment(actor, userId, 'watcher')),
            ],
          },
        },
      });
      const row = await this.find(tx, actor, id);
      const actingRole: ActingRole = project.members[0]?.role === 'manager' ? 'manager' : 'member';
      await recordHistory(tx, {
        orgId: actor.orgId, actorId: actor.id, entityType: 'task', entityId: id, type: 'task.created', actingRole,
        after: { ...snapshot(row), status: row.status },
      });
      return this.toDto(actor, row, await this.ledPeople(tx, actor));
    });
  }

  /** Changes only the fields that were sent. Each changed field gets its own record in the change log (TSK-7). */
  update(actor: User, id: string, schema: typeof updateTaskSchema, body: unknown): Promise<Task> {
    return this.prisma.$transaction(async (tx) => {
      // The project first, as every other change does; shared, so tasks of one project do not wait for each other.
      await tx.$queryRaw`SELECT 1 FROM "projects" WHERE "id" = (SELECT "project_id" FROM "tasks" WHERE "id" = ${id}::uuid) FOR SHARE`;
      await tx.$queryRaw`SELECT 1 FROM "tasks" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const { row, led, access } = await this.load(tx, actor, id, 'task.view');
      for (const action of actionsFor(body)) this.policy.assert(actor, action, access);

      const { updatedAt, reason, ...input } = validate(schema, body);
      if (row.updatedAt.toISOString() !== updatedAt) {
        throw new ApiException(409, ERROR_CODES.conflict, 'Task was changed by someone else', 'tasks.errors.CONFLICT');
      }
      const before = snapshot(row);
      const wanted: Partial<Snapshot> = {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.startDate !== undefined && { startDate: input.startDate }),
        ...(input.dueDate !== undefined && { dueDate: input.dueDate }),
        ...(input.alert !== undefined && { alert: input.alert && { type: input.alert.type, value: input.alert.value } as AlertPoint }),
        ...(input.milestoneId !== undefined && {
          milestone: input.milestoneId === null ? null
            : input.milestoneId === before.milestone?.id ? before.milestone
            : await this.assertMilestone(tx, row.projectId, input.milestoneId),
        }),
        ...(input.ownerId !== undefined && { owner: input.ownerId }),
        ...(input.assigneeIds !== undefined && { assignees: input.assigneeIds }),
        ...(input.watcherIds !== undefined && { watchers: input.watcherIds }),
      };
      const changed = (Object.keys(wanted) as Field[]).filter((field) => !sameValue(before[field], wanted[field]));
      if (!changed.length) return this.toDto(actor, row, led);

      const after = { ...before, ...wanted };
      assertDates(after.startDate, after.dueDate);
      if (changed.includes('dueDate') && !reason) throw invalid('A new due date needs a reason', 'tasks.errors.REASON_REQUIRED');
      assertNoOverlap(after.assignees, after.watchers);
      // Someone already in the task stays, even if they left the project since.
      const added = (field: 'assignees' | 'watchers') => after[field].filter((userId) => !before[field].includes(userId));
      await this.assertPeople(
        tx, actor, row.projectId,
        [...(changed.includes('owner') ? [after.owner] : []), ...added('assignees')],
        added('watchers'),
      );

      await tx.task.update({
        where: { id },
        data: {
          title: after.title,
          description: after.description,
          startDate: new Date(after.startDate),
          dueDate: new Date(after.dueDate),
          milestoneId: after.milestone?.id ?? null,
          alertType: after.alert?.type ?? null,
          alertValue: after.alert?.value ?? null,
          ...(changed.includes('dueDate') && { deferCount: { increment: 1 } }),
        },
      });
      if (changed.includes('owner')) {
        await tx.taskAssignment.updateMany({ where: { taskId: id, role: 'owner' }, data: { userId: after.owner } });
      }
      // Removals before additions, so someone can move between the two lists in one save.
      const lists = [['assignee', 'assignees'], ['watcher', 'watchers']] as const;
      for (const [role, field] of lists) {
        await tx.taskAssignment.deleteMany({ where: { taskId: id, role, userId: { notIn: after[field] } } });
      }
      for (const [role, field] of lists) {
        await tx.taskAssignment.createMany({ data: added(field).map((userId) => ({ taskId: id, ...assignment(actor, userId, role) })) });
      }

      const actingRole = editingRole(actor, access)!;
      for (const field of changed) {
        await recordHistory(tx, {
          orgId: actor.orgId, actorId: actor.id, entityType: 'task', entityId: id, type: 'task.updated', actingRole,
          before: { [field]: before[field] }, after: { [field]: after[field] },
          ...(field === 'dueDate' && reason ? { reason } : {}),
        });
      }
      return this.toDto(actor, await this.find(tx, actor, id), led);
    });
  }

  async optionsForNew(actor: User, projectId: string): Promise<TaskOptions> {
    await this.loadProject(this.prisma, actor, projectId, 'project.createTask');
    return this.loadOptions(actor, projectId);
  }

  async options(actor: User, id: string): Promise<TaskOptions> {
    const { row } = await this.load(this.prisma, actor, id, 'task.changePeople');
    return this.loadOptions(actor, row.projectId);
  }

  async history(actor: User, id: string, cursor?: string): Promise<TaskHistory> {
    await this.load(this.prisma, actor, id, 'task.view');
    const where = { entityType: 'task', entityId: id };
    if (cursor && !(await this.prisma.historyEvent.findFirst({ where: { ...where, id: cursor } }))) throw notFound();
    const rows = await this.prisma.historyEvent.findMany({
      where,
      include: { actor: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: HISTORY_PAGE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const page = rows.slice(0, HISTORY_PAGE);
    const values = page.flatMap((e) => [e.before, e.after]) as (Partial<Snapshot> | null)[];
    const userIds = new Set(values.flatMap((v) => [...(v?.owner ? [v.owner] : []), ...(v?.assignees ?? []), ...(v?.watchers ?? [])]));
    const users = new Map(
      (await this.prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, name: true } })).map((u) => [u.id, u]),
    );
    const person = (userId: string) => users.get(userId) ?? { id: userId, name: '' };
    const resolve = (field: Field, value: Partial<Snapshot>) =>
      field === 'owner' ? person(value.owner!)
      : field === 'assignees' || field === 'watchers' ? value[field]!.map(person)
      : value[field];
    return taskHistorySchema.parse({
      events: page.map((event) => {
        const common = {
          id: event.id, actor: event.actor, actingRole: event.actingRole, createdAt: event.createdAt.toISOString(), reason: event.reason,
        };
        if (event.type === 'task.created') return { ...common, field: 'created' };
        const [before, after] = [event.before, event.after] as [Partial<Snapshot>, Partial<Snapshot>];
        const field = Object.keys(after)[0] as Field;
        return { ...common, field, before: resolve(field, before), after: resolve(field, after) };
      }),
      nextCursor: rows.length > HISTORY_PAGE ? page.at(-1)!.id : null,
    });
  }

  /** RACI-2, RACI-3: the owner and assignees come from the project, watchers from the whole organization. */
  private async loadOptions(actor: User, projectId: string): Promise<TaskOptions> {
    const [users, milestones] = await Promise.all([
      this.prisma.user.findMany({
        where: addable(actor),
        select: { id: true, name: true, title: true, projects: { where: { projectId }, select: { role: true } } },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.milestone.findMany({
        where: { projectId, deletedAt: null }, select: { id: true, name: true }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    return taskOptionsSchema.parse({
      people: users.map(({ projects, ...user }) => ({
        ...user, inProject: projects.length > 0, assignable: projects.some((p) => p.role !== 'consultant'),
      })),
      milestones,
    });
  }

  private async assertPeople(db: Db, actor: User, projectId: string, workerIds: string[], watcherIds: string[]): Promise<void> {
    const workers = [...new Set(workerIds)];
    const foundWorkers = await db.user.count({
      where: { ...addable(actor), id: { in: workers }, projects: { some: { projectId, role: { not: 'consultant' } } } },
    });
    const foundWatchers = await db.user.count({ where: { ...addable(actor), id: { in: watcherIds } } });
    if (foundWorkers !== workers.length) throw invalid('Not a member of the project', 'tasks.errors.NOT_IN_PROJECT');
    if (foundWatchers !== watcherIds.length) throw invalid('Unknown watcher', 'tasks.errors.UNKNOWN_PERSON');
  }

  private async assertMilestone(db: Db, projectId: string, id: string): Promise<{ id: string; name: string }> {
    const milestone = await db.milestone.findFirst({ where: { id, projectId, deletedAt: null }, select: { id: true, name: true } });
    if (!milestone) throw invalid('Unknown milestone', 'tasks.errors.UNKNOWN_MILESTONE');
    return milestone;
  }

  private async loadProject(db: Db, actor: User, id: string, action: ProjectAction): Promise<ProjectRow> {
    const project = await db.project.findFirst({ where: { id, orgId: actor.orgId, deletedAt: null }, include: projectInclude(actor) });
    if (!project) throw notFound();
    const access = { type: 'project' as const, ...projectAccess(project) };
    this.policy.assert(actor, 'project.view', access);
    this.policy.assert(actor, action, access);
    return project;
  }

  private async find(db: Db, actor: User, id: string): Promise<FullRow> {
    const row = await db.task.findFirst({
      where: { id, orgId: actor.orgId, deletedAt: null, project: { deletedAt: null } },
      include: { ...taskInclude, project: { include: projectInclude(actor) } },
    });
    if (!row) throw notFound();
    return row;
  }

  private async load(db: Db, actor: User, id: string, action: TaskAction) {
    const row = await this.find(db, actor, id);
    const led = await this.ledPeople(db, actor);
    const access = this.access(actor, row, led);
    this.policy.assert(actor, 'task.view', access);
    this.policy.assert(actor, action, access);
    return { row, led, access };
  }

  /** ORG-7: everyone in the teams the user leads, except the user. */
  private async ledPeople(db: Db, actor: User): Promise<ReadonlySet<string>> {
    const members = await db.teamMember.findMany({
      where: {
        userId: { not: actor.id },
        team: { orgId: actor.orgId, deletedAt: null, members: { some: { userId: actor.id, role: 'lead' } } },
      },
      select: { userId: true },
    });
    return new Set(members.map((m) => m.userId));
  }

  private access(actor: User, row: FullRow, led: ReadonlySet<string>) {
    return {
      type: 'task' as const,
      project: projectAccess(row.project),
      roles: row.assignments.filter((a) => a.userId === actor.id).map((a) => a.role),
      leadsTeam: row.assignments.some((a) => a.role !== 'watcher' && led.has(a.userId)),
    };
  }

  private card(row: TaskRow, project: ProjectRow) {
    const dueDate = isoDate(row.dueDate);
    return {
      id: row.id,
      key: `${project.key}-${row.number}`,
      title: row.title,
      status: row.status,
      dueDate,
      overdue: isOverdue({ status: row.status, dueDate }, project.org, new Date()),
      completedAt: row.completedAt?.toISOString() ?? null,
      owner: peopleIn(row, 'owner')[0],
      assignees: peopleIn(row, 'assignee'),
      milestone: row.milestone,
    };
  }

  private toDto(actor: User, row: FullRow, led: ReadonlySet<string>): Task {
    const access = this.access(actor, row, led);
    const { project } = row;
    return taskSchema.parse({
      ...this.card(row, project),
      description: row.description,
      startDate: isoDate(row.startDate),
      watchers: peopleIn(row, 'watcher'),
      alert: alertOf(row),
      deferCount: row.deferCount,
      project: {
        id: project.id,
        name: project.name,
        color: project.color,
        alertPointPct: project.alertPointPct,
        archived: access.project.archived,
        canOpen: this.policy.can(actor, 'project.view', { type: 'project', ...access.project }),
      },
      myRoles: access.roles,
      allowedActions: this.policy.allowedActions(actor, access),
      updatedAt: row.updatedAt.toISOString(),
    });
  }
}

const assignment = (actor: User, userId: string, role: TaskRole) => ({ orgId: actor.orgId, userId, role });

/** The permission each sent field needs. Read before validation, so someone without it gets 403 whatever they sent. */
function actionsFor(body: unknown): TaskAction[] {
  const sent = Object.keys(body && typeof body === 'object' ? body : {});
  const has = (...names: string[]) => names.some((name) => sent.includes(name));
  const actions: TaskAction[] = [];
  if (has('dueDate')) actions.push('task.changeDueDate');
  if (has('alert')) actions.push('task.changeAlertPoint');
  if (has('ownerId', 'assigneeIds', 'watcherIds')) actions.push('task.changePeople');
  if (!actions.length || has('title', 'description', 'startDate', 'milestoneId')) actions.push('task.editDetails');
  return actions;
}

function assertDates(startDate: string, dueDate: string): void {
  if (dueDate < startDate) throw invalid('The due date is before the start date', 'tasks.errors.DATES_ORDER');
}

function assertNoOverlap(assigneeIds: readonly string[], watcherIds: readonly string[]): void {
  if (peopleOverlap(assigneeIds, watcherIds)) throw invalid('Someone is both assignee and watcher', 'tasks.errors.ASSIGNEE_AND_WATCHER');
}
