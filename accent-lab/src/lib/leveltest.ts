// The level test: shapes of data/test/<variant>.json (built by content/test), the scoring and the choice of a variant.
import { url } from '../data/load';
import { LEVELS, type Clip, type Level } from '../data/types';
import { getState, type LevelResult } from './store';
import { tr } from '../i18n';

/** g grammar, v vocabulary, r reading, l listening; o: the first option is right; g: grammar topic; t: text; s: the spoken turns [M|W, words] */
export interface TestItem { l: Level; k: 'g' | 'v' | 'r' | 'l'; q: string; o: string[]; g?: string; t?: string; s?: [string, string][]; c?: Clip }
export const VARIANTS = 10, TOTAL = 30, BLOCK = 5;
/** the answer "I don't know" */
export const SKIP = -1;

const cache = new Map<number, Promise<TestItem[]>>();
export function loadTest(v: number): Promise<TestItem[]> {
  if (!cache.has(v)) {
    const p = fetch(url(`data/test/${v}.json`)).then(r => { if (!r.ok) throw new Error(tr('Could not load the test ({0})', r.status)); return r.json() as Promise<TestItem[]>; });
    p.catch(() => cache.delete(v));
    cache.set(v, p);
  }
  return cache.get(v)!;
}

/** a variant not taken yet; when all have been taken, the one taken longest ago */
export function nextVariant(done: LevelResult[] = getState().ltest): number {
  const last = new Map<number, number>();
  for (const r of done) last.set(r.v, Math.max(last.get(r.v) || 0, r.t));
  const all = Array.from({ length: VARIANTS }, (_, i) => i + 1), fresh = all.filter(v => !last.has(v));
  return fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] : all.sort((a, b) => last.get(a)! - last.get(b)!)[0];
}

/** order of the options of question i: the same each time the run is opened */
export function order(seed: number, i: number, n: number): number[] {
  let x = (seed ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0;
  const rnd = () => { x = (x + 0x6D2B79F5) >>> 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = Array.from({ length: n }, (_, k) => k);
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  return a;
}

/** right answers in each block of five; only the blocks that were reached */
export const blocks = (a: number[]) => LEVELS.slice(0, Math.ceil(a.length / BLOCK)).map((_, b) => a.slice(b * BLOCK, (b + 1) * BLOCK).filter(x => x === 0).length);

// Scoring: an ability on a scale where questions of A1 stand at 0, A2 at 1 … C2 at 5. A learner of a level answers about
// three quarters of its questions and a third of the next level's. Lucky guesses are part of the model (GUESS), so one right
// answer at C1 does not lift a beginner. The estimate is the mean over the scale weighted by how well it explains the answers.
const SLOPE = 2, GUESS = .18, CUT = .1, LOW = -1.5, HIGH = 6.5;
const chance = (th: number, b: number) => GUESS + (1 - GUESS) / (1 + Math.exp(-SLOPE * (th - b)));
/** ability and level; a: answers in the order of the questions, 0 is right */
export function score(a: number[]): { th: number; level: Level } {
  const grid: [number, number][] = [];
  for (let th = LOW; th <= HIGH + 1e-9; th += .05) grid.push([th, a.reduce((s, x, i) => { const p = chance(th, Math.floor(i / BLOCK)); return s + Math.log(x === 0 ? p : 1 - p); }, 0)]);
  const top = Math.max(...grid.map(g => g[1]));
  let w = 0, s = 0;
  for (const [th, l] of grid) { const k = Math.exp(l - top); w += k; s += th * k; }
  const th = s / w;
  return { th: Math.round(th * 100) / 100, level: LEVELS[Math.max(0, Math.min(5, Math.floor(th - CUT)))] };
}
/** place on the A1–C2 scale, 0..1 */
export const place = (th: number) => Math.max(.02, Math.min(.98, (th - CUT) / 6));
/** the questions have become much too hard: the learner may stop here */
export function tooHard(a: number[]): boolean {
  if (!a.length || a.length % BLOCK || a.length >= TOTAL) return false;
  const b = blocks(a), n = b.length;
  return n >= 2 && b[n - 1] <= 1 && b[n - 2] <= 2;
}
