// Interface language. The English text in the code is the key; src/i18n/ru.ts holds the Russian one.
// The language is read once when the app starts: changing it reloads the page.
import { Fragment, createElement, type ReactNode } from 'react';
import RU from './ru';

export type Lang = 'en' | 'ru';
const KEY = 'accentlab.lang';
function read(): Lang {
  try { const v = localStorage.getItem(KEY); if (v === 'ru' || v === 'en') return v; } catch { /* ignore */ }
  return /^ru/i.test(navigator.language || '') ? 'ru' : 'en';
}
export const LANG: Lang = read();
export const LOCALE = LANG === 'ru' ? 'ru-RU' : 'en-US';
(window as unknown as { foxLang?: Lang }).foxLang = LANG; // the welcome page compares it with the choice made there
document.documentElement.lang = LANG;

export function setLang(l: Lang) {
  if (l === LANG) return;
  try { localStorage.setItem(KEY, l); } catch { return; }
  location.reload();
}

const form = new Intl.PluralRules('ru');
/** {0} is the first argument; {0#слово|слова|слов} is the form of the word that goes with that number */
function parts(key: string, args: ReactNode[]): ReactNode[] {
  // [where] at the start of a key tells apart equal English words with different translations
  const s = LANG === 'ru' && RU[key] ? RU[key] : key.replace(/^\[\w+\]/, '');
  return s.split(/(\{\d+(?:#[^}]*)?\})/).filter(x => x !== '').map(x => {
    const m = /^\{(\d+)(?:#([^}]*))?\}$/.exec(x);
    if (!m) return x;
    const v = args[Number(m[1])];
    if (m[2] === undefined) return v;
    const [one, few, many] = m[2].split('|'), r = form.select(Number(v));
    return r === 'one' ? one : r === 'few' ? few : many;
  });
}
/** a phrase of the interface */
export const tr = (key: string, ...args: (string | number | null | undefined)[]): string => parts(key, args).map(x => x ?? '').join('');
/** a phrase with elements inside */
export const trx = (key: string, ...args: ReactNode[]): ReactNode => createElement(Fragment, null, ...parts(key, args));
/** topics of the texts ("Home" there is a house, not the home screen) */
export const topicName = (t: string): string => LANG === 'ru' ? RU['topic:' + t] ?? t : t;
