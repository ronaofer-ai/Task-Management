import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { changeRoleSchema, inviteUserSchema, type AdminUser } from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { parseId } from '../common/id-param.js';
import { validate } from '../common/validate.js';
import { PolicyService } from '../policy/policy.service.js';
import { UsersService } from './users.service.js';

/** Screen 13, users tab. System admins only: everyone else gets 403 before any input is read. */
@Controller('users')
@UseGuards(SessionGuard)
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly policy: PolicyService,
  ) {}

  private check(actor: User) {
    this.policy.assert(actor, 'org.manageUsers', { type: 'org' });
  }

  @Get()
  list(@CurrentUser() actor: User): Promise<AdminUser[]> {
    this.check(actor);
    return this.users.list(actor);
  }

  @Post('invitations')
  invite(@CurrentUser() actor: User, @Body() body: unknown): Promise<AdminUser> {
    this.check(actor);
    return this.users.invite(actor, validate(inviteUserSchema, body));
  }

  @Post(':id/invitation')
  @HttpCode(200)
  resend(@CurrentUser() actor: User, @Param('id') id: string): Promise<AdminUser> {
    this.check(actor);
    return this.users.resendInvitation(actor, parseId(id));
  }

  @Patch(':id')
  changeRole(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<AdminUser> {
    this.check(actor);
    return this.users.changeRole(actor, parseId(id), validate(changeRoleSchema, body).systemRole);
  }

  @Post(':id/disable')
  @HttpCode(200)
  disable(@CurrentUser() actor: User, @Param('id') id: string): Promise<AdminUser> {
    this.check(actor);
    return this.users.disable(actor, parseId(id));
  }

  @Post(':id/enable')
  @HttpCode(200)
  enable(@CurrentUser() actor: User, @Param('id') id: string): Promise<AdminUser> {
    this.check(actor);
    return this.users.enable(actor, parseId(id));
  }
}
