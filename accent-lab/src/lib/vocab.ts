// Words with their meanings: the translation into the interface language, a simple English definition in the English interface.
import { loadTextTr, loadTextWords, loadVocab, loadVocabTr } from '../data/load';
import type { Level, VocabItem } from '../data/types';
import { LANG } from '../i18n';
import { shuffle } from './text';

/** ru: the translation (of the interface language; Russian in the English interface, where it is not shown) */
export interface Entry { k: string; l: Level; x: VocabItem; ru: string }
export const keyOf = (l: Level, x: VocabItem) => `${l}|${x.w}|${x.p}`;
export const POS_NAME: Record<string, string> = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', det: 'determiner', pron: 'pronoun', conj: 'conjunction', num: 'number', modal: 'modal verb', interj: 'interjection', particle: 'particle' };

/** full: the translations are needed even in English (the games use them to keep words with the same meaning apart) */
export function loadEntries(l: Level, full = false): Promise<Entry[]> {
  return Promise.all([loadVocab(l), full || LANG !== 'en' ? loadVocabTr(l) : Promise.resolve({} as Record<string, string>)])
    .then(([xs, ru]) => xs.map(x => ({ k: keyOf(l, x), l, x, ru: ru[`${x.w}|${x.p}`] || '' })));
}

/** words added from the texts that the dictionary does not have (their keys start with "+") */
export const fromText = (k: string) => k.startsWith('+|');
export const loadTextEntries = (): Promise<Entry[]> => Promise.all([loadTextWords(), loadTextTr()]).then(([xs, ru]) => xs.map(x => ({ k: x.k, l: x.l, x, ru: ru[`${x.w}|${x.d}`] || '' })));

/** the meaning shown to the learner */
export const meaning = (e: Entry): string => LANG !== 'en' && e.ru ? e.ru : e.x.d;
/** a shorter one for buttons: only the first sense of a long definition */
export function brief(e: Entry): string {
  if (LANG !== 'en' && e.ru) return e.ru;
  const d = e.x.d;
  return d.length > 46 ? d.replace(/(?:;|, usually) .*$/, '') : d;
}

// ---------------------------------------------------------------- words that could be mixed up
const ruParts = (s: string) => s.replace(/\([^)]*\)/g, '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
const LIGHT = new Set('a an the of to or and in on with for that is are not something someone sth you your very used as at by from be it who which'.split(' '));
const enParts = (s: string) => new Set(s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(w => w && !LIGHT.has(w)));
/** true when both words could be the right answer to the same question */
export function alike(a: Entry, b: Entry): boolean {
  if (a.x.w.toLowerCase() === b.x.w.toLowerCase()) return true;
  if (a.ru && b.ru) { const s = new Set(ruParts(a.ru)); if (ruParts(b.ru).some(x => s.has(x))) return true; }
  const A = enParts(a.x.d), B = enParts(b.x.d);
  if (A.has(b.x.w.toLowerCase()) || B.has(a.x.w.toLowerCase())) return true;
  let n = 0; A.forEach(w => { if (B.has(w)) n++; });
  return n > 0 && n / Math.min(A.size, B.size) >= .6;
}
/** n wrong answers: the same part of speech, partly from the words being learned */
export function decoys(e: Entry, set: Entry[], pool: Entry[], n: number): Entry[] {
  const out: Entry[] = [];
  const take = (from: Entry[], max: number) => {
    for (const c of from) {
      if (out.length >= max) return;
      if (!alike(e, c) && !out.some(o => alike(o, c))) out.push(c);
    }
  };
  const same = (c: Entry) => c.x.p === e.x.p;
  take(shuffle(set.filter(same)), Math.ceil(n / 2));
  take(shuffle(pool.filter(same)).slice(0, 60), n);
  take(shuffle(pool).slice(0, 60), n);
  return out;
}

// ---------------------------------------------------------------- the word inside its example
const IRREGULAR: Record<string, string> = {
  get: 'got', leaf: 'leaves', tooth: 'teeth', win: 'won', grandchild: 'grandchildren', lie: 'lay', lose: 'lost', schoolchild: 'schoolchildren', shoot: 'shot', steal: 'stole', bite: 'bit', foot: 'feet',
  hearted: 'kind-hearted', lay: 'laid', mislead: 'misled', ness: '-ness', overcome: 'overcame', rebuild: 'rebuilt', sink: 'sank', strike: 'struck', undergo: 'underwent', wake: 'woke', bind: 'bound',
  educated: 'well-educated', flee: 'fled', kneel: 'knelt', lifetime: 'once-in-a-lifetime', misunderstand: 'misunderstood', outgrow: 'outgrew', outshine: 'outshone', overthrow: 'overthrew', shrink: 'shrank',
  slide: 'slid', spin: 'spun', stride: 'strode', swing: 'swung', undertake: 'undertook', withdraw: 'withdrew', wolf: 'wolves', workman: 'workmen', frolic: 'frolicked', overlay: 'overlaid',
};
function forms(word: string): string[] {
  const [w, ...rest] = word.toLowerCase().split(' '); const tail = rest.length ? ' ' + rest.join(' ') : '';
  const f = [w, ...['s', 'es', 'ed', 'd', 'ing', 'er', 'est', "'s", 'ly', "n't"].map(s => w + s)];
  if (w.endsWith('e')) f.push(...['ing', 'ed', 'er', 'est'].map(s => w.slice(0, -1) + s));
  if (w.endsWith('y')) f.push(...['ies', 'ied', 'ier', 'iest'].map(s => w.slice(0, -1) + s));
  if (w.length > 2) f.push(...['ing', 'ed', 'er', 'est'].map(s => w + w[w.length - 1] + s));
  return f.map(x => x + tail).concat(tail ? word.toLowerCase() + 's' : [], IRREGULAR[word] || []);
}
/** [before, the word as it stands there, after], or null when the sentence has another form of it */
export function split(e: Entry): [string, string, string] | null {
  if (e.x.g) return e.x.g;
  const t = e.x.e;
  for (const f of forms(e.x.w)) {
    const m = new RegExp(`(^|[^A-Za-z'-])(${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![A-Za-z-])`, 'i').exec(t);
    if (m) { const a = m.index + m[1].length, b = a + m[2].length; return [t.slice(0, a), t.slice(a, b), t.slice(b)]; }
  }
  return null;
}

/** letters to put in order: 'cell phone' -> gaps are kept, only letters are asked */
export const isLetter = (c: string) => /[a-z]/i.test(c);
