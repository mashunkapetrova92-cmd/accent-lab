// Interface language. The English text in the code is the key; src/i18n/<language>.ts holds the translations.
// The language is read once when the app starts: changing it reloads the page. The dictionary is loaded before the app (main.tsx).
// To add a language: LANGS here and T in index.html, src/i18n/<id>.ts, content/<id>/ (see content/i18n/README.md).
import { Fragment, createElement, type ReactNode } from 'react';

export const LANGS = [
  { id: 'en', name: 'English', locale: 'en-US' },
  { id: 'es', name: 'Español', locale: 'es-419' },
  { id: 'ru', name: 'Русский', locale: 'ru-RU' },
] as const;
export type Lang = typeof LANGS[number]['id'];
const KEY = 'accentlab.lang', known = (v: string | null) => LANGS.find(l => l.id === v)?.id;
function read(): Lang {
  try { const v = known(localStorage.getItem(KEY)); if (v) return v; } catch { /* ignore */ }
  return known((navigator.language || '').slice(0, 2).toLowerCase()) || 'en';
}
export const LANG: Lang = read();
export const LOCALE = LANGS.find(l => l.id === LANG)!.locale;
(window as unknown as { foxLang?: Lang }).foxLang = LANG; // the welcome page compares it with the choice made there
document.documentElement.lang = LANG;

export function setLang(l: Lang) {
  if (l === LANG) return;
  try { localStorage.setItem(KEY, l); } catch { return; }
  location.reload();
}

let T: Record<string, string> = {};
const files = import.meta.glob<{ default: Record<string, string> }>(['./*.ts', '!./index.ts']);
/** without the dictionary (no connection) the interface is in English */
export const loadLang = (): Promise<void> => LANG === 'en' ? Promise.resolve() : files[`./${LANG}.ts`]().then(m => { T = m.default; }, () => {});

const form = new Intl.PluralRules(LOCALE);
/** {0} is the first argument; {0#день|дня|дней} or {0#día|días} is the form of the word that goes with that number */
function parts(key: string, args: ReactNode[]): ReactNode[] {
  // [where] at the start of a key tells apart equal English words with different translations
  const s = T[key] || key.replace(/^\[\w+\]/, '');
  return s.split(/(\{\d+(?:#[^}]*)?\})/).filter(x => x !== '').map(x => {
    const m = /^\{(\d+)(?:#([^}]*))?\}$/.exec(x);
    if (!m) return x;
    const v = args[Number(m[1])];
    if (m[2] === undefined) return v;
    const f = m[2].split('|'), r = form.select(Number(v));
    return r === 'one' ? f[0] : r === 'few' ? f[1] : f[f.length - 1];
  });
}
/** a phrase of the interface */
export const tr = (key: string, ...args: (string | number | null | undefined)[]): string => parts(key, args).map(x => x ?? '').join('');
/** a phrase with elements inside */
export const trx = (key: string, ...args: ReactNode[]): ReactNode => createElement(Fragment, null, ...parts(key, args));
/** topics of the texts ("Home" there is a house, not the home screen) */
export const topicName = (t: string): string => T['topic:' + t] ?? t;
