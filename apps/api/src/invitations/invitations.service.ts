import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ERROR_CODES, type AcceptInvitationInput, type InvitationInfo } from '@taskflow/contracts';
import { hashPassword, type Prisma } from '@taskflow/db';
import { invitationExpiry, invitationStatus, meetsPasswordRules } from '@taskflow/domain';
import { BreachedPasswordService } from '../auth/breached-password.js';
import { ApiException } from '../common/api-exception.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { recordHistory } from '../history/history.js';
import { invitationMail } from '../mail/invitation-mail.js';
import { MAILER, type Mailer } from '../mail/mailer.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class InvitationsService {
  private readonly logger = new Logger('Invitations');

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MAILER) private readonly mailer: Mailer,
    private readonly breached: BreachedPasswordService,
  ) {}

  /** Creates a new link inside the caller's transaction; earlier unused links stop working. */
  async issue(tx: Prisma.TransactionClient, input: { orgId: string; userId: string; invitedById: string }): Promise<string> {
    const now = new Date();
    const token = randomBytes(32).toString('base64url');
    await tx.invitation.updateMany({ where: { userId: input.userId, acceptedAt: null, revokedAt: null }, data: { revokedAt: now } });
    await tx.invitation.create({ data: { ...input, tokenHash: hashToken(token), expiresAt: invitationExpiry(now) } });
    return token;
  }

  /** Sent after the transaction. When it fails the invitation stays, and the admin can resend it. */
  async sendMail(userId: string, inviterName: string, token: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { org: true } });
    // The token sits in the URL fragment, which browsers do not send to servers.
    const url = `${this.config.WEB_ORIGIN}/invite#${token}`;
    try {
      await this.mailer.send(invitationMail({ to: user.email, locale: user.locale, orgName: user.org.name, inviterName, url }));
    } catch (error) {
      this.logger.error(`Invitation mail failed: ${String(error)}`);
      throw new ApiException(502, ERROR_CODES.mailFailed, 'The invitation email was not sent', 'admin.errors.MAIL_FAILED');
    }
  }

  private async findValid(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { org: true, invitedBy: true, user: { include: { teams: { include: { team: true }, orderBy: { createdAt: 'asc' } } } } },
    });
    const invalid = () => new ApiException(404, ERROR_CODES.invitationInvalid, 'Invalid invitation link', 'invite.errors.INVITATION_INVALID');
    if (!invitation || invitation.user.deletedAt) throw invalid();
    const status = invitationStatus(invitation, new Date());
    if (status === 'used') throw this.used();
    if (status === 'replaced' || invitation.user.status !== 'invited') throw invalid();
    if (status === 'expired') {
      throw new ApiException(410, ERROR_CODES.invitationExpired, 'The invitation link expired', 'invite.errors.INVITATION_EXPIRED');
    }
    return invitation;
  }

  private used() {
    return new ApiException(410, ERROR_CODES.invitationUsed, 'The invitation was already accepted', 'invite.errors.INVITATION_USED');
  }

  async info(token: string): Promise<InvitationInfo> {
    const { user, org, invitedBy } = await this.findValid(token);
    return {
      email: user.email,
      name: user.name,
      orgName: org.name,
      inviterName: invitedBy.name,
      teamName: user.teams.find((t) => !t.team.deletedAt)?.team.name ?? null,
    };
  }

  /** Activates the invited user with a password. Returns the email to sign in with. */
  async accept(input: AcceptInvitationInput): Promise<string> {
    const invitation = await this.findValid(input.token);
    if (!meetsPasswordRules(input.password)) {
      throw new ApiException(400, ERROR_CODES.weakPassword, 'Password does not meet the rules', 'invite.errors.WEAK_PASSWORD');
    }
    if (await this.breached.isBreached(input.password)) {
      throw new ApiException(400, ERROR_CODES.breachedPassword, 'Password found in a breach', 'invite.errors.BREACHED_PASSWORD');
    }
    const password = await hashPassword(input.password);
    const { user } = invitation;
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Both conditional updates guard against a double submit or a disable in between.
      const claimed = await tx.invitation.updateMany({ where: { id: invitation.id, acceptedAt: null, revokedAt: null }, data: { acceptedAt: now } });
      if (claimed.count !== 1) throw this.used();
      const activated = await tx.user.updateMany({
        where: { id: user.id, status: 'invited' },
        data: { name: input.name, locale: input.locale, status: 'active', emailVerified: true, failedSignIns: 0, lockedUntil: null },
      });
      if (activated.count !== 1) throw this.used();
      await tx.account.create({ data: { userId: user.id, accountId: user.id, providerId: 'credential', password } });
      await recordHistory(tx, {
        orgId: user.orgId, actorId: user.id, entityType: 'user', entityId: user.id, type: 'user.joined',
        before: { status: 'invited' }, after: { status: 'active' },
      });
    });
    return user.email;
  }
}
