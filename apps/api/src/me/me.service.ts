import { Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES, meSchema, type Me, type UpdateMeInput } from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { PolicyService } from '../policy/policy.service.js';
import { PRISMA, type PrismaClient } from '../prisma.js';

@Injectable()
export class MeService {
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly policy: PolicyService,
  ) {}

  async toMe(userId: string): Promise<Me> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { org: true } });
    return meSchema.parse({
      id: user.id,
      email: user.email,
      name: user.name,
      title: user.title,
      systemRole: user.systemRole,
      locale: user.locale,
      org: { id: user.org.id, name: user.org.name },
      allowedActions: [
        ...this.policy.allowedActions(user, { type: 'profile', userId: user.id }),
        ...this.policy.allowedActions(user, { type: 'org' }),
      ],
    });
  }

  async byEmail(email: string): Promise<Me> {
    const { id } = await this.prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    return this.toMe(id);
  }

  async update(actor: User, input: UpdateMeInput): Promise<Me> {
    const resource = { type: 'profile', userId: actor.id } as const;
    const denied =
      (input.name !== undefined && !this.policy.can(actor, 'profile.updateName', resource)) ||
      (input.locale !== undefined && !this.policy.can(actor, 'profile.updateLocale', resource));
    if (denied) throw new ApiException(403, ERROR_CODES.forbidden, 'Not allowed', 'errors.forbidden');
    await this.prisma.user.update({ where: { id: actor.id }, data: input });
    return this.toMe(actor.id);
  }
}
