import type { Prisma } from '@taskflow/db';
import type { ActingRole } from '@taskflow/domain';

export type HistoryType =
  | 'user.invited'
  | 'user.invitation_resent'
  | 'user.joined'
  | 'user.role_changed'
  | 'user.disabled'
  | 'user.enabled'
  | 'team.created'
  | 'team.renamed'
  | 'team.member_added'
  | 'team.member_removed'
  | 'team.lead_changed'
  | 'org.settings_changed'
  | 'project.created'
  | 'project.settings_changed'
  | 'project.archived'
  | 'project.restored'
  | 'project.member_added'
  | 'project.member_role_changed'
  | 'project.member_removed'
  | 'project.milestone_added'
  | 'project.milestone_deleted'
  | 'task.created'
  | 'task.updated';

interface Entry {
  orgId: string;
  actorId: string;
  entityType: 'user' | 'team' | 'org' | 'project' | 'task';
  entityId: string;
  type: HistoryType;
  /** On task events: the role the actor used (TSK-7). */
  actingRole?: ActingRole;
  reason?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

/** Appends to the change log. Takes the transaction, so the change and its record are saved together. */
export async function recordHistory(tx: Prisma.TransactionClient, entry: Entry): Promise<void> {
  await tx.historyEvent.create({ data: entry });
}
