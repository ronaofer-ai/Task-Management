import { z } from 'zod';

/** Uniform API error body (architecture §5.4). `messageKey` lets the client show the message in the user's language. */
export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  messageKey: z.string(),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const ERROR_CODES = {
  unauthenticated: 'UNAUTHENTICATED',
  forbidden: 'FORBIDDEN',
  validation: 'VALIDATION_FAILED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  accountNotFound: 'ACCOUNT_NOT_FOUND',
  accountDisabled: 'ACCOUNT_DISABLED',
  invitationPending: 'INVITATION_PENDING',
  invitationInvalid: 'INVITATION_INVALID',
  invitationExpired: 'INVITATION_EXPIRED',
  invitationUsed: 'INVITATION_USED',
  weakPassword: 'WEAK_PASSWORD',
  breachedPassword: 'BREACHED_PASSWORD',
  emailTaken: 'EMAIL_TAKEN',
  mailFailed: 'MAIL_FAILED',
  notTeamMember: 'NOT_TEAM_MEMBER',
  projectKeyTaken: 'PROJECT_KEY_TAKEN',
  lastManager: 'LAST_MANAGER',
  memberHasTasks: 'MEMBER_HAS_TASKS',
  conflict: 'CONFLICT',
  notFound: 'NOT_FOUND',
  internal: 'INTERNAL',
} as const;
