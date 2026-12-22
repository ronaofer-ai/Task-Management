/** Working calendar of the organization (PRD "ימי ושעות עבודה", screen 14). */

/** 0 = Sunday … 6 = Saturday. */
export const DEFAULT_WORK_DAYS: readonly number[] = [0, 1, 2, 3, 4];
export const DEFAULT_WORK_HOURS = { start: '08:00', end: '18:00' } as const;
export const DEFAULT_TIMEZONE = 'Asia/Jerusalem';
/** Time zones offered on the settings screen (prototype). */
export const TIMEZONES = ['Asia/Jerusalem', 'Europe/London', 'America/New_York', 'UTC'] as const;

export interface HolidayEntry {
  /** YYYY-MM-DD */
  date: string;
  nameHe: string;
  nameEn: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const hebrewDate = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', timeZone: 'UTC' });

const FIXED: Record<string, { he: string; en: string }> = {
  '15 Nisan': { he: 'פסח', en: 'Passover' },
  '21 Nisan': { he: 'שביעי של פסח', en: 'Passover (7th day)' },
  '6 Sivan': { he: 'שבועות', en: 'Shavuot' },
  '1 Tishri': { he: 'ראש השנה', en: 'Rosh Hashanah' },
  '2 Tishri': { he: 'ראש השנה (יום ב׳)', en: 'Rosh Hashanah (day 2)' },
  '10 Tishri': { he: 'יום כיפור', en: 'Yom Kippur' },
  '15 Tishri': { he: 'סוכות', en: 'Sukkot' },
  '22 Tishri': { he: 'שמחת תורה', en: 'Simchat Torah' },
};

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Independence Day is 5 Iyar, moved so that it and Memorial Day stay clear of Shabbat. */
function independenceDay(fifthOfIyar: number): number {
  const weekday = new Date(fifthOfIyar).getUTCDay();
  if (weekday === 5) return fifthOfIyar - DAY_MS;
  if (weekday === 6) return fifthOfIyar - 2 * DAY_MS;
  if (weekday === 1) return fifthOfIyar + DAY_MS;
  return fifthOfIyar;
}

/** The ready-made list of Israeli holidays for a calendar year, sorted by date. */
export function israeliHolidays(year: number): HolidayEntry[] {
  const result: HolidayEntry[] = [];
  const end = Date.UTC(year + 1, 0, 1);
  for (let day = Date.UTC(year, 0, 1); day < end; day += DAY_MS) {
    const parts = hebrewDate.formatToParts(day);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const key = `${part('day')} ${part('month')}`;
    const fixed = FIXED[key];
    if (fixed) result.push({ date: iso(day), nameHe: fixed.he, nameEn: fixed.en });
    if (key === '5 Iyar') result.push({ date: iso(independenceDay(day)), nameHe: 'יום העצמאות', nameEn: 'Independence Day' });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

/** Adds the missing holidays; an entry that already exists on a date is kept as is. */
export function mergeHolidays(current: readonly HolidayEntry[], extra: readonly HolidayEntry[]): HolidayEntry[] {
  const dates = new Set(current.map((h) => h.date));
  return [...current, ...extra.filter((h) => !dates.has(h.date))].sort((a, b) => a.date.localeCompare(b.date));
}
