/**
 * Temporary account lock after repeated failed sign-ins
 * (requirements: "נעילה זמנית אחרי 5 ניסיונות כושלים"; architecture §8: 15 minutes).
 */
export const MAX_FAILED_SIGN_INS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface LockoutState {
  failedSignIns: number;
  lockedUntil: Date | null;
}

export function isLocked(state: LockoutState, now: Date): boolean {
  return state.lockedUntil !== null && state.lockedUntil.getTime() > now.getTime();
}

/** Minutes left on the lock, rounded up; 0 when not locked. */
export function lockMinutesLeft(state: LockoutState, now: Date): number {
  if (!isLocked(state, now)) return 0;
  return Math.ceil((state.lockedUntil!.getTime() - now.getTime()) / 60000);
}

/** Seconds left on the lock, rounded up; 0 when not locked. Drives the countdown on the sign-in screen (CHG-1). */
export function lockSecondsLeft(state: LockoutState, now: Date): number {
  if (!isLocked(state, now)) return 0;
  return Math.ceil((state.lockedUntil!.getTime() - now.getTime()) / 1000);
}

/** State after a failed attempt. An expired lock starts a fresh count. */
export function afterFailedSignIn(state: LockoutState, now: Date): LockoutState {
  const expired = state.lockedUntil !== null && state.lockedUntil.getTime() <= now.getTime();
  const failed = (expired ? 0 : state.failedSignIns) + 1;
  if (failed >= MAX_FAILED_SIGN_INS) {
    return { failedSignIns: failed, lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS) };
  }
  return { failedSignIns: failed, lockedUntil: expired ? null : state.lockedUntil };
}

export function afterSuccessfulSignIn(): LockoutState {
  return { failedSignIns: 0, lockedUntil: null };
}
