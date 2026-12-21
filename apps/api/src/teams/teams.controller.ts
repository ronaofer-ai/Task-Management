import { Body, Controller, Delete, Get, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { setTeamLeadSchema, teamNameSchema, type Team } from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { parseId } from '../common/id-param.js';
import { validate } from '../common/validate.js';
import { PolicyService } from '../policy/policy.service.js';
import { TeamsService } from './teams.service.js';

/** Screen 13, teams tab. System admins only. */
@Controller('teams')
@UseGuards(SessionGuard)
export class TeamsController {
  constructor(
    private readonly teams: TeamsService,
    private readonly policy: PolicyService,
  ) {}

  private check(actor: User) {
    this.policy.assert(actor, 'org.manageTeams', { type: 'org' });
  }

  @Get()
  list(@CurrentUser() actor: User): Promise<Team[]> {
    this.check(actor);
    return this.teams.list(actor);
  }

  @Post()
  create(@CurrentUser() actor: User, @Body() body: unknown): Promise<Team> {
    this.check(actor);
    return this.teams.create(actor, validate(teamNameSchema, body).name);
  }

  @Patch(':id')
  rename(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Team> {
    this.check(actor);
    return this.teams.rename(actor, parseId(id), validate(teamNameSchema, body).name);
  }

  @Put(':id/members/:userId')
  addMember(@CurrentUser() actor: User, @Param('id') id: string, @Param('userId') userId: string): Promise<Team> {
    this.check(actor);
    return this.teams.addMember(actor, parseId(id), parseId(userId));
  }

  @Delete(':id/members/:userId')
  removeMember(@CurrentUser() actor: User, @Param('id') id: string, @Param('userId') userId: string): Promise<Team> {
    this.check(actor);
    return this.teams.removeMember(actor, parseId(id), parseId(userId));
  }

  @Put(':id/lead')
  setLead(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Team> {
    this.check(actor);
    return this.teams.setLead(actor, parseId(id), validate(setTeamLeadSchema, body).userId);
  }
}
