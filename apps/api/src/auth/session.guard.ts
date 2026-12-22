import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@taskflow/contracts';
import { ApiException } from '../common/api-exception.js';
import { PRISMA, type PrismaClient } from '../prisma.js';
import { AUTH, type Auth } from './auth.js';
import type { AuthedRequest } from './current-user.js';
import { toFetchHeaders } from './headers.js';

/** Requires a valid session cookie of an active user. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const session = await this.auth.api.getSession({ headers: toFetchHeaders(req) });
    const user = session
      ? await this.prisma.user.findFirst({ where: { id: session.user.id, deletedAt: null, status: 'active' } })
      : null;
    if (!user) {
      throw new ApiException(401, ERROR_CODES.unauthenticated, 'Sign in required', 'errors.unauthenticated');
    }
    req.user = user;
    return true;
  }
}
