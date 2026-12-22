import { z } from 'zod';
import { TIMEZONES, USER_ACTIONS, USER_STATUSES } from '@taskflow/domain';
import { localeSchema } from './me.js';

/* ---------- Users and invitations (screens 2 and 13) ---------- */

const emailSchema = z.string().trim().toLowerCase().email().max(254);
const fullNameSchema = z.string().trim().min(2).max(120);
/** Guests are invited in phase 2 (GST), so only these two roles can be given here. */
export const assignableRoleSchema = z.enum(['user', 'admin']);
export type AssignableRole = z.infer<typeof assignableRoleSchema>;

export const adminUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  title: z.string().nullable(),
  systemRole: assignableRoleSchema,
  status: z.enum(USER_STATUSES),
  invitedAt: z.string(),
  teams: z.array(z.object({ id: z.string(), name: z.string(), isLead: z.boolean() })),
  allowedActions: z.array(z.enum(USER_ACTIONS)),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const inviteUserSchema = z
  .object({
    email: emailSchema,
    name: z.union([z.literal('').transform(() => undefined), fullNameSchema]).optional(),
    systemRole: assignableRoleSchema.default('user'),
    teamId: z.string().uuid().optional(),
  })
  .strict();
export type InviteUserInput = z.input<typeof inviteUserSchema>;

export const changeRoleSchema = z.object({ systemRole: assignableRoleSchema }).strict();

/** The token travels in the request body, never in a URL that could reach a log. */
export const invitationTokenSchema = z.object({ token: z.string().min(20).max(200) }).strict();

export const invitationInfoSchema = z.object({
  email: z.string(),
  name: z.string(),
  orgName: z.string(),
  inviterName: z.string(),
  teamName: z.string().nullable(),
});
export type InvitationInfo = z.infer<typeof invitationInfoSchema>;

export const acceptInvitationSchema = z
  .object({
    token: z.string().min(20).max(200),
    name: fullNameSchema,
    password: z.string().min(1).max(128),
    locale: localeSchema,
  })
  .strict();
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;

/* ---------- Teams (ORG-3, ORG-7) ---------- */

export const teamSchema = z.object({
  id: z.string(),
  name: z.string(),
  members: z.array(
    z.object({ id: z.string(), name: z.string(), title: z.string().nullable(), status: z.enum(USER_STATUSES), isLead: z.boolean() }),
  ),
});
export type Team = z.infer<typeof teamSchema>;

export const teamNameSchema = z.object({ name: z.string().trim().min(1).max(80) }).strict();
export const setTeamLeadSchema = z.object({ userId: z.string().uuid().nullable() }).strict();

/* ---------- Organization settings (screen 14) ---------- */

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const holidaySchema = z.object({
  date: z.iso.date(),
  nameHe: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
});

const settingsFields = {
  name: z.string().trim().min(1).max(120),
  timezone: z.enum(TIMEZONES),
  workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  workHours: z.object({ start: timeSchema, end: timeSchema }),
  holidays: z.array(holidaySchema).max(500),
  /** Version the edit is based on; a stale one gets 409. */
  updatedAt: z.string(),
};
export const orgSettingsSchema = z.object(settingsFields);
export type OrgSettings = z.infer<typeof orgSettingsSchema>;

const unique = (values: unknown[]) => new Set(values).size === values.length;
export const updateOrgSettingsSchema = z
  .object(settingsFields)
  .strict()
  .refine((v) => v.workHours.start < v.workHours.end, { path: ['workHours'], message: 'end must be after start' })
  .refine((v) => unique(v.workDays), { path: ['workDays'], message: 'duplicate day' })
  .refine((v) => unique(v.holidays.map((h) => h.date)), { path: ['holidays'], message: 'duplicate date' });
