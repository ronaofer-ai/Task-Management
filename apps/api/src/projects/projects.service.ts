import { Inject, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  projectListSchema,
  projectSchema,
  type addProjectTeamSchema,
  type createMilestoneSchema,
  type createProjectSchema,
  type Project,
  type ProjectCandidates,
  type ProjectList,
  type setProjectMemberSchema,
  type updateProjectSchema,
} from '@taskflow/contracts';
import { keepsManager, nextMilestone, PROJECT_COLORS, todayIn, type ProjectAction } from '@taskflow/domain';
import type { Prisma, User } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { isoDate } from '../common/dates.js';
import { notFound } from '../common/id-param.js';
import { validate } from '../common/validate.js';
import { recordHistory, type HistoryType } from '../history/history.js';
import { PolicyService } from '../policy/policy.service.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

const include = {
  org: { select: { timezone: true } },
  members: { where: { user: { deletedAt: null } }, include: { user: true }, orderBy: { user: { name: 'asc' } } },
  milestones: { where: { deletedAt: null }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] },
} satisfies Prisma.ProjectInclude;
type Row = Prisma.ProjectGetPayload<{ include: typeof include }>;

const accessOf = (row: Row, actor: User) => ({
  type: 'project' as const,
  visibility: row.visibility,
  archived: row.archivedAt !== null,
  role: row.members.find((m) => m.userId === actor.id)?.role ?? null,
});

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  /** Every project the user may see, archived ones included; the screen filters them. */
  async list(actor: User): Promise<ProjectList> {
    const rows = await this.prisma.project.findMany({
      where: { orgId: actor.orgId, deletedAt: null, OR: [{ visibility: 'org' }, { members: { some: { userId: actor.id } } }] },
      include,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const visible = rows.filter((row) => this.policy.can(actor, 'project.view', accessOf(row, actor)));
    const counts = await countTasks(this.prisma, visible.map((row) => row.id));
    const managesActiveProject = rows.some((row) => !row.archivedAt && accessOf(row, actor).role === 'manager');
    return projectListSchema.parse({
      projects: visible.map((row) => ({ ...this.summary(row, actor, counts), people: row.members.map(({ user }) => ({ id: user.id, name: user.name })) })),
      allowedActions: this.policy.allowedActions(actor, { type: 'projects', managesActiveProject }),
    });
  }

  async get(actor: User, id: string): Promise<Project> {
    return this.toDto(this.prisma, await this.load(this.prisma, actor, id, 'project.view'), actor);
  }

  /** PRJ-1. The creator becomes the project manager. */
  async create(actor: User, schema: typeof createProjectSchema, body: unknown): Promise<Project> {
    const managed = await this.prisma.projectMember.count({
      where: { userId: actor.id, role: 'manager', project: { archivedAt: null, deletedAt: null } },
    });
    this.policy.assert(actor, 'project.create', { type: 'projects', managesActiveProject: managed > 0 });
    const input = validate(schema, body);
    const { orgId } = actor;
    return this.prisma.$transaction(async (tx) => {
      // One at a time per organization, so two projects cannot take the same key.
      await tx.$queryRaw`SELECT 1 FROM "orgs" WHERE "id" = ${orgId}::uuid FOR UPDATE`;
      if (await tx.project.findUnique({ where: { orgId_key: { orgId, key: input.key } } })) {
        throw new ApiException(409, ERROR_CODES.projectKeyTaken, 'Key already in use', 'projects.errors.PROJECT_KEY_TAKEN');
      }
      const color = PROJECT_COLORS[(await tx.project.count({ where: { orgId } })) % PROJECT_COLORS.length]!;
      const row = await tx.project.create({
        data: { ...input, orgId, color, members: { create: { userId: actor.id, orgId, role: 'manager' } } },
        include,
      });
      await this.record(tx, actor, row.id, 'project.created', undefined, input);
      return this.toDto(tx, row, actor);
    });
  }

  /** General and risk settings, saved together. Only what changed goes into the change log. */
  update(actor: User, id: string, schema: typeof updateProjectSchema, body: unknown): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx, row) => {
      const { updatedAt, ...input } = validate(schema, body);
      if (row.updatedAt.toISOString() !== updatedAt) {
        throw new ApiException(409, ERROR_CODES.conflict, 'Project was changed by someone else', 'projects.errors.CONFLICT');
      }
      const changed = (Object.keys(input) as (keyof typeof input)[]).filter((key) => input[key] !== row[key]);
      if (!changed.length) return;
      await tx.project.update({ where: { id }, data: input });
      const pick = (from: typeof input) => Object.fromEntries(changed.map((key) => [key, from[key]]));
      await this.record(tx, actor, id, 'project.settings_changed', pick(row), pick(input));
    });
  }

  /** PRJ-6. */
  setArchived(actor: User, id: string, archived: boolean): Promise<Project> {
    return this.change(actor, id, archived ? 'project.archive' : 'project.restore', async (tx) => {
      await tx.project.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
      await this.record(tx, actor, id, archived ? 'project.archived' : 'project.restored');
    });
  }

  /** Who can still be added: not guests, not disabled, not already in the project. */
  async candidates(actor: User, id: string): Promise<ProjectCandidates> {
    const row = await this.load(this.prisma, actor, id, 'project.edit');
    const [users, teams] = await Promise.all([
      this.prisma.user.findMany({
        where: { ...addable(actor), id: { notIn: row.members.map((m) => m.userId) } },
        select: { id: true, name: true, title: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.team.findMany({
        where: { orgId: actor.orgId, deletedAt: null },
        select: { id: true, name: true, _count: { select: { members: { where: { user: addable(actor) } } } } },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { users, teams: teams.map((team) => ({ id: team.id, name: team.name, membersCount: team._count.members })) };
  }

  /** PRJ-2, PRJ-7. */
  setMember(actor: User, id: string, userId: string, schema: typeof setProjectMemberSchema, body: unknown): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx, row) => {
      const { role } = validate(schema, body);
      const member = row.members.find((m) => m.userId === userId);
      if (!member) {
        if (!(await tx.user.findFirst({ where: { ...addable(actor), id: userId } }))) throw notFound();
        await tx.projectMember.create({ data: { projectId: id, userId, orgId: actor.orgId, role } });
        await this.record(tx, actor, id, 'project.member_added', undefined, { userId, role });
        return;
      }
      if (member.role === role) return;
      if (role !== 'manager') this.assertKeepsManager(row, userId);
      await tx.projectMember.update({ where: { projectId_userId: { projectId: id, userId } }, data: { role } });
      await this.record(tx, actor, id, 'project.member_role_changed', { userId, role: member.role }, { userId, role });
    });
  }

  removeMember(actor: User, id: string, userId: string): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx, row) => {
      const member = row.members.find((m) => m.userId === userId);
      if (!member) return;
      this.assertKeepsManager(row, userId);
      await this.assertNoOpenTasks(tx, row, userId);
      await tx.projectMember.delete({ where: { projectId_userId: { projectId: id, userId } } });
      await this.record(tx, actor, id, 'project.member_removed', { userId, role: member.role });
    });
  }

  /** Adds everyone in the team as a member. People already in the project keep their role. */
  addTeam(actor: User, id: string, schema: typeof addProjectTeamSchema, body: unknown): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx, row) => {
      const { teamId } = validate(schema, body);
      const team = await tx.team.findFirst({
        where: { id: teamId, orgId: actor.orgId, deletedAt: null },
        include: { members: { where: { user: addable(actor) } } },
      });
      if (!team) throw notFound();
      const existing = new Set(row.members.map((m) => m.userId));
      for (const { userId } of team.members.filter((m) => !existing.has(m.userId))) {
        await tx.projectMember.create({ data: { projectId: id, userId, orgId: actor.orgId } });
        await this.record(tx, actor, id, 'project.member_added', undefined, { userId, role: 'member', teamId });
      }
    });
  }

  /** PRJ-4. */
  addMilestone(actor: User, id: string, schema: typeof createMilestoneSchema, body: unknown): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx) => {
      const input = validate(schema, body);
      const { id: milestoneId } = await tx.milestone.create({
        data: { projectId: id, orgId: actor.orgId, name: input.name, dueDate: new Date(input.dueDate) },
      });
      await this.record(tx, actor, id, 'project.milestone_added', undefined, { milestoneId, ...input });
    });
  }

  deleteMilestone(actor: User, id: string, milestoneId: string): Promise<Project> {
    return this.change(actor, id, 'project.edit', async (tx, row) => {
      const milestone = row.milestones.find((m) => m.id === milestoneId);
      if (!milestone) throw notFound();
      const tasks = await tx.task.findMany({ where: { milestoneId }, select: { id: true } });
      await tx.task.updateMany({ where: { milestoneId }, data: { milestoneId: null } });
      for (const task of tasks) {
        await recordHistory(tx, {
          orgId: actor.orgId, actorId: actor.id, entityType: 'task', entityId: task.id, type: 'task.updated', actingRole: 'manager',
          before: { milestone: { id: milestoneId, name: milestone.name } }, after: { milestone: null },
        });
      }
      await tx.milestone.update({ where: { id: milestoneId }, data: { deletedAt: new Date() } });
      await this.record(tx, actor, id, 'project.milestone_deleted', { milestoneId, name: milestone.name, dueDate: isoDate(milestone.dueDate) });
    });
  }

  /** Runs a change with the project row locked, so concurrent edits of one project happen in turn. */
  private change(
    actor: User,
    id: string,
    action: ProjectAction,
    fn: (tx: Prisma.TransactionClient, row: Row) => Promise<void>,
  ): Promise<Project> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "projects" WHERE "id" = ${id}::uuid FOR UPDATE`;
      await fn(tx, await this.load(tx, actor, id, action));
      return this.toDto(tx, await tx.project.findUniqueOrThrow({ where: { id }, include }), actor);
    });
  }

  private async load(db: Prisma.TransactionClient, actor: User, id: string, action: ProjectAction): Promise<Row> {
    const row = await db.project.findFirst({ where: { id, orgId: actor.orgId, deletedAt: null }, include });
    if (!row) throw notFound();
    const access = accessOf(row, actor);
    this.policy.assert(actor, 'project.view', access);
    this.policy.assert(actor, action, access);
    return row;
  }

  /** CHG-4: whoever owns or carries out open tasks stays until they are reassigned. Watchers need not be in the project (RACI-3). */
  private async assertNoOpenTasks(tx: Prisma.TransactionClient, row: Row, userId: string): Promise<void> {
    const tasks = await tx.task.findMany({
      where: {
        projectId: row.id, deletedAt: null, status: { not: 'done' },
        assignments: { some: { userId, role: { in: ['owner', 'assignee'] } } },
      },
      select: { id: true, number: true, title: true },
      orderBy: { number: 'asc' },
    });
    if (!tasks.length) return;
    throw new ApiException(409, ERROR_CODES.memberHasTasks, 'Open tasks are assigned to this member', 'projects.errors.MEMBER_HAS_TASKS', {
      tasks: tasks.map(({ id, number, title }) => ({ id, key: `${row.key}-${number}`, title })),
    });
  }

  private assertKeepsManager(row: Row, leavingId: string): void {
    const members = row.members.map((m) => ({ id: m.userId, role: m.role, disabled: m.user.status === 'disabled' }));
    const leaving = members.find((m) => m.id === leavingId);
    if (leaving?.role === 'manager' && !keepsManager(members, leavingId)) {
      throw new ApiException(409, ERROR_CODES.lastManager, 'A project needs at least one manager', 'projects.errors.LAST_MANAGER');
    }
  }

  private summary(row: Row, actor: User, counts: TaskCounts) {
    const access = accessOf(row, actor);
    const milestones = row.milestones.map((m) => milestoneDto(m, counts));
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      description: row.description,
      color: row.color,
      visibility: row.visibility,
      archived: access.archived,
      myRole: access.role,
      managers: row.members.filter((m) => m.role === 'manager').map(({ user }) => ({ id: user.id, name: user.name })),
      ...counts(row.id),
      nextMilestone: nextMilestone(milestones, todayIn(row.org.timezone, new Date())),
      allowedActions: this.policy.allowedActions(actor, access),
    };
  }

  private async toDto(db: Prisma.TransactionClient, row: Row, actor: User): Promise<Project> {
    const counts = await countTasks(db, [row.id]);
    return projectSchema.parse({
      ...this.summary(row, actor, counts),
      members: row.members.map(({ user, role }) => ({ id: user.id, name: user.name, title: user.title, status: user.status, role })),
      milestones: row.milestones.map((m) => milestoneDto(m, counts)),
      stuckThresholdDays: row.stuckThresholdDays,
      alertPointPct: row.alertPointPct,
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    actor: User,
    projectId: string,
    type: HistoryType,
    before?: Prisma.InputJsonObject,
    after?: Prisma.InputJsonObject,
  ) {
    return recordHistory(tx, {
      orgId: actor.orgId,
      actorId: actor.id,
      entityType: 'project',
      entityId: projectId,
      type,
      ...(before ? { before } : {}),
      ...(after ? { after } : {}),
    });
  }
}

/** Completed and total tasks of a project or a milestone, by its id. */
type TaskCounts = (id: string) => { tasksDone: number; tasksTotal: number };

async function countTasks(db: Prisma.TransactionClient, projectIds: string[]): Promise<TaskCounts> {
  const groups = await db.task.groupBy({
    by: ['projectId', 'milestoneId', 'status'],
    where: { projectId: { in: projectIds }, deletedAt: null },
    _count: { _all: true },
  });
  const counts = new Map<string, { tasksDone: number; tasksTotal: number }>();
  for (const group of groups) {
    for (const id of [group.projectId, group.milestoneId]) {
      if (!id) continue;
      const count = counts.get(id) ?? { tasksDone: 0, tasksTotal: 0 };
      count.tasksTotal += group._count._all;
      if (group.status === 'done') count.tasksDone += group._count._all;
      counts.set(id, count);
    }
  }
  return (id) => counts.get(id) ?? { tasksDone: 0, tasksTotal: 0 };
}

const milestoneDto = (m: Row['milestones'][number], counts: TaskCounts) => ({ id: m.id, name: m.name, dueDate: isoDate(m.dueDate), ...counts(m.id) });
/** Who can be given a role in a project or a task: not guests and not disabled users. */
export const addable = (actor: User) =>
  ({ orgId: actor.orgId, deletedAt: null, status: { not: 'disabled' }, systemRole: { not: 'guest' } }) satisfies Prisma.UserWhereInput;
