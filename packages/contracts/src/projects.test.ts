import { describe, expect, it } from 'vitest';
import { createMilestoneSchema, createProjectSchema, updateProjectSchema } from './projects.js';

describe('project input', () => {
  it('normalizes the key and defaults to a private project', () => {
    expect(createProjectSchema.parse({ name: ' Portal ', key: 'cp' })).toEqual({ name: 'Portal', key: 'CP', description: '', visibility: 'private' });
  });
  it('accepts 2 to 4 Latin letters as a key', () => {
    for (const key of ['A', 'ABCDE', 'C1', 'אב']) expect(createProjectSchema.safeParse({ name: 'Portal', key }).success).toBe(false);
  });
  it('limits the risk settings', () => {
    const valid = { name: 'Portal', description: '', visibility: 'org', stuckThresholdDays: 5, alertPointPct: 80, updatedAt: 'x' };
    expect(updateProjectSchema.safeParse(valid).success).toBe(true);
    for (const bad of [{ stuckThresholdDays: 0 }, { stuckThresholdDays: 31 }, { alertPointPct: 9 }, { alertPointPct: 101 }]) {
      expect(updateProjectSchema.safeParse({ ...valid, ...bad }).success).toBe(false);
    }
  });
  it('needs a real date for a milestone', () => {
    expect(createMilestoneSchema.safeParse({ name: 'Beta', dueDate: '2027-02-30' }).success).toBe(false);
  });
});
