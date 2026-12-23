/** YYYY-MM-DD of a DATE column. */
export const isoDate = (date: Date): string => date.toISOString().slice(0, 10);
