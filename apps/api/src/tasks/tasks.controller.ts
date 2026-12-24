import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  createTaskSchema,
  updateTaskSchema,
  type Board,
  type Task,
  type TaskHistory,
  type TaskOptions,
} from '@taskflow/contracts';
import type { User } from '@taskflow/db';
import { CurrentUser } from '../auth/current-user.js';
import { SessionGuard } from '../auth/session.guard.js';
import { parseId } from '../common/id-param.js';
import { TasksService } from './tasks.service.js';

/** The board and the task drawer (screens 7 and 8). Permissions are checked in the service, as for projects. */
@Controller()
@UseGuards(SessionGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get('projects/:id/board')
  board(@CurrentUser() actor: User, @Param('id') id: string): Promise<Board> {
    return this.tasks.board(actor, parseId(id));
  }

  @Post('projects/:id/tasks')
  create(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Task> {
    return this.tasks.create(actor, parseId(id), createTaskSchema, body);
  }

  /** People and milestones to choose from when creating a task. */
  @Get('projects/:id/task-options')
  optionsForNew(@CurrentUser() actor: User, @Param('id') id: string): Promise<TaskOptions> {
    return this.tasks.optionsForNew(actor, parseId(id));
  }

  @Get('tasks/:id')
  get(@CurrentUser() actor: User, @Param('id') id: string): Promise<Task> {
    return this.tasks.get(actor, parseId(id));
  }

  @Patch('tasks/:id')
  update(@CurrentUser() actor: User, @Param('id') id: string, @Body() body: unknown): Promise<Task> {
    return this.tasks.update(actor, parseId(id), updateTaskSchema, body);
  }

  @Get('tasks/:id/options')
  options(@CurrentUser() actor: User, @Param('id') id: string): Promise<TaskOptions> {
    return this.tasks.options(actor, parseId(id));
  }

  /** Newest first, a page at a time. */
  @Get('tasks/:id/history')
  history(@CurrentUser() actor: User, @Param('id') id: string, @Query('cursor') cursor?: string): Promise<TaskHistory> {
    return this.tasks.history(actor, parseId(id), cursor === undefined ? undefined : parseId(cursor));
  }
}
