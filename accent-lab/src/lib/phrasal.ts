// Phrasal verbs: shapes of data/phrasal/*.json and what the lessons and games share.
import { loadPhrasalFile } from '../data/load';
import { LEVELS, type Clip, type Level } from '../data/types';
import { localPairs, type Two } from './pairs';
import { shuffle } from './text';
import type { Entry } from './vocab';

/** f: how it is used ("turn sth off = turn off sth"); d: meaning; e: two examples with the verb in *stars*; o: [right, wrong] place of a pronoun */
interface RawVerb { w: string; f: string; i: string; d: string; ru: string; e: string[]; o?: [string, string]; c?: Clip; ec?: Clip[] }
interface RawUnit { id: string; t: Two; i: Two; h: Two; k: Two[][]; v: RawVerb[]; s: { t: Two; x: string; c?: Clip } }
export interface Verb extends RawVerb { key: string; entry: Entry }
/** t: title; i: introduction; h, k: heading and rows of the key idea; v: verbs; s: story with {gaps} */
export interface Unit { id: string; level: Level; t: string; i: string; h: string; k: string[][]; v: Verb[]; s: { t: string; x: string; c?: Clip } }
export interface UnitMeta { id: string; t: string; w: string[] }

const bare = (s: string) => s.replace(/\*/g, '');
export const levelOfUnit = (id: string) => id.slice(0, 2).toUpperCase() as Level;
const cache = new Map<Level, Promise<Unit[]>>();
export function loadPhrasal(l: Level): Promise<Unit[]> {
  if (!cache.has(l)) {
    const p = Promise.all([loadPhrasalFile<RawUnit[]>(l), localPairs('phrasal')]).then(([us, t]) => us.map(u => ({
      id: u.id, level: l, t: t.two(u.t), i: t.two(u.i), h: t.two(u.h), k: u.k.map(r => r.map(t.two)), s: { ...u.s, t: t.two(u.s.t) },
      v: u.v.map(v => {
        const m = v.e[0].split('*'), key = `${u.id}|${v.w}`;
        // one piece of the example can become a gap; "talked me into it" cannot
        const g = m.length === 3 ? m as [string, string, string] : undefined;
        return { ...v, key, entry: { k: key, l, ru: t.verb(key, v.ru), x: { w: v.w, p: 'v', i: v.i, d: v.d, e: bare(v.e[0]), c: v.c, g } } };
      }),
    })));
    p.catch(() => cache.delete(l)); cache.set(l, p);
  }
  return cache.get(l)!;
}
export const loadPhrasalIndex = () => Promise.all([loadPhrasalFile<Record<Level, { id: string; t: Two; w: string[] }[]>>('index'), localPairs('phrasal')])
  .then(([d, t]) => Object.fromEntries(LEVELS.map(l => [l, d[l].map(u => ({ ...u, t: t.two(u.t) }))])) as Record<Level, UnitMeta[]>);

// ---------------------------------------------------------------- the small word: which one?
const PARTS: string[][] = [
  ['up', 'down', 'on', 'off', 'out', 'in', 'away', 'back', 'over', 'after', 'for', 'at', 'into', 'through', 'with'],
  ['up with', 'down on', 'forward to', 'up to', 'out of', 'away with', 'back on', 'down to', 'up for', 'out with', 'up on'],
];
/** small words that make a verb with nearly the same meaning, so they cannot be wrong answers */
const NEAR: Record<string, string> = {
  'throw away': 'out', 'throw out': 'away', 'fill out': 'in up', 'set off': 'out', 'turn in': 'over', 'keep on': 'at', 'write down': 'out up', 'speak up': 'out', 'cut back on': 'down on', 'cut down on': 'back on up on',
  'fall down': 'over', 'knock down': 'over', 'give in': 'up', 'give up': 'in', 'tear up': 'apart down', 'wear out': 'down', 'wind down': 'up', 'put forward': 'out', 'run away': 'off', 'go away': 'off out', 'drop off': 'by', 'give away': 'out off',
  'hand out': 'over', 'pass on': 'over off back', 'hand over': 'in back out', 'brush aside': 'off away', 'fend off': 'away', 'scare off': 'away', 'die down': 'away out off', 'die out': 'away off', 'log in': 'on into', 'log out': 'off', 'sign up': 'in on',
  'watch out': 'for', 'look out': 'for', 'whittle down': 'away', 'burst into': 'out', 'settle in': 'down into', 'settle down': 'in', 'start out': 'off up', 'think over': 'through', 'get in': 'on into', 'get out': 'off away', 'get on': 'in', 'get off': 'out', 'open up': 'out',
  'slow down': 'up', 'burn out': 'up', 'wear off': 'away out', 'pay back': 'off', 'step down': 'back away', 'clean up': 'off out', 'cut up': 'down off', 'take back': 'in', 'give back': 'over', 'bring back': 'in over', 'come back': 'over in', 'go back': 'in', 'come in': 'over', 'come over': 'in up',
  'turn up': 'on', 'turn down': 'off', 'put away': 'back down', 'put down': 'away', 'calm down': 'out', 'chill out': 'down', 'look into': 'at over', 'go over': 'through', 'go through': 'into', 'peter out': 'away', 'hang up': 'out', 'live on': 'off', 'call off': 'in', 'pick up': 'out', 'move on': 'away up',
  'go on': 'back through', 'mess up': 'over', 'break into': 'in', 'drown out': 'off', 'blow over': 'up', 'catch up on': 'up with', 'look up to': 'up on', 'mull over': 'up', 'size up': 'out', 'spell out': 'over', 'add up': 'on in', 'use up': 'over', 'wake up': 'out', 'grow up': 'out', 'laugh at': 'over with', 'call back': 'up in', 'hold on': 'up', 'end up': 'in at', 'plug in': 'into', 'hold back': 'in off', 'put off': 'back', 'usher in': 'out into', 'stand up': 'back', 'stick to': 'with', 'sum up': 'out',
};
export interface PartQ { verb: string; o: string[] }
/** "look ___": the right small word first; null when the verb has no fitting one */
export function partQuestion(v: Verb): PartQ | null {
  const i = v.w.indexOf(' '), verb = v.w.slice(0, i), right = v.w.slice(i + 1), list = PARTS[right.split(' ').length - 1];
  if (!list || right.includes('carried')) return null;
  const near = NEAR[v.w] || '';
  const wrong = shuffle(list.filter(p => p !== right && !(` ${near} `).includes(` ${p} `)));
  // the opposite direction is the best trap
  const opp: Record<string, string> = { up: 'down', down: 'up', on: 'off', off: 'on', in: 'out', out: 'in' };
  const trap = opp[right]; if (trap && wrong.includes(trap)) wrong.sort((a, b) => Number(b === trap) - Number(a === trap));
  return { verb, o: [right, ...wrong.slice(0, 3)] };
}

// ---------------------------------------------------------------- the story
export interface Bit { t: string; gap?: number }
/** text with {gaps}: pieces in order; the answers are as they stand in the text */
export function storyBits(x: string): { bits: Bit[]; answers: string[] } {
  const answers: string[] = [], bits: Bit[] = [];
  x.split(/(\{[^}]+\})/).forEach(s => { if (!s) return; if (s[0] === '{') { answers.push(s.slice(1, -1)); bits.push({ t: s.slice(1, -1), gap: answers.length - 1 }); } else bits.push({ t: s }); });
  return { bits, answers };
}
