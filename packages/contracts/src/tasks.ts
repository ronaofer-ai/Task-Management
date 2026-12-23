import { z } from 'zod';
import {
  ACTING_ROLES,
  ALERT_LIMITS,
  ALERT_TYPES,
  NEW_TASK_STATUSES,
  PROJECT_COLORS,
  TASK_ACTIONS,
  TASK_ROLES,
  TASK_STATUSES,
} from '@taskflow/domain';

/* ---------- Tasks (TSK-1 to TSK-3, TSK-7, RACI, BRD; screens 7 and 8) ---------- */

const personSchema = z.object({ id: z.string(), name: z.string() });
const namedSchema = z.object({ id: z.string(), name: z.string() });

/** TSK-3. Null stands for the project's default. */
export const alertPointSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(ALERT_TYPES[0]), value: z.number().int().min(ALERT_LIMITS.pct.min).max(ALERT_LIMITS.pct.max) }).strict(),
  z.object({ type: z.literal(ALERT_TYPES[1]), value: z.number().int().min(ALERT_LIMITS.hours.min).max(ALERT_LIMITS.hours.max) }).strict(),
]);
export type AlertPoint = z.infer<typeof alertPointSchema>;

const cardFields = {
  id: z.string(),
  /** The readable id, such as CP-103. */
  key: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  /** YYYY-MM-DD */
  dueDate: z.string(),
  overdue: z.boolean(),
  completedAt: z.string().nullable(),
  owner: personSchema,
  assignees: z.array(personSchema),
  milestone: namedSchema.nullable(),
};

/** One card on the board (BRD-2). */
export const taskCardSchema = z.object(cardFields);
export type TaskCard = z.infer<typeof taskCardSchema>;

/** Every task the user may see in the project, oldest first; the screen sorts them into columns. */
export const boardSchema = z.object({ tasks: z.array(taskCardSchema) });
export type Board = z.infer<typeof boardSchema>;

export const taskSchema = z.object({
  ...cardFields,
  description: z.string(),
  startDate: z.string(),
  watchers: z.array(personSchema),
  alert: alertPointSchema.nullable(),
  deferCount: z.number(),
  project: z.object({
    id: z.string(),
    name: z.string(),
    color: z.enum(PROJECT_COLORS),
    alertPointPct: z.number(),
    archived: z.boolean(),
    /** False for someone who may see this task but not its project. */
    canOpen: z.boolean(),
  }),
  /** The signed-in user's roles in the task. */
  myRoles: z.array(z.enum(TASK_ROLES)),
  allowedActions: z.array(z.enum(TASK_ACTIONS)),
  /** Version an edit is based on; a stale one gets 409. */
  updatedAt: z.string(),
});
export type Task = z.infer<typeof taskSchema>;

/** What the task form offers. `assignable`: project managers and members, who can be the owner or an assignee (RACI-2). */
export const taskOptionsSchema = z.object({
  people: z.array(personSchema.extend({ title: z.string().nullable(), inProject: z.boolean(), assignable: z.boolean() })),
  milestones: z.array(namedSchema),
});
export type TaskOptions = z.infer<typeof taskOptionsSchema>;
export type TaskOptionPerson = TaskOptions['people'][number];

const eventFields = {
  id: z.string(),
  actor: personSchema,
  actingRole: z.enum(ACTING_ROLES),
  createdAt: z.string(),
  reason: z.string().nullable(),
};
const change = <F extends string, V extends z.ZodType>(field: F, value: V) =>
  z.object({ ...eventFields, field: z.literal(field), before: value, after: value });

/** One entry in the task history: one changed field, or the creation (TSK-7). */
export const taskEventSchema = z.discriminatedUnion('field', [
  z.object({ ...eventFields, field: z.literal('created') }),
  change('title', z.string()),
  change('description', z.string()),
  change('startDate', z.string()),
  change('dueDate', z.string()),
  change('milestone', namedSchema.nullable()),
  change('alert', alertPointSchema.nullable()),
  change('owner', personSchema),
  change('assignees', z.array(personSchema)),
  change('watchers', z.array(personSchema)),
]);
export type TaskEvent = z.infer<typeof taskEventSchema>;

export const taskHistorySchema = z.object({ events: z.array(taskEventSchema), nextCursor: z.string().nullable() });
export type TaskHistory = z.infer<typeof taskHistorySchema>;

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 5000;
export const REASON_MAX = 500;

const idList = z.array(z.uuid()).max(100).transform((ids) => [...new Set(ids)]);
const fields = {
  title: z.string().trim().min(1).max(TASK_TITLE_MAX),
  description: z.string().trim().max(TASK_DESCRIPTION_MAX),
  startDate: z.iso.date(),
  dueDate: z.iso.date(),
  ownerId: z.uuid(),
  assigneeIds: idList,
  watcherIds: idList,
  alert: alertPointSchema.nullable(),
  milestoneId: z.uuid().nullable(),
};

/** TSK-1: title and due date are required; the owner is the creator and the start date is today unless given. */
export const createTaskSchema = z
  .object({
    title: fields.title,
    dueDate: fields.dueDate,
    status: z.enum(NEW_TASK_STATUSES).default('todo'),
    ownerId: fields.ownerId.optional(),
    startDate: fields.startDate.optional(),
    description: fields.description.default(''),
    assigneeIds: fields.assigneeIds.default([]),
    watcherIds: fields.watcherIds.default([]),
    alert: fields.alert.default(null),
    milestoneId: fields.milestoneId.default(null),
  })
  .strict();
export type CreateTaskInput = z.input<typeof createTaskSchema>;

/** Only the fields to change. A new due date needs a reason. */
export const updateTaskSchema = z
  .object({ ...z.object(fields).partial().shape, reason: z.string().trim().min(1).max(REASON_MAX).optional(), updatedAt: z.string() })
  .strict();
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;
