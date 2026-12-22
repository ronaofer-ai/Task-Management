import { describe, expect, it } from 'vitest';
import { invitationExpiry, invitationStatus } from './invitation.js';

const sent = new Date('2026-12-21T10:00:00Z');
const fresh = { expiresAt: invitationExpiry(sent), acceptedAt: null, revokedAt: null };

describe('invitation link', () => {
  it('is valid for exactly 7 days', () => {
    expect(fresh.expiresAt.toISOString()).toBe('2026-12-28T10:00:00.000Z');
    expect(invitationStatus(fresh, new Date('2026-12-28T09:59:59Z'))).toBe('valid');
    expect(invitationStatus(fresh, new Date('2026-12-28T10:00:00Z'))).toBe('expired');
  });
  it('works once', () => {
    expect(invitationStatus({ ...fresh, acceptedAt: sent }, sent)).toBe('used');
  });
  it('stops working when a newer link was sent', () => {
    expect(invitationStatus({ ...fresh, revokedAt: sent }, sent)).toBe('replaced');
  });
});
