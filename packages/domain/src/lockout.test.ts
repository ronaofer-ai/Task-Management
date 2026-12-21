import { describe, expect, it } from 'vitest';
import {
  LOCK_DURATION_MS,
  MAX_FAILED_SIGN_INS,
  afterFailedSignIn,
  afterSuccessfulSignIn,
  isLocked,
  lockMinutesLeft,
  lockSecondsLeft,
  type LockoutState,
} from './lockout.js';

const now = new Date('2026-12-21T10:00:00Z');
const fresh: LockoutState = { failedSignIns: 0, lockedUntil: null };

function failTimes(n: number, at = now): LockoutState {
  let s = fresh;
  for (let i = 0; i < n; i++) s = afterFailedSignIn(s, at);
  return s;
}

describe('sign-in lockout', () => {
  it('does not lock before the fifth failure', () => {
    const s = failTimes(MAX_FAILED_SIGN_INS - 1);
    expect(s.failedSignIns).toBe(4);
    expect(isLocked(s, now)).toBe(false);
  });
  it('locks for 15 minutes on the fifth failure', () => {
    const s = failTimes(MAX_FAILED_SIGN_INS);
    expect(isLocked(s, now)).toBe(true);
    expect(s.lockedUntil!.getTime() - now.getTime()).toBe(LOCK_DURATION_MS);
    expect(lockMinutesLeft(s, now)).toBe(15);
  });
  it('unlocks once the lock expires and starts counting again', () => {
    const s = failTimes(MAX_FAILED_SIGN_INS);
    const later = new Date(now.getTime() + LOCK_DURATION_MS + 1000);
    expect(isLocked(s, later)).toBe(false);
    const next = afterFailedSignIn(s, later);
    expect(next.failedSignIns).toBe(1);
    expect(next.lockedUntil).toBeNull();
  });
  it('resets after a successful sign-in', () => {
    expect(afterSuccessfulSignIn()).toEqual(fresh);
  });
  it('reports no minutes left when not locked', () => {
    expect(lockMinutesLeft(fresh, now)).toBe(0);
  });
  it('reports the seconds left for the countdown, rounded up', () => {
    const s = failTimes(MAX_FAILED_SIGN_INS);
    expect(lockSecondsLeft(s, now)).toBe(15 * 60);
    expect(lockSecondsLeft(s, new Date(now.getTime() + 60_500))).toBe(14 * 60);
    expect(lockSecondsLeft(s, new Date(now.getTime() + LOCK_DURATION_MS))).toBe(0);
    expect(lockSecondsLeft(fresh, now)).toBe(0);
  });
});
