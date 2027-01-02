// App state: progress, attempts, statistics and settings. Persisted in IndexedDB.
import { useEffect, useState, useSyncExternalStore } from 'react';
import * as db from './db';
import type { Assessment, EngineId } from '../assess/types';
import type { Level } from '../data/types';
import { tr } from '../i18n';

export type StageId = 'learn' | 'words' | 'listen' | 'say' | 'sentences' | 'test';
export const STAGES: { id: StageId; label: string }[] = [
  { id: 'learn', label: tr('Learn') }, { id: 'words', label: tr('Words') }, { id: 'listen', label: tr('Listen') },
  { id: 'say', label: tr('Say') }, { id: 'sentences', label: tr('Sentences') }, { id: 'test', label: tr('Test') },
];

export interface ScorePoint { t: number; score: number; kind: 'listen' | 'word' | 'sentence' | 'test' | 'reading'; ref: string; engine?: EngineId }
export interface SoundProgress {
  stages: Partial<Record<StageId, boolean>>;
  listenBest?: number; listenLast?: number;
  testBest?: number; testLast?: number;
  mastered?: number; // timestamp
  words: Record<string, number>; // best word scores
  sentences: Record<string, number>;
}
export interface ReadingAttempt {
  story: string; t: number; scope: string; engine: EngineId; overall: number;
  metrics: Record<string, number | null>; durationSec: number; words: number; problems: string[];
}
/** one grammar topic: rule read, best practice result (%), best dialogue result (%) */
export interface GrammarProgress { read?: boolean; best?: number; scene?: number; t?: number }
/** one topic of phrasal verbs: verbs seen, best practice result (%), best story result (%) */
export interface PhrasalProgress { read?: boolean; best?: number; story?: number }
export interface PhonemeStat { n: number; sum: number; conf: Record<string, number> }
/** 'auto' picks the best checker available: Azure when connected, otherwise the browser's recognizer or the on-device model */
export type EnginePref = 'auto' | EngineId;
export interface Settings { engine: EnginePref; azureEndpoint: string; slowReading: boolean; hvpt: boolean; soundCheck?: boolean; v?: number }

/** the course: chosen level, the sound given to each started lesson, steps finished or skipped by hand */
export type StepId = 's' | 'w' | 'g' | 'r';
export interface Plan { level?: Level; sounds: Record<string, string>; done: Record<string, Partial<Record<StepId, 'done' | 'skip'>>> }

/** the level test: an unfinished run (answers in the order of the questions, 0 is right, -1 "I don't know") and the results */
export interface LevelRun { v: number; seed: number; a: number[]; t: number; /** listening questions answered from the written text */ tx?: number }
export interface LevelResult { t: number; v: number; seed: number; a: number[]; th: number; level: Level; tx?: number }

interface State {
  ready: boolean;
  sounds: Record<string, SoundProgress>;
  reading: ReadingAttempt[];
  points: ScorePoint[];
  phonemes: Record<string, PhonemeStat>;
  patterns: Record<string, number>;
  activity: Record<string, number>; // yyyy-mm-dd -> seconds
  known: Record<string, number>; // vocabulary 'LEVEL|word|pos' -> time marked as known
  vset: Record<string, number>; // the words being learned now (up to SET_MAX) -> strength 0..SET_GOAL
  vwait: string[]; // words from the texts that wait for a place in the set, oldest first
  grammar: Record<string, GrammarProgress>;
  gmiss: string[]; // grammar questions answered wrong, newest last
  gbest: Record<string, number>; // best results of the grammar games
  phrasal: Record<string, PhrasalProgress>;
  pmiss: string[]; // phrasal verbs answered wrong, 'topic|verb', newest last
  irr: Record<string, PhrasalProgress>; // the same for irregular verbs
  imiss: string[];
  ltest: LevelResult[]; // results of the level test, newest last
  lrun: LevelRun | null;
  plan: Plan;
  settings: Settings;
}

const DEFAULT_SETTINGS: Settings = { engine: 'auto', azureEndpoint: '', slowReading: false, hvpt: true };
const EMPTY_PLAN: Plan = { sounds: {}, done: {} };
let state: State = { ready: false, sounds: {}, reading: [], points: [], phonemes: {}, patterns: {}, activity: {}, known: {}, vset: {}, vwait: [], grammar: {}, gmiss: [], gbest: {}, phrasal: {}, pmiss: [], irr: {}, imiss: [], ltest: [], lrun: null, plan: EMPTY_PLAN, settings: DEFAULT_SETTINGS };
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const KEYS = ['sounds', 'reading', 'points', 'phonemes', 'patterns', 'activity', 'known', 'vset', 'vwait', 'grammar', 'gmiss', 'gbest', 'phrasal', 'pmiss', 'irr', 'imiss', 'ltest', 'lrun', 'plan', 'settings'] as const;

export async function init() {
  const vals = await Promise.all(KEYS.map(k => db.get<unknown>(k)));
  const next = { ...state } as State;
  KEYS.forEach((k, i) => { if (vals[i] !== undefined) (next as unknown as Record<string, unknown>)[k] = vals[i]; });
  next.settings = { ...DEFAULT_SETTINGS, ...next.settings };
  // version 1 stored 'browser' as the default engine and a playback rate; both are replaced
  const old = next.settings as Settings & { rate?: number; v?: number };
  if (!old.v) { if (old.engine === 'browser') old.engine = 'auto'; delete old.rate; old.v = 2; }
  next.ready = true;
  state = next; emit();
  db.persist();
}

function update<K extends typeof KEYS[number]>(k: K, v: State[K]) {
  state = { ...state, [k]: v }; emit();
  db.set(k, v);
}

export function getState() { return state; }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, () => sel(state));
}

// ---------- sounds ----------
const EMPTY: SoundProgress = Object.freeze({ stages: Object.freeze({}), words: Object.freeze({}), sentences: Object.freeze({}) }) as SoundProgress;
export function soundProgress(id: string): SoundProgress {
  return state.sounds[id] || EMPTY;
}
function setSound(id: string, fn: (p: SoundProgress) => SoundProgress) {
  const cur = soundProgress(id);
  update('sounds', { ...state.sounds, [id]: fn({ ...cur, stages: { ...cur.stages }, words: { ...cur.words }, sentences: { ...cur.sentences } }) });
}
export function completeStage(id: string, stage: StageId) {
  if (soundProgress(id).stages[stage]) return;
  setSound(id, p => ({ ...p, stages: { ...p.stages, [stage]: true } }));
}
export function recordListen(id: string, score: number) {
  setSound(id, p => ({ ...p, listenLast: score, listenBest: Math.max(p.listenBest || 0, score) }));
  addPoint({ t: Date.now(), score, kind: 'listen', ref: id });
}
export function recordWordScore(id: string, word: string, score: number, engine: EngineId) {
  setSound(id, p => ({ ...p, words: { ...p.words, [word]: Math.max(p.words[word] || 0, score) } }));
  addPoint({ t: Date.now(), score, kind: 'word', ref: id, engine });
}
export function recordSentenceScore(id: string, idx: number, score: number, engine: EngineId) {
  setSound(id, p => ({ ...p, sentences: { ...p.sentences, [idx]: Math.max(p.sentences[idx] || 0, score) } }));
  addPoint({ t: Date.now(), score, kind: 'sentence', ref: id, engine });
}
/** Returns true if this result newly masters the sound. */
export function recordTest(id: string, score: number, passed: boolean, engine: EngineId): boolean {
  const before = soundProgress(id).mastered;
  setSound(id, p => ({
    ...p, testLast: score, testBest: Math.max(p.testBest || 0, score),
    stages: passed ? { ...p.stages, test: true } : p.stages,
    mastered: p.mastered || (passed ? Date.now() : undefined),
  }));
  addPoint({ t: Date.now(), score, kind: 'test', ref: id, engine });
  return passed && !before;
}

// ---------- reading ----------
export function recordReading(a: ReadingAttempt) {
  update('reading', [...state.reading, a].slice(-500));
  addPoint({ t: a.t, score: a.overall, kind: 'reading', ref: a.story, engine: a.engine });
}

function addPoint(p: ScorePoint) { update('points', [...state.points, p].slice(-3000)); }

// ---------- detailed statistics from an assessment ----------
const FINALS = new Set(['s', 'z', 't', 'd']);
export function learnFrom(a: Assessment) {
  if (a.engine === 'azure') {
    const ph = { ...state.phonemes };
    const pat = { ...state.patterns };
    const bump = (k: string) => { pat[k] = (pat[k] || 0) + 1; };
    for (const w of a.words) {
      if (!w.phonemes) continue;
      w.phonemes.forEach((p, i) => {
        const s = ph[p.p] ? { ...ph[p.p], conf: { ...ph[p.p].conf } } : { n: 0, sum: 0, conf: {} };
        s.n++; s.sum += p.score;
        if (p.heardAs && p.heardAs !== p.p && p.score < 70) s.conf[p.heardAs] = (s.conf[p.heardAs] || 0) + 1;
        ph[p.p] = s;
        if (i === w.phonemes!.length - 1 && FINALS.has(p.p)) {
          bump('final:n'); if (p.score < 60) bump('final:weak');
          if (p.p === 's' || p.p === 'z') { bump('finals:n'); if (p.score < 50) bump('finals:drop'); }
        }
      });
    }
    update('phonemes', ph);
    update('patterns', pat);
  } else {
    const pat = { ...state.patterns };
    for (const w of a.words) {
      pat['words:n'] = (pat['words:n'] || 0) + 1;
      if (w.status !== 'good') {
        pat['words:miss'] = (pat['words:miss'] || 0) + 1;
        // recognized as the same word minus a final s: a likely dropped ending
        if (w.heard && w.ref.endsWith('s') && w.heard === w.ref.slice(0, -1)) pat['finals:drop'] = (pat['finals:drop'] || 0) + 1;
        if (w.heard && w.ref.endsWith('ed') && (w.heard === w.ref.slice(0, -2) || w.heard === w.ref.slice(0, -1))) pat['ed:drop'] = (pat['ed:drop'] || 0) + 1;
      }
      if (w.ref.endsWith('s')) pat['finals:n'] = (pat['finals:n'] || 0) + 1;
      if (w.ref.endsWith('ed')) pat['ed:n'] = (pat['ed:n'] || 0) + 1;
    }
    update('patterns', pat);
  }
}

// ---------- activity time ----------
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let lastTick = 0;
export function useActivityClock() {
  useEffect(() => {
    lastTick = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible' && state.ready && now - lastTick < 90_000) {
        const k = today();
        update('activity', { ...state.activity, [k]: (state.activity[k] || 0) + Math.round((now - lastTick) / 1000) });
      }
      lastTick = now;
    }, 30_000);
    const vis = () => { lastTick = Date.now(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, []);
}
/** mark that the learner interacted, so idle tabs do not count as study time */
export function touch() { if (Date.now() - lastTick > 90_000) lastTick = Date.now(); }

// ---------- grammar ----------
export const GRAMMAR_PASS = 80;
export function setGrammar(id: string, p: Partial<GrammarProgress>) {
  const cur = state.grammar[id] || {};
  const next = { ...cur, ...p, t: Date.now() };
  if (p.best !== undefined) next.best = Math.max(cur.best || 0, p.best);
  if (p.scene !== undefined) next.scene = Math.max(cur.scene || 0, p.scene);
  update('grammar', { ...state.grammar, [id]: next });
}
/** collect a question answered wrong, or drop it once it has been answered right in a review */
export function grammarMiss(key: string, wrong: boolean) {
  const rest = state.gmiss.filter(k => k !== key);
  if (!wrong && rest.length === state.gmiss.length) return;
  update('gmiss', wrong ? [...rest, key].slice(-150) : rest);
}
/** returns true for a new record */
export function grammarRecord(game: string, v: number): boolean {
  const old = state.gbest[game];
  if (old !== undefined && old >= v) return false;
  update('gbest', { ...state.gbest, [game]: v });
  return old !== undefined;
}

// ---------- phrasal verbs ----------
export const PHRASAL_PASS = 80;
const setVerbs = (part: 'phrasal' | 'irr') => (id: string, p: PhrasalProgress) => {
  const cur = state[part][id] || {}, next = { ...cur, ...p };
  if (p.best !== undefined) next.best = Math.max(cur.best || 0, p.best);
  if (p.story !== undefined) next.story = Math.max(cur.story || 0, p.story);
  update(part, { ...state[part], [id]: next });
};
export const setPhrasal = setVerbs('phrasal'), setIrregular = setVerbs('irr');
/** wrong ones go on the list, right ones leave it */
const verbMarks = (part: 'pmiss' | 'imiss') => (m: Record<string, { ok: number; bad: number }>) => {
  const ks = Object.keys(m); if (!ks.length) return;
  update(part, [...state[part].filter(k => !m[k]), ...ks.filter(k => m[k].bad)].slice(-100));
};
export const phrasalMarks = verbMarks('pmiss'), irregularMarks = verbMarks('imiss');

// ---------- vocabulary ----------
/** how many unknown words are learned at a time */
export const SET_MAX = 10;
/** a word this strong is learned */
export const SET_GOAL = 5;
export function setKnown(k: string, on: boolean) {
  const next = { ...state.known };
  if (on) { next[k] = Date.now(); setLearning(k, false); if (state.vwait.includes(k)) waitWord(k, false); } else delete next[k];
  update('known', next);
}
/** put a word into the set or take it out; false when there is no room left */
export function setLearning(k: string, on: boolean): boolean {
  if (on === (k in state.vset)) return true;
  const next = { ...state.vset };
  if (!on) delete next[k];
  else {
    if (Object.keys(next).length >= SET_MAX) return false;
    next[k] = 0;
    if (state.vwait.includes(k)) waitWord(k, false);
    if (state.known[k]) { const rest = { ...state.known }; delete rest[k]; update('known', rest); }
  }
  update('vset', next);
  return true;
}
export function waitWord(k: string, on: boolean) { update('vwait', on ? [...state.vwait.filter(x => x !== k), k] : state.vwait.filter(x => x !== k)); }
/** a word from a text: into the set, or into the queue when the set is full; tapped again: out */
export function learnWord(k: string) {
  if (k in state.vset) { setLearning(k, false); fillSet(); }
  else if (state.vwait.includes(k)) waitWord(k, false);
  else if (!setLearning(k, true)) waitWord(k, true);
}
/** free places are taken by the words that wait */
export function fillSet() { while (state.vwait.length && Object.keys(state.vset).length < SET_MAX) { const k = state.vwait[0]; waitWord(k, false); setLearning(k, true); } }
/** after a game: words answered well grow stronger, the others weaker */
export function trainWords(delta: Record<string, number>) {
  const next = { ...state.vset };
  for (const [k, d] of Object.entries(delta)) if (k in next) next[k] = Math.max(0, Math.min(SET_GOAL, next[k] + d));
  update('vset', next);
}
/** the learned words leave the set and become known */
export function graduateWords(ks: string[]) {
  const set = { ...state.vset }, known = { ...state.known };
  for (const k of ks) { delete set[k]; known[k] = Date.now(); }
  update('vset', set); update('known', known); fillSet();
}

// ---------- level test ----------
export function setLevelRun(r: LevelRun | null) { update('lrun', r); }
export function addLevelResult(r: LevelResult) { update('ltest', [...state.ltest, r].slice(-60)); update('lrun', null); }

// ---------- course ----------
/** the level of the course; every section opens on it too */
export function setCourseLevel(l: Level) {
  update('plan', { ...state.plan, level: l });
  try { for (const k of ['level', 'vlevel', 'glevel', 'plevel', 'ilevel']) localStorage.setItem('accentlab.' + k, l); } catch { /* ignore */ }
}
export function giveSound(lesson: string, sound: string) {
  if (!state.plan.sounds[lesson]) update('plan', { ...state.plan, sounds: { ...state.plan.sounds, [lesson]: sound } });
}
export function markStep(lesson: string, step: StepId, v: 'done' | 'skip' | null) {
  const cur = { ...state.plan.done[lesson] };
  if (v) cur[step] = v; else delete cur[step];
  update('plan', { ...state.plan, done: { ...state.plan.done, [lesson]: cur } });
}

// ---------- settings ----------
export function setSettings(p: Partial<Settings>) { update('settings', { ...state.settings, ...p }); }

export async function resetAll() {
  await db.clearAll();
  state = { ...state, sounds: {}, reading: [], points: [], phonemes: {}, patterns: {}, activity: {}, known: {}, vset: {}, vwait: [], grammar: {}, gmiss: [], gbest: {}, phrasal: {}, pmiss: [], irr: {}, imiss: [], ltest: [], lrun: null, plan: EMPTY_PLAN, settings: state.settings };
  emit();
  db.set('settings', state.settings);
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data?: T; error?: string } {
  const [st, setSt] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    let alive = true;
    setSt({});
    fn().then(d => alive && setSt({ data: d }), e => alive && setSt({ error: String(e?.message || e) }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return st;
}

export const dayKey = today;

/** days in a row with at least a minute of study */
export function dayStreak(act: Record<string, number>): number {
  let n = 0; const d = new Date();
  if ((act[today()] || 0) < 60) d.setDate(d.getDate() - 1);
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if ((act[k] || 0) >= 60) { n++; d.setDate(d.getDate() - 1); } else break;
  }
  return n;
}
