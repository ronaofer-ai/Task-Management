import { describe, expect, it } from 'vitest';
import { en, he } from './index.js';

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}
function values(o: object): string[] {
  return Object.values(o).flatMap((v) => (v && typeof v === 'object' ? values(v) : [String(v)]));
}

describe('translations', () => {
  it('have the same keys in Hebrew and English', () => {
    expect(keys(en).sort()).toEqual(keys(he).sort());
  });
  it('have no empty strings', () => {
    for (const v of [...values(he), ...values(en)]) expect(v.trim()).not.toBe('');
  });
  it('use no exclamation marks (writing rules)', () => {
    for (const v of [...values(he), ...values(en)]) expect(v).not.toContain('!');
  });
});
