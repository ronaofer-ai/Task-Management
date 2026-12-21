import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import { toNodeHandler } from 'better-auth/node';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { AUTH_BASE_PATH, createAuth } from './auth/auth.js';
import type { AppConfig } from './config.js';
import { createMailer, type Mailer } from './mail/mailer.js';
import { createPrismaClient } from './prisma.js';

/** Builds the API. Better Auth is mounted before Nest's body parser, as it reads the raw body. */
export async function createApp(config: AppConfig, mailer: Mailer = createMailer(config)) {
  const prisma = createPrismaClient(config.DATABASE_URL);
  const auth = createAuth(prisma, config);
  const server = express();
  server.disable('x-powered-by');
  server.set('trust proxy', 1);
  // Sign-in goes through POST /api/v1/session, which enforces the lockout and user status.
  server.all(`${AUTH_BASE_PATH}/sign-in/email`, (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Not found', messageKey: 'errors.notFound' });
  });
  server.all(`${AUTH_BASE_PATH}/*splat`, toNodeHandler(auth));

  const app = await NestFactory.create(AppModule.register({ config, prisma, auth, mailer }), new ExpressAdapter(server), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  return { app, prisma };
}
