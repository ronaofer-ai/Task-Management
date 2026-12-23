import { Controller, Delete, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ERROR_CODES, signInSchema } from '@taskflow/contracts';
import { afterFailedSignIn, afterSuccessfulSignIn, isLocked, lockMinutesLeft, lockSecondsLeft, type LockoutState } from '@taskflow/domain';
import { verifyPassword } from '@taskflow/db';
import { ApiException } from '../common/api-exception.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { validate } from '../common/validate.js';
import { PRISMA, type PrismaClient } from '../prisma.js';
import { AUTH, type Auth } from './auth.js';
import { toFetchHeaders } from './headers.js';
import { RateLimiter } from './rate-limiter.js';
import { MeService } from '../me/me.service.js';

function invalidCredentials(): ApiException {
  return new ApiException(401, ERROR_CODES.invalidCredentials, 'Incorrect email or password', 'auth.errors.INVALID_CREDENTIALS');
}
/** A specific message for an unknown email, as in the prototype: RONA's decision, 21.12.2026. */
function accountNotFound(): ApiException {
  return new ApiException(401, ERROR_CODES.accountNotFound, 'No account with this email', 'auth.errors.ACCOUNT_NOT_FOUND');
}
function accountDisabled(): ApiException {
  return new ApiException(403, ERROR_CODES.accountDisabled, 'Account disabled', 'auth.errors.ACCOUNT_DISABLED');
}
function invitationPending(): ApiException {
  return new ApiException(403, ERROR_CODES.invitationPending, 'Invitation not accepted', 'auth.errors.INVITATION_PENDING');
}
function locked(state: LockoutState, now: Date): ApiException {
  return new ApiException(423, ERROR_CODES.accountLocked, 'Account temporarily locked', 'auth.errors.ACCOUNT_LOCKED', {
    minutes: lockMinutesLeft(state, now),
    secondsLeft: lockSecondsLeft(state, now),
  });
}

/**
 * Sign-in and sign-out. Sign-in wraps Better Auth so the API can enforce the
 * temporary lock after 5 failed attempts and the user status (active / invited / disabled).
 */
@Controller('session')
export class SessionController {
  private readonly limiter: RateLimiter;

  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    private readonly me: MeService,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.limiter = new RateLimiter(config.SIGN_IN_LIMIT_PER_MINUTE, 60_000);
  }

  @Post()
  @HttpCode(200)
  async signIn(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (!this.limiter.take(req.ip ?? 'unknown')) {
      throw new ApiException(429, 'RATE_LIMITED', 'Too many requests', 'errors.rateLimited');
    }
    const { email, password } = validate(signInSchema, req.body);
    const now = new Date();
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: { accounts: { where: { providerId: 'credential' } } },
    });
    const hash = user?.accounts[0]?.password;
    if (!user) throw accountNotFound();
    // No password yet: the invitation was never accepted.
    if (!hash) throw user.status === 'disabled' ? accountDisabled() : invitationPending();
    const state = { failedSignIns: user.failedSignIns, lockedUntil: user.lockedUntil };
    if (isLocked(state, now)) throw locked(state, now);

    if (!(await verifyPassword(hash, password))) {
      const next = afterFailedSignIn(state, now);
      await this.prisma.user.update({ where: { id: user.id }, data: next });
      if (isLocked(next, now)) throw locked(next, now);
      throw invalidCredentials();
    }
    if (user.status === 'disabled') throw accountDisabled();
    if (user.status === 'invited') throw invitationPending();

    const result = await this.auth.api.signInEmail({
      body: { email, password, rememberMe: true },
      headers: toFetchHeaders(req),
      asResponse: true,
    });
    if (!result.ok) throw invalidCredentials();
    for (const cookie of result.headers.getSetCookie()) res.append('Set-Cookie', cookie);
    await this.prisma.user.update({ where: { id: user.id }, data: afterSuccessfulSignIn() });
    return this.me.toMe(user.id);
  }

  @Delete()
  @HttpCode(204)
  async signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const result = await this.auth.api.signOut({ headers: toFetchHeaders(req), asResponse: true });
    for (const cookie of result.headers.getSetCookie()) res.append('Set-Cookie', cookie);
  }
}
