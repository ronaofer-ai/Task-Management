import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { updateOrgSettingsSchema, type OrgSettings } from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { validate } from '../common/validate.js';
import { PolicyService } from '../policy/policy.service.js';
import { OrgService } from './org.service.js';

/** Screen 14 – organization settings. System admins only. */
@Controller('org/settings')
@UseGuards(SessionGuard)
export class OrgController {
  constructor(
    private readonly org: OrgService,
    private readonly policy: PolicyService,
  ) {}

  @Get()
  get(@CurrentUser() actor: User): Promise<OrgSettings> {
    this.policy.assert(actor, 'org.manageSettings', { type: 'org' });
    return this.org.get(actor);
  }

  @Put()
  update(@CurrentUser() actor: User, @Body() body: unknown): Promise<OrgSettings> {
    this.policy.assert(actor, 'org.manageSettings', { type: 'org' });
    return this.org.update(actor, validate(updateOrgSettingsSchema, body));
  }
}
