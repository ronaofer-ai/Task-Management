import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import {
  addProjectTeamSchema,
  createMilestoneSchema,
  createProjectSchema,
  setProjectMemberSchema,
  updateProjectSchema,
  type Project,
  type ProjectCandidates,
  type ProjectList,
} from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { parseId } from '../common/id-param.js';
import { ProjectsService } from './projects.service.js';

/**
 * Projects (screens 6, 7 and 9). Permissions depend on the role in the project, so the service
 * checks them once the project is loaded, before it reads the request body.
 */
@Controller('projects')
@UseGuards(SessionGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() actor: User): Promise<ProjectList> {
    return this.projects.list(actor);
  }

  @Post()
  create(@CurrentUser() actor: User, @Body() body: unknown): Promise<Project> {
    return this.projects.create(actor, createProjectSchema, body);
  }

  @Get(':id')
  get(@CurrentUser() actor: User, @Param('id') id: string): Promise<Project> {
    return this.projects.get(actor, parseId(id));
  }

  @Patch(':id')
  update(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Project> {
    return this.projects.update(actor, parseId(id), updateProjectSchema, body);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser() actor: User, @Param('id') id: string): Promise<Project> {
    return this.projects.setArchived(actor, parseId(id), true);
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@CurrentUser() actor: User, @Param('id') id: string): Promise<Project> {
    return this.projects.setArchived(actor, parseId(id), false);
  }

  @Get(':id/candidates')
  candidates(@CurrentUser() actor: User, @Param('id') id: string): Promise<ProjectCandidates> {
    return this.projects.candidates(actor, parseId(id));
  }

  /** Adds a user to the project, or changes the role of someone already in it. */
  @Put(':id/members/:userId')
  setMember(@CurrentUser() actor: User, @Param('id') id: string, @Param('userId') userId: string, @Body() body: unknown): Promise<Project> {
    return this.projects.setMember(actor, parseId(id), parseId(userId), setProjectMemberSchema, body);
  }

  @Delete(':id/members/:userId')
  removeMember(@CurrentUser() actor: User, @Param('id') id: string, @Param('userId') userId: string): Promise<Project> {
    return this.projects.removeMember(actor, parseId(id), parseId(userId));
  }

  @Post(':id/teams')
  @HttpCode(200)
  addTeam(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Project> {
    return this.projects.addTeam(actor, parseId(id), addProjectTeamSchema, body);
  }

  @Post(':id/milestones')
  addMilestone(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Project> {
    return this.projects.addMilestone(actor, parseId(id), createMilestoneSchema, body);
  }

  @Delete(':id/milestones/:milestoneId')
  deleteMilestone(@CurrentUser() actor: User, @Param('id') id: string, @Param('milestoneId') milestoneId: string): Promise<Project> {
    return this.projects.deleteMilestone(actor, parseId(id), parseId(milestoneId));
  }
}
