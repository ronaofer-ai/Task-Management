import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { haveIBeenPwned } from 'better-auth/plugins';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@taskflow/domain';
import { hashPassword, verifyPassword, type PrismaClient } from '@taskflow/db';
import type { AppConfig } from '../config.js';

export const AUTH_BASE_PATH = '/api/v1/auth';
const DAY_SECONDS = 24 * 60 * 60;

/**
 * Better Auth runs inside the API and keeps its data in our Postgres (architecture §8).
 * Milestone 1: email and password only, closed registration, cookie session.
 */
export function createAuth(prisma: PrismaClient, config: AppConfig) {
  const secure = config.NODE_ENV === 'production';
  return betterAuth({
    appName: 'TASKFLOW',
    baseURL: config.BETTER_AUTH_URL,
    basePath: AUTH_BASE_PATH,
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: [config.WEB_ORIGIN],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      password: {
        hash: hashPassword,
        verify: ({ hash, password }) => verifyPassword(hash, password),
      },
    },
    session: {
      expiresIn: 7 * DAY_SECONDS,
      updateAge: DAY_SECONDS,
    },
    rateLimit: { enabled: true, window: 60, max: 30 },
    advanced: {
      cookiePrefix: 'taskflow',
      useSecureCookies: secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure },
      database: { generateId: 'uuid' },
    },
    plugins: config.PWNED_CHECK ? [haveIBeenPwned()] : [],
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export const AUTH = Symbol('AUTH');
