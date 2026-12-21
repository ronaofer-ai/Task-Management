import { Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { acceptInvitationSchema, invitationTokenSchema, type InvitationInfo, type Me } from '@taskflow/contracts';
import { AUTH, type Auth } from '../auth/auth.js';
import { toFetchHeaders } from '../auth/headers.js';
import { RateLimiter } from '../auth/rate-limiter.js';
import { ApiException } from '../common/api-exception.js';
import { validate } from '../common/validate.js';
import { MeService } from '../me/me.service.js';
import { InvitationsService } from './invitations.service.js';

/** Screen 2 – joining from an invitation. Public: the one-time token is the credential. */
@Controller('invitations')
export class InvitationsController {
  private readonly limiter = new RateLimiter(30, 60_000);

  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    private readonly invitations: InvitationsService,
    private readonly me: MeService,
  ) {}

  private limit(req: Request) {
    if (!this.limiter.take(req.ip ?? 'unknown')) {
      throw new ApiException(429, 'RATE_LIMITED', 'Too many requests', 'errors.rateLimited');
    }
  }

  @Post('lookup')
  @HttpCode(200)
  lookup(@Req() req: Request): Promise<InvitationInfo> {
    this.limit(req);
    return this.invitations.info(validate(invitationTokenSchema, req.body).token);
  }

  /** Joins and signs the user in. */
  @Post('accept')
  @HttpCode(200)
  async accept(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<Me> {
    this.limit(req);
    const input = validate(acceptInvitationSchema, req.body);
    const email = await this.invitations.accept(input);
    const result = await this.auth.api.signInEmail({
      body: { email, password: input.password, rememberMe: true },
      headers: toFetchHeaders(req),
      asResponse: true,
    });
    if (!result.ok) throw new Error('Sign-in after joining failed');
    for (const cookie of result.headers.getSetCookie()) res.append('Set-Cookie', cookie);
    return this.me.byEmail(email);
  }
}
