import { z } from 'zod';
import {
  ALERT_POINT,
  PROJECT_ACTIONS,
  PROJECT_COLORS,
  PROJECT_LIST_ACTIONS,
  PROJECT_ROLES,
  PROJECT_VISIBILITIES,
  STUCK_THRESHOLD,
  USER_STATUSES,
} from '@taskflow/domain';

/* ---------- Projects (PRJ-1 to PRJ-7, screens 6, 7 and 9) ---------- */

export const projectRoleSchema = z.enum(PROJECT_ROLES);
const visibilitySchema = z.enum(PROJECT_VISIBILITIES);
const personSchema = z.object({ id: z.string(), name: z.string() });

export const milestoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** YYYY-MM-DD */
  dueDate: z.string(),
  tasksDone: z.number(),
  tasksTotal: z.number(),
});
export type Milestone = z.infer<typeof milestoneSchema>;

const summaryFields = {
  id: z.string(),
  key: z.string(),
  name: z.string(),
  description: z.string(),
  color: z.enum(PROJECT_COLORS),
  visibility: visibilitySchema,
  archived: z.boolean(),
  /** The signed-in user's role; null when they are not in the project. */
  myRole: projectRoleSchema.nullable(),
  managers: z.array(personSchema),
  tasksDone: z.number(),
  tasksTotal: z.number(),
  nextMilestone: milestoneSchema.nullable(),
  allowedActions: z.array(z.enum(PROJECT_ACTIONS)),
};

/** One card on the project list. */
export const projectSummarySchema = z.object({ ...summaryFields, people: z.array(personSchema) });
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const projectListSchema = z.object({
  projects: z.array(projectSummarySchema),
  allowedActions: z.array(z.enum(PROJECT_LIST_ACTIONS)),
});
export type ProjectList = z.infer<typeof projectListSchema>;

export const projectMemberSchema = personSchema.extend({
  title: z.string().nullable(),
  status: z.enum(USER_STATUSES),
  role: projectRoleSchema,
});
export type ProjectMember = z.infer<typeof projectMemberSchema>;

export const projectSchema = z.object({
  ...summaryFields,
  members: z.array(projectMemberSchema),
  milestones: z.array(milestoneSchema),
  stuckThresholdDays: z.number(),
  alertPointPct: z.number(),
  /** Version an edit is based on; a stale one gets 409. */
  updatedAt: z.string(),
});
export type Project = z.infer<typeof projectSchema>;

/** Users and teams a manager can add. The full user list stays with system admins. */
export const projectCandidatesSchema = z.object({
  users: z.array(personSchema.extend({ title: z.string().nullable() })),
  teams: z.array(personSchema.extend({ membersCount: z.number() })),
});
export type ProjectCandidates = z.infer<typeof projectCandidatesSchema>;

const nameSchema = z.string().trim().min(3).max(120);
const descriptionSchema = z.string().trim().max(1000);

export const createProjectSchema = z
  .object({
    name: nameSchema,
    /** The readable prefix of task ids, such as CP in CP-103. */
    key: z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}$/),
    description: descriptionSchema.default(''),
    visibility: visibilitySchema.default('private'),
  })
  .strict();
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema,
    visibility: visibilitySchema,
    stuckThresholdDays: z.number().int().min(STUCK_THRESHOLD.min).max(STUCK_THRESHOLD.max),
    alertPointPct: z.number().int().min(ALERT_POINT.min).max(ALERT_POINT.max),
    updatedAt: z.string(),
  })
  .strict();
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const setProjectMemberSchema = z.object({ role: projectRoleSchema }).strict();
/** `details` of MEMBER_HAS_TASKS: the open tasks to hand over before the person can leave the project (CHG-4). */
export const memberTasksSchema = z.object({ tasks: z.array(z.object({ id: z.string(), key: z.string(), title: z.string() })) });
export const addProjectTeamSchema = z.object({ teamId: z.string().uuid() }).strict();

export const createMilestoneSchema = z.object({ name: z.string().trim().min(1).max(120), dueDate: z.iso.date() }).strict();
export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
