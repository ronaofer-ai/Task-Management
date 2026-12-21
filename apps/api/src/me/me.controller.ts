import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { updateMeSchema, type Me } from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { validate } from '../common/validate.js';
import { MeService } from './me.service.js';

/** The signed-in user: profile, interface language (ORG-5) and allowed actions. */
@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get()
  get(@CurrentUser() user: User): Promise<Me> {
    return this.me.toMe(user.id);
  }

  @Patch()
  update(@CurrentUser() user: User, @Body() body: unknown): Promise<Me> {
    return this.me.update(user, validate(updateMeSchema, body));
  }
}
