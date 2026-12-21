/**
 * Password policy (requirements doc, PRD non-functional "security", architecture §8):
 * at least 10 characters, a mix of letters and numbers (prototype screen 3),
 * and not on a breached-password list. The breached check needs I/O, so it runs
 * in the API; this module holds only the pure rules.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordRule = 'minLength' | 'lettersAndDigits' | 'maxLength';

export function passwordRuleFailures(password: string): PasswordRule[] {
  const failures: PasswordRule[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) failures.push('minLength');
  if (password.length > PASSWORD_MAX_LENGTH) failures.push('maxLength');
  if (!(/[A-Za-z\u0590-\u05FF]/.test(password) && /\d/.test(password))) failures.push('lettersAndDigits');
  return failures;
}

export function meetsPasswordRules(password: string): boolean {
  return passwordRuleFailures(password).length === 0;
}
