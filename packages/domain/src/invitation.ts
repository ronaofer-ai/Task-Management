/** Invitations (ORG-2, architecture §8): a one-time link, valid for 7 days. */
export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface InvitationState {
  expiresAt: Date;
  acceptedAt: Date | null;
  /** Set when a newer link was sent instead of this one. */
  revokedAt: Date | null;
}

export type InvitationStatus = 'valid' | 'used' | 'replaced' | 'expired';

export function invitationExpiry(now: Date): Date {
  return new Date(now.getTime() + INVITATION_TTL_MS);
}

export function invitationStatus(inv: InvitationState, now: Date): InvitationStatus {
  if (inv.acceptedAt) return 'used';
  if (inv.revokedAt) return 'replaced';
  if (inv.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'valid';
}
