import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rate-limiter.js';

describe('RateLimiter', () => {
  it('allows up to max requests per window, then blocks until the window resets', () => {
    const rl = new RateLimiter(2, 1000);
    expect(rl.take('ip', 0)).toBe(true);
    expect(rl.take('ip', 10)).toBe(true);
    expect(rl.take('ip', 20)).toBe(false);
    expect(rl.take('other', 20)).toBe(true);
    expect(rl.take('ip', 1001)).toBe(true);
  });
});
