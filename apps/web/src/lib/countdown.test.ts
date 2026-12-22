import { describe, expect, it } from 'vitest';
import { formatCountdown } from './countdown';

describe('lock countdown format', () => {
  it('shows minutes and seconds', () => {
    expect(formatCountdown(900)).toBe('15:00');
    expect(formatCountdown(899)).toBe('14:59');
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(3)).toBe('00:03');
  });
  it('never goes below zero', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-4)).toBe('00:00');
  });
});
