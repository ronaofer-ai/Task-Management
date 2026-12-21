import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AUTH, type Auth } from './auth/auth.js';
import { SessionController } from './auth/session.controller.js';
import { SessionGuard } from './auth/session.guard.js';
import { ErrorFilter } from './common/error.filter.js';
import { APP_CONFIG, type AppConfig } from './config.js';
import { HealthController } from './health.controller.js';
import { MeController } from './me/me.controller.js';
import { MeService } from './me/me.service.js';
import { PolicyService } from './policy/policy.service.js';
import { PRISMA, type PrismaClient } from './prisma.js';

@Module({})
export class AppModule {
  static register(deps: { config: AppConfig; prisma: PrismaClient; auth: Auth }): DynamicModule {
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
      controllers: [HealthController, SessionController, MeController],
      providers: [
        { provide: APP_CONFIG, useValue: deps.config },
        { provide: PRISMA, useValue: deps.prisma },
        { provide: AUTH, useValue: deps.auth },
        { provide: APP_FILTER, useClass: ErrorFilter },
        PolicyService,
        MeService,
        SessionGuard,
      ],
    };
  }
}
