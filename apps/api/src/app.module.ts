import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AUTH, type Auth } from './auth/auth.js';
import { BreachedPasswordService } from './auth/breached-password.js';
import { SessionController } from './auth/session.controller.js';
import { SessionGuard } from './auth/session.guard.js';
import { ErrorFilter } from './common/error.filter.js';
import { APP_CONFIG, type AppConfig } from './config.js';
import { HealthController } from './health.controller.js';
import { InvitationsController } from './invitations/invitations.controller.js';
import { InvitationsService } from './invitations/invitations.service.js';
import { MAILER, type Mailer } from './mail/mailer.js';
import { MeController } from './me/me.controller.js';
import { MeService } from './me/me.service.js';
import { OrgController } from './org/org.controller.js';
import { OrgService } from './org/org.service.js';
import { PolicyService } from './policy/policy.service.js';
import { PRISMA, type PrismaClient } from './prisma.js';
import { ProjectsController } from './projects/projects.controller.js';
import { ProjectsService } from './projects/projects.service.js';
import { TasksController } from './tasks/tasks.controller.js';
import { TasksService } from './tasks/tasks.service.js';
import { TeamsController } from './teams/teams.controller.js';
import { TeamsService } from './teams/teams.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';

@Module({})
export class AppModule {
  static register(deps: { config: AppConfig; prisma: PrismaClient; auth: Auth; mailer: Mailer }): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            level: deps.config.NODE_ENV === 'test' ? 'silent' : deps.config.LOG_LEVEL,
            redact: ['req.headers.cookie', 'res.headers["set-cookie"]'],
            customProps: (req) => ({ userId: (req as { user?: { id: string } }).user?.id }),
          },
        }),
      ],
      controllers: [HealthController, SessionController, MeController, InvitationsController, UsersController, TeamsController, OrgController, ProjectsController, TasksController],
      providers: [
        { provide: APP_CONFIG, useValue: deps.config },
        { provide: PRISMA, useValue: deps.prisma },
        { provide: AUTH, useValue: deps.auth },
        { provide: MAILER, useValue: deps.mailer },
        { provide: APP_FILTER, useClass: ErrorFilter },
        PolicyService,
        MeService,
        SessionGuard,
        BreachedPasswordService,
        InvitationsService,
        UsersService,
        TeamsService,
        OrgService,
        ProjectsService,
        TasksService,
      ],
    };
  }
}
