import { Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES, type Team } from '@taskflow/contracts';
import type { Prisma, User } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { notFound } from '../common/id-param.js';
import { recordHistory, type HistoryType } from '../history/history.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

const include = {
  members: { where: { user: { deletedAt: null } }, include: { user: true }, orderBy: { user: { name: 'asc' } } },
} satisfies Prisma.TeamInclude;

function toDto(row: Prisma.TeamGetPayload<{ include: typeof include }>): Team {
  return {
    id: row.id,
    name: row.name,
    members: row.members.map(({ user, role }) => ({ id: user.id, name: user.name, title: user.title, status: user.status, isLead: role === 'lead' })),
  };
}

/** ORG-3 and ORG-7. The controller checks `org.manageTeams` before every call. */
@Injectable()
export class TeamsService {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient) {}

  async list(actor: User): Promise<Team[]> {
    const rows = await this.prisma.team.findMany({ where: { orgId: actor.orgId, deletedAt: null }, include, orderBy: [{ name: 'asc' }, { id: 'asc' }] });
    return rows.map(toDto);
  }

  create(actor: User, name: string): Promise<Team> {
    return this.prisma.$transaction(async (tx) => {
      const team = await tx.team.create({ data: { orgId: actor.orgId, name }, include });
      await this.record(tx, actor, team.id, 'team.created', undefined, { name });
      return toDto(team);
    });
  }

  rename(actor: User, teamId: string, name: string): Promise<Team> {
    return this.change(actor, teamId, async (tx, team) => {
      if (team.name === name) return;
      await tx.team.update({ where: { id: teamId }, data: { name } });
      await this.record(tx, actor, teamId, 'team.renamed', { name: team.name }, { name });
    });
  }

  addMember(actor: User, teamId: string, userId: string): Promise<Team> {
    return this.change(actor, teamId, async (tx) => {
      const user = await tx.user.findFirst({ where: { id: userId, orgId: actor.orgId, deletedAt: null, systemRole: { not: 'guest' } } });
      if (!user) throw notFound();
      if (await tx.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } })) return;
      await tx.teamMember.create({ data: { teamId, userId, orgId: actor.orgId } });
      await this.record(tx, actor, teamId, 'team.member_added', undefined, { userId });
    });
  }

  /** Removing the team lead leaves the team without one. */
  removeMember(actor: User, teamId: string, userId: string): Promise<Team> {
    return this.change(actor, teamId, async (tx) => {
      const member = await tx.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } });
      if (!member) return;
      await tx.teamMember.delete({ where: { teamId_userId: { teamId, userId } } });
      await this.record(tx, actor, teamId, 'team.member_removed', { userId, role: member.role });
    });
  }

  /** One lead per team, chosen from its members. A new lead replaces the previous one; null clears it. */
  setLead(actor: User, teamId: string, userId: string | null): Promise<Team> {
    return this.change(actor, teamId, async (tx) => {
      const previous = await tx.teamMember.findFirst({ where: { teamId, role: 'lead' } });
      if ((previous?.userId ?? null) === userId) return;
      if (userId && !(await tx.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } }))) {
        throw new ApiException(409, ERROR_CODES.notTeamMember, 'Only a team member can lead the team', 'admin.errors.NOT_TEAM_MEMBER');
      }
      await tx.teamMember.updateMany({ where: { teamId, role: 'lead' }, data: { role: 'member' } });
      if (userId) await tx.teamMember.update({ where: { teamId_userId: { teamId, userId } }, data: { role: 'lead' } });
      await this.record(tx, actor, teamId, 'team.lead_changed', { userId: previous?.userId ?? null }, { userId });
    });
  }

  /** Runs a change with the team row locked, so concurrent edits of one team happen in turn. */
  private change(actor: User, teamId: string, fn: (tx: Prisma.TransactionClient, team: { name: string }) => Promise<void>): Promise<Team> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "teams" WHERE "id" = ${teamId}::uuid FOR UPDATE`;
      const team = await tx.team.findFirst({ where: { id: teamId, orgId: actor.orgId, deletedAt: null } });
      if (!team) throw notFound();
      await fn(tx, team);
      return toDto(await tx.team.findUniqueOrThrow({ where: { id: teamId }, include }));
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    actor: User,
    teamId: string,
    type: HistoryType,
    before?: Prisma.InputJsonObject,
    after?: Prisma.InputJsonObject,
  ) {
    return recordHistory(tx, { orgId: actor.orgId, actorId: actor.id, entityType: 'team', entityId: teamId, type, before, after });
  }
}
