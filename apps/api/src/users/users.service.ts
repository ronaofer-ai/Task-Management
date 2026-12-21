import { Inject, Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { adminUserSchema, ERROR_CODES, type AdminUser, type AssignableRole, type inviteUserSchema } from '@taskflow/contracts';
import { Prisma, type User } from '@taskflow/db';
import type { UserAction } from '@taskflow/domain';
import { ApiException } from '../common/api-exception.js';
import { notFound } from '../common/id-param.js';
import { recordHistory } from '../history/history.js';
import { InvitationsService } from '../invitations/invitations.service.js';
import { PolicyService } from '../policy/policy.service.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

const include = {
  teams: { where: { team: { deletedAt: null } }, include: { team: true }, orderBy: { team: { name: 'asc' } } },
  invitations: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.UserInclude;
type UserRow = Prisma.UserGetPayload<{ include: typeof include }>;

const emailTaken = () => new ApiException(409, ERROR_CODES.emailTaken, 'Email already in use', 'admin.errors.EMAIL_TAKEN');

/** Screen 13, users. The controller checks `org.manageUsers`; here each action is checked against its target user. */
@Injectable()
export class UsersService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
    private readonly invitations: InvitationsService,
  ) {}

  private toDto(actor: User, row: UserRow): AdminUser {
    return adminUserSchema.parse({
      id: row.id,
      name: row.name,
      email: row.email,
      title: row.title,
      systemRole: row.systemRole,
      status: row.status,
      invitedAt: (row.invitations[0]?.createdAt ?? row.createdAt).toISOString(),
      teams: row.teams.map((m) => ({ id: m.team.id, name: m.team.name, isLead: m.role === 'lead' })),
      allowedActions: this.policy.allowedActions(actor, { type: 'user', id: row.id, status: row.status }),
    });
  }

  private async get(actor: User, id: string): Promise<AdminUser> {
    return this.toDto(actor, await this.prisma.user.findUniqueOrThrow({ where: { id }, include }));
  }

  async list(actor: User): Promise<AdminUser[]> {
    const rows = await this.prisma.user.findMany({
      where: { orgId: actor.orgId, deletedAt: null, systemRole: { not: 'guest' } },
      include,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map((row) => this.toDto(actor, row));
  }

  async invite(actor: User, input: z.output<typeof inviteUserSchema>): Promise<AdminUser> {
    if (await this.prisma.user.findUnique({ where: { email: input.email } })) throw emailTaken();
    const { userId, token } = await this.prisma
      .$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { orgId: actor.orgId, email: input.email, name: input.name ?? input.email.split('@')[0]!, systemRole: input.systemRole, status: 'invited' },
        });
        await recordHistory(tx, {
          orgId: actor.orgId, actorId: actor.id, entityType: 'user', entityId: user.id, type: 'user.invited',
          after: { email: user.email, systemRole: user.systemRole },
        });
        if (input.teamId) {
          const team = await tx.team.findFirst({ where: { id: input.teamId, orgId: actor.orgId, deletedAt: null } });
          if (!team) throw notFound();
          await tx.teamMember.create({ data: { teamId: team.id, userId: user.id, orgId: actor.orgId } });
          await recordHistory(tx, {
            orgId: actor.orgId, actorId: actor.id, entityType: 'team', entityId: team.id, type: 'team.member_added', after: { userId: user.id },
          });
        }
        return { userId: user.id, token: await this.invitations.issue(tx, { orgId: actor.orgId, userId: user.id, invitedById: actor.id }) };
      })
      .catch((e: unknown) => {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw emailTaken();
        throw e;
      });
    await this.invitations.sendMail(userId, actor.name, token);
    return this.get(actor, userId);
  }

  /** Loads and locks the target user, so the permission is checked against its current status. */
  private async target(tx: Prisma.TransactionClient, actor: User, id: string, action: UserAction): Promise<User> {
    await tx.$queryRaw`SELECT 1 FROM "users" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const user = await tx.user.findFirst({ where: { id, orgId: actor.orgId, deletedAt: null, systemRole: { not: 'guest' } } });
    if (!user) throw notFound();
    this.policy.assert(actor, action, { type: 'user', id: user.id, status: user.status });
    return user;
  }

  async resendInvitation(actor: User, id: string): Promise<AdminUser> {
    const token = await this.prisma.$transaction(async (tx) => {
      const user = await this.target(tx, actor, id, 'user.resendInvitation');
      await recordHistory(tx, { orgId: actor.orgId, actorId: actor.id, entityType: 'user', entityId: user.id, type: 'user.invitation_resent' });
      return this.invitations.issue(tx, { orgId: actor.orgId, userId: user.id, invitedById: actor.id });
    });
    await this.invitations.sendMail(id, actor.name, token);
    return this.get(actor, id);
  }

  async changeRole(actor: User, id: string, systemRole: AssignableRole): Promise<AdminUser> {
    await this.prisma.$transaction(async (tx) => {
      const user = await this.target(tx, actor, id, 'user.changeRole');
      if (user.systemRole === systemRole) return;
      await tx.user.update({ where: { id }, data: { systemRole } });
      await recordHistory(tx, {
        orgId: actor.orgId, actorId: actor.id, entityType: 'user', entityId: id, type: 'user.role_changed',
        before: { systemRole: user.systemRole }, after: { systemRole },
      });
    });
    return this.get(actor, id);
  }

  /** ORG-4: no sign-in, and every open session ends at once. */
  async disable(actor: User, id: string): Promise<AdminUser> {
    await this.prisma.$transaction(async (tx) => {
      const user = await this.target(tx, actor, id, 'user.disable');
      await tx.user.update({ where: { id }, data: { status: 'disabled' } });
      await tx.session.deleteMany({ where: { userId: id } });
      await recordHistory(tx, {
        orgId: actor.orgId, actorId: actor.id, entityType: 'user', entityId: id, type: 'user.disabled',
        before: { status: user.status }, after: { status: 'disabled' },
      });
    });
    return this.get(actor, id);
  }

  /** Back to active, or to invited when the user never joined. */
  async enable(actor: User, id: string): Promise<AdminUser> {
    await this.prisma.$transaction(async (tx) => {
      await this.target(tx, actor, id, 'user.enable');
      const joined = (await tx.account.count({ where: { userId: id } })) > 0;
      const status = joined ? 'active' : 'invited';
      await tx.user.update({ where: { id }, data: { status } });
      await recordHistory(tx, {
        orgId: actor.orgId, actorId: actor.id, entityType: 'user', entityId: id, type: 'user.enabled',
        before: { status: 'disabled' }, after: { status },
      });
    });
    return this.get(actor, id);
  }
}
