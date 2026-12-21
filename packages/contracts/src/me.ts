import { z } from 'zod';
import { LOCALES, ORG_ACTIONS, PROFILE_ACTIONS, SYSTEM_ROLES } from '@taskflow/domain';

export const localeSchema = z.enum(LOCALES);

export const meSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  title: z.string().nullable(),
  systemRole: z.enum(SYSTEM_ROLES),
  locale: localeSchema,
  org: z.object({ id: z.string(), name: z.string() }),
  allowedActions: z.array(z.enum([...PROFILE_ACTIONS, ...ORG_ACTIONS])),
});
export type Me = z.infer<typeof meSchema>;

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    locale: localeSchema.optional(),
  })
  .strict()
  .refine((v) => v.name !== undefined || v.locale !== undefined, { message: 'empty update' });
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
