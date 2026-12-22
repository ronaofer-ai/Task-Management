import { he } from './he.js';
import { en } from './en.js';
export type { Messages } from './he.js';
export { he, en };

export const resources = {
  he: { translation: he },
  en: { translation: en },
} as const;
