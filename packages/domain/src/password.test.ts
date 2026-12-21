import { describe, expect, it } from 'vitest';
import { meetsPasswordRules, passwordRuleFailures } from './password.js';

describe('password rules', () => {
  it('requires at least 10 characters', () => {
    expect(passwordRuleFailures('abc12345')).toContain('minLength');
    expect(passwordRuleFailures('abcde12345')).not.toContain('minLength');
  });
  it('requires letters and digits', () => {
    expect(passwordRuleFailures('abcdefghijkl')).toContain('lettersAndDigits');
    expect(passwordRuleFailures('123456789012')).toContain('lettersAndDigits');
    expect(passwordRuleFailures('שלוםעולם1234')).not.toContain('lettersAndDigits');
  });
  it('rejects very long passwords', () => {
    expect(passwordRuleFailures('a1'.repeat(65))).toContain('maxLength');
  });
  it('accepts a valid password', () => {
    expect(meetsPasswordRules('Taskflow2026x')).toBe(true);
  });
});
