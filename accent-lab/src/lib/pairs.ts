// Phrasal and irregular verbs carry English and Russian inside their files; other languages are in data/<language>/phrasal.json and irregular.json:
// { English text: translation, "unit id|verb": translation of the verb }
import { loadLocal } from '../data/load';
import { LANG } from '../i18n';

/** [English, Russian] */
export type Two = [string, string];
export const localPairs = (name: string) => (LANG === 'ru' ? Promise.resolve({} as Record<string, string>) : loadLocal(name)).then(m => ({
  two: (t: Two): string => LANG === 'ru' ? t[1] : m[t[0]] ?? t[0],
  verb: (key: string, ru: string): string => LANG === 'ru' || LANG === 'en' ? ru : m[key] || '',
}));
