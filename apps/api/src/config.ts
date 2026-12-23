import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  API_PORT: z.coerce.number().int().default(3000),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:5173'),
  BETTER_AUTH_SECRET: z.string().min(32),
  /** Sign-in attempts per minute from one address. Raised only for the E2E server, whose tests all sign in from one address. */
  SIGN_IN_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
  PWNED_CHECK: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  /** Mailpit locally and on staging, Amazon SES in production. */
  SMTP_URL: z.string().url().default('smtp://localhost:1025'),
  MAIL_FROM: z.string().default('TASKFLOW <no-reply@taskflow.local>'),
  LOG_LEVEL: z.string().default('info'),
});
export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return envSchema.parse(env);
}

export const APP_CONFIG = Symbol('APP_CONFIG');
