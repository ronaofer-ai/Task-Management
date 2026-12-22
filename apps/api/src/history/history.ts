import type { Prisma } from '@taskflow/db';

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
  | 'org.settings_changed';

interface Entry {
  orgId: string;
  actorId: string;
  entityType: 'user' | 'team' | 'org';
  entityId: string;
  type: HistoryType;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

/** Appends to the change log. Takes the transaction, so the change and its record are saved together. */
export async function recordHistory(tx: Prisma.TransactionClient, entry: Entry): Promise<void> {
  await tx.historyEvent.create({ data: entry });
}
