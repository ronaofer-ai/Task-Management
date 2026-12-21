import { describe, expect, it } from 'vitest';
import { israeliHolidays, mergeHolidays } from './calendar.js';

const dates = (year: number) => israeliHolidays(year).map((h) => h.date);

describe('Israeli holidays', () => {
  it('matches the prototype list for 2026', () => {
    expect(dates(2026)).toEqual([
      '2026-04-02', '2026-04-08', '2026-04-22', '2026-05-22', '2026-09-12',
      '2026-09-13', '2026-09-21', '2026-09-26', '2026-10-03',
    ]);
  });
  it('is complete for 2027, including the days missing from the prototype', () => {
    expect(dates(2027)).toEqual([
      '2027-04-22', '2027-04-28', '2027-05-12', '2027-06-11', '2027-10-02',
      '2027-10-03', '2027-10-11', '2027-10-16', '2027-10-23',
    ]);
  });
  it('moves Independence Day away from Shabbat', () => {
    const independence = (y: number) => israeliHolidays(y).find((h) => h.nameEn === 'Independence Day')?.date;
    expect(independence(2024)).toBe('2024-05-14'); // 5 Iyar on Monday
    expect(independence(2025)).toBe('2025-05-01'); // 5 Iyar on Saturday
    expect(independence(2028)).toBe('2028-05-02'); // 5 Iyar on Monday
  });
  it('adds only missing dates and keeps existing entries', () => {
    const own = { date: '2026-09-21', nameHe: 'שם שלנו', nameEn: 'Our name' };
    const merged = mergeHolidays([own], israeliHolidays(2026));
    expect(merged).toHaveLength(9);
    expect(merged).toContainEqual(own);
    expect(mergeHolidays(merged, israeliHolidays(2026))).toEqual(merged);
  });
});
