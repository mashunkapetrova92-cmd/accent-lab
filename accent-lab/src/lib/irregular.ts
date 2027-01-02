// Irregular verbs: shapes of data/irregular/*.json and what the lessons and games share.
import { loadIrregularFile } from '../data/load';
import { LEVELS, type Clip, type Level } from '../data/types';
import { localPairs, type Two } from './pairs';
import { shuffle } from './text';
import type { Entry } from './vocab';

/** w, p, pp: the three forms; x: other correct forms; i: their transcriptions; d: meaning; e: an example with the second and with the third form in *stars*; n: note */
interface RawVerb { w: string; p: string; pp: string; x?: string[]; i: [string, string, string]; d: string; ru: string; e: [string, string]; n?: Two; c?: Clip; ec?: Clip[] }
interface RawUnit { id: string; t: Two; i: Two; h: Two; k: Two[][]; v: RawVerb[]; s: { t: Two; x: string; a: string[]; c?: Clip } }
/** means: verb and meaning; forms: verb and its two past forms (for the games) */
export interface Verb extends Omit<RawVerb, 'n'> { key: string; n?: string; means: Entry; forms: Entry }
export interface Unit { id: string; level: Level; t: string; i: string; h: string; k: string[][]; v: Verb[]; s: { t: string; x: string; a: string[]; c?: Clip } }
export interface UnitMeta { id: string; t: string; w: string[] }

export const levelOfUnit = (id: string) => id.slice(0, 2).toUpperCase() as Level;
const cache = new Map<Level, Promise<Unit[]>>();
export function loadIrregular(l: Level): Promise<Unit[]> {
  if (!cache.has(l)) {
    const p = Promise.all([loadIrregularFile<RawUnit[]>(l), localPairs('irregular')]).then(([us, t]) => us.map(u => ({
      id: u.id, level: l, t: t.two(u.t), i: t.two(u.i), h: t.two(u.h), k: u.k.map(r => r.map(t.two)), s: { ...u.s, t: t.two(u.s.t) },
      v: u.v.map(v => {
        const key = `${u.id}|${v.w}`, x = { w: v.w, p: 'v', i: `/${v.i.join(' – ')}/`, e: v.e[0].replace(/\*/g, ''), c: v.c, g: v.e[0].split('*') as [string, string, string] };
        const f = `${v.p}, ${v.pp}`;
        const ru = t.verb(key, v.ru);
        return { ...v, ru, n: v.n && t.two(v.n), key, means: { k: key, l, ru, x: { ...x, d: v.d } }, forms: { k: key, l, ru: f, x: { ...x, d: f } } };
      }),
    })));
    p.catch(() => cache.delete(l)); cache.set(l, p);
  }
  return cache.get(l)!;
}
export const loadIrregularIndex = () => Promise.all([loadIrregularFile<Record<Level, { id: string; t: Two; w: string[] }[]>>('index'), localPairs('irregular')])
  .then(([d, t]) => Object.fromEntries(LEVELS.map(l => [l, d[l].map(u => ({ ...u, t: t.two(u.t) }))])) as Record<Level, UnitMeta[]>);

// ---------------------------------------------------------------- wrong forms
export type Which = 'p' | 'pp';
/** what the verb would be with -ed: sitted, writed */
const withEd = (w: string) => w === 'be' ? 'beed' : w === 'fly' ? 'flied' : w.endsWith('e') ? w + 'd' : /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w) || /(set|let|cut|bid|get|gin)$/.test(w) ? w + w[w.length - 1] + 'ed' : w + 'ed';
const forms = (s: string) => s.split(' / ');
/** forms a learner may take for the right one, the most tempting first; correct variants are never among them */
export function wrongForms(v: Verb, which: Which, n: number): string[] {
  const ok = new Set([...forms(v[which]), ...(v.x || []), v[which]]);
  const other = which === 'p' ? [v.pp, withEd(v.w), v.w] : [...forms(v.p), withEd(v.w), v.w];
  const base = v.w.replace(/e$/, '');
  const more = [base + 'en', ...(v.p.endsWith('ed') ? [] : [forms(v.p)[0] + 'ed']), ...(/[td]$/.test(v.w) ? [] : [v.w + 't']), forms(v.p)[0].replace(/e$/, '') + 'en', base + 'ing'];
  return [...new Set([...other, ...more])].filter(f => !ok.has(f)).slice(0, n);
}
/** pairs of forms with one mistake in them */
export function wrongPairs(v: Verb, n: number): Entry[] {
  const pairs = [...wrongForms(v, 'p', 2).map(a => `${a}, ${v.pp}`), ...wrongForms(v, 'pp', 2).map(b => `${v.p}, ${b}`)];
  const ed = withEd(v.w); if (!v.x?.includes(ed) && ed !== v.p) pairs.push(`${ed}, ${ed}`);
  return shuffle([...new Set(pairs)]).slice(0, n).map((f, i) => ({ ...v.forms, k: `${v.key}#${i}`, ru: f, x: { ...v.forms.x, d: f } }));
}
/** which form stands in a gap of the story */
export const formOf = (v: Verb, text: string): Which => forms(v.p).includes(text.toLowerCase()) ? 'p' : 'pp';
