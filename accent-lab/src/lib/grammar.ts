// Grammar course: shapes of data/grammar/*.json and the small amount of logic shared by lessons and games.
import { loadLocal, url } from '../data/load';
import { LEVELS, type Level } from '../data/types';
import { shuffle } from './text';
import { LANG, tr } from '../i18n';

export type GLevel = Level;
export const GLEVELS: GLevel[] = LEVELS;

/** q: sentence with ___; o: options, the first one is right; w: why; n: too dependent on context for right-or-wrong games */
export interface Choice { q: string; o: string[]; w: string; n?: 1 }
export type Block =
  | { k: 'p'; t: string } | { k: 't'; r: string[][] } | { k: 'e'; e: string[] } | { k: 'x'; a: string; z: string };
export interface Point { h: string; b: Block[]; q: Choice }
export type Exercise =
  | ({ k: 'c' } & Choice)
  | { k: 't'; q: string; a: string[]; w: string; /** the sentence without the hint and the instruction */ s?: string }
  | { k: 'f'; a: string; b: string; c: string; z: string; w: string }
  | { k: 'o'; a: string[]; w: string }
  | { k: 's'; b: { h: string; i: string[] }[] };
export interface SceneLine { a: string; o: string[]; w: string }
export interface Topic { id: string; t: string; k: string; g: string; i: string; p: Point[]; x: Exercise[]; d: { t: string; s: string; l: SceneLine[] } }
export interface TopicMeta { id: string; t: string; k: string; g: string }

const cache = new Map<string, Promise<unknown>>();
function get<T>(f: string): Promise<T> {
  if (!cache.has(f)) {
    const p = fetch(url(`data/grammar/${f}.json`)).then(r => { if (!r.ok) throw new Error(tr('Could not load the grammar lessons ({0})', r.status)); return r.json(); });
    p.catch(() => cache.delete(f));
    cache.set(f, p);
  }
  return cache.get(f) as Promise<T>;
}

/** an instruction at the end of a typing task (the file's own, English text) */
const HINT = / (Use|Choose|Add) [^.]*\.(?= |$)/g;
/** the finished sentence is shown without the hint in brackets and without the instruction */
export const noHint = (q: string) => q.replace(/ \([^)]*\)/g, '').replace(HINT, '');
/** the explanations in the interface language; sentences, options and exercises stay in English */
function localize(ts: Topic[], ru: Record<string, string>): Topic[] {
  const r = (s: string) => ru[s] ?? s;
  const block = (b: Block): Block => b.k === 'p' ? { ...b, t: r(b.t) } : b.k === 't' ? { ...b, r: b.r.map(row => row.map(r)) } : b.k === 'e' ? { ...b, e: b.e.map(r) } : b;
  return ts.map(t => ({
    ...t, t: r(t.t), k: r(t.k), g: r(t.g), i: r(t.i),
    p: t.p.map(p => ({ h: r(p.h), b: p.b.map(block), q: { ...p.q, w: r(p.q.w) } })),
    x: t.x.map(x => x.k === 's' ? { ...x, b: x.b.map(b => ({ ...b, h: r(b.h) })) } : x.k === 't' ? { ...x, s: noHint(x.q), q: x.q.replace(/\([^)]*\)/, r).replace(HINT, m => ' ' + r(m.trim())), w: r(x.w) } : { ...x, w: r(x.w) }),
    d: { t: r(t.d.t), s: r(t.d.s), l: t.d.l.map(l => ({ ...l, w: r(l.w) })) },
  }));
}
const local = new Map<GLevel, Promise<Topic[]>>();
export function loadGrammar(l: GLevel): Promise<Topic[]> {
  if (LANG === 'en') return get<Topic[]>(l);
  if (!local.has(l)) { const p = Promise.all([get<Topic[]>(l), loadLocal(`grammar-${l}`)]).then(([d, ru]) => localize(d, ru)); p.catch(() => local.delete(l)); local.set(l, p); }
  return local.get(l)!;
}
export const loadGrammarIndex = () => Promise.all([get<Record<GLevel, TopicMeta[]>>('index'), loadLocal('grammar-index')]).then(([d, ru]) => {
  const r = (s: string) => ru[s] ?? s;
  return Object.fromEntries(GLEVELS.map(l => [l, d[l].map(t => ({ ...t, t: r(t.t), k: r(t.k), g: r(t.g) }))])) as Record<GLevel, TopicMeta[]>;
});
export const levelOf = (id: string) => id.slice(0, 2).toUpperCase() as GLevel;

/** put an option (one part per gap, – means "nothing") into the sentence */
export function fill(q: string, o: string): string {
  const parts = q.split('___').length > 2 ? o.split(' … ') : [o];
  let s = q;
  for (const p of parts) s = s.replace('___', p === '–' ? '' : p.replace(/\$/g, '$$$$'));
  return s.replace(/\s+/g, ' ').replace(/ ([.,?!;:])/g, '$1').trim();
}

// ---------- typed answers: contractions, quotes, case and final punctuation do not matter ----------
const LONG: [RegExp, string[]][] = [
  [/\bcan't\b/g, ['cannot']], [/\bwon't\b/g, ['will not']], [/n't\b/g, [' not']], [/'m\b/g, [' am']], [/'re\b/g, [' are']],
  [/'ve\b/g, [' have']], [/'ll\b/g, [' will']], [/'d\b/g, [' had', ' would']], [/'s\b/g, [' is', ' has', "'s"]],
];
function forms(s: string): string[] {
  let out = [s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[–-]/g, ' ').replace(/[.,!?"“”;:]/g, ' ').replace(/\bcan not\b/g, 'cannot')];
  for (const [re, to] of LONG) out = out.flatMap(x => { re.lastIndex = 0; return re.test(x) ? to.map(t => x.replace(re, t)) : [x]; });
  return out.map(x => x.replace(/\s+/g, ' ').trim());
}
export function isTyped(input: string, answers: string[]): boolean {
  const mine = new Set(forms(input));
  return answers.some(a => forms(a).some(f => mine.has(f)));
}
/** sentence as bare words, for the sentence-building tiles */
export const bare = (s: string) => s.replace(/[.,?!]/g, '').replace(/\s+/g, ' ').trim();

// ---------- questions with an address, so mistakes can be collected and reviewed ----------
/** key: topic id | p<rule point> or x<exercise> */
export interface Item { key: string; topic: Topic; x: Exercise }
export const itemsOf = (t: Topic): Item[] => [
  ...t.x.map((x, i) => ({ key: `${t.id}|x${i}`, topic: t, x })),
];
export const choicesOf = (t: Topic): { key: string; topic: Topic; c: Choice }[] => [
  ...t.p.map((p, i) => ({ key: `${t.id}|p${i}`, topic: t, c: p.q })),
  ...t.x.flatMap((x, i) => x.k === 'c' ? [{ key: `${t.id}|x${i}`, topic: t, c: x as Choice }] : []),
];
export function findItem(topics: Topic[], key: string): Item | null {
  const [id, a] = key.split('|');
  const t = topics.find(x => x.id === id); if (!t || !a) return null;
  const n = Number(a.slice(1));
  if (a[0] === 'p') return t.p[n] ? { key, topic: t, x: { k: 'c', ...t.p[n].q } } : null;
  return t.x[n] ? { key, topic: t, x: t.x[n] } : null;
}

/** a sentence to judge: right as it is, or with one mistake */
export interface Claim { key: string; topic: Topic; s: string; ok: boolean; fix: string; w: string }
export function claims(topics: Topic[], n: number): Claim[] {
  const all: { key: string; topic: Topic; good: string; bad: string[]; w: string }[] = [];
  for (const t of topics) {
    for (const { key, c } of choicesOf(t)) if (!c.n) all.push({ key, topic: t, good: fill(c.q, c.o[0]), bad: c.o.slice(1).map(o => fill(c.q, o)), w: c.w });
    t.x.forEach((x, i) => { if (x.k === 'f') all.push({ key: `${t.id}|x${i}`, topic: t, good: tidy(x.a + x.c + x.z), bad: [tidy(x.a + x.b + x.z)], w: x.w }); });
  }
  const pick = shuffle(all).slice(0, n);
  // about half of them are right, in random order
  const flags = shuffle(pick.map((_, i) => i % 2 === 0));
  return pick.map((p, i) => ({ key: p.key, topic: p.topic, ok: flags[i], s: flags[i] ? p.good : p.bad[Math.floor(Math.random() * p.bad.length)], fix: p.good, w: p.w }));
}
export const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/ ([.,?!;:])/g, '$1').trim();
