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
  accountDisabled: 'ACCOUNT_DISABLED',
  invitationPending: 'INVITATION_PENDING',
  notFound: 'NOT_FOUND',
  internal: 'INTERNAL',
} as const;
