// The course: lessons in order, each with four steps in order (a sound, ten words, a rule, a text).
import { useMemo } from 'react';
import { loadCourse, loadLibrary, loadSounds, type CourseLesson } from '../data/load';
import { LEVELS, type Level, type SoundNode, type StoryMeta } from '../data/types';
import { tr } from '../i18n';
import { loadGrammarIndex } from './grammar';
import { getState, giveSound, GRAMMAR_PASS, STAGES, useAsync, useStore, type SoundProgress, type StepId } from './store';

export interface Step { id: StepId; name: string; what: string; href: string; done: boolean; skipped: boolean; part?: string; min: number }
export interface Lesson { key: string; level: Level; n: number; title: string; steps: Step[]; finished: boolean; started: boolean; sound?: string }
export const lessonKey = (l: Level, n: number) => `${l}-${n}`;

/** went through the whole lesson of a sound, up to its test */
export const soundDone = (p?: SoundProgress) => !!p && (!!p.mastered || p.testLast !== undefined);
/** the sound to take next: the first one whose lesson is not finished */
export const nextSound = (nodes: SoundNode[], sounds: Record<string, SoundProgress>) => nodes.find(n => !soundDone(sounds[n.id])) || nodes.find(n => !sounds[n.id]?.mastered);

export interface CourseData { course: Record<Level, CourseLesson[]>; nodes: SoundNode[]; lib: Record<string, StoryMeta>; rules: Record<string, string> }
const load = (): Promise<CourseData> => Promise.all([loadCourse(), loadSounds(), loadLibrary(), loadGrammarIndex()]).then(([course, s, lib, g]) => ({
  course, nodes: s.nodes, lib: Object.fromEntries(lib.map(x => [x.id, x])), rules: Object.fromEntries(Object.values(g).flat().map(t => [t.id, t.t])),
}));

/** builds lessons from the saved progress */
export function useCourse() {
  const { data, error } = useAsync(load, []);
  const plan = useStore(s => s.plan), sounds = useStore(s => s.sounds), grammar = useStore(s => s.grammar), reading = useStore(s => s.reading);
  return useMemo(() => {
    if (!data) return { error };
    const read: Record<string, Set<string>> = {};
    for (const a of reading) (read[a.story] ||= new Set()).add(a.scope);
    const taken = new Set(Object.values(plan.sounds));
    const free = data.nodes.find(n => !taken.has(n.id) && !soundDone(sounds[n.id]));
    const lesson = (level: Level, n: number): Lesson | null => {
      const c = data.course[level]?.[n - 1];
      if (!c) return null;
      const key = lessonKey(level, n), by = plan.done[key] || {};
      const node = plan.sounds[key] ? data.nodes.find(x => x.id === plan.sounds[key]) : free;
      const steps: Step[] = [];
      const add = (id: StepId, name: string, what: string, href: string, done: boolean, min: number, part?: string) =>
        steps.push({ id, name, what, href, min, done: done || !!by[id], skipped: !done && by[id] === 'skip', part: done || by[id] ? undefined : part });
      if (node) {
        const p = sounds[node.id], k = p ? STAGES.filter(s => p.stages[s.id]).length : 0;
        add('s', tr('Sound'), tr('/{0}/ as in {1}', node.symbol, node.key), `/sounds/${node.id}`, soundDone(p), 6, k ? tr('{0} of {1}', k, STAGES.length) : undefined);
      }
      add('w', tr('[step]Words'), c.w.slice(0, 3).map(w => w.split('|')[1]).join(', ') + '…', `/words/lesson/${level}/${n}`, false, 6);
      const best = grammar[c.g]?.best;
      add('g', tr('Rule'), data.rules[c.g] || '', `/grammar/${c.g}`, (best || 0) >= GRAMMAR_PASS, 7, best !== undefined ? `${best}%` : grammar[c.g]?.read ? tr('Started') : undefined);
      const paras = data.lib[c.r]?.paras || 1, got = read[c.r], np = got ? [...got].filter(x => x.startsWith('p')).length : 0;
      add('r', tr('Reading'), c.t, `/reading/${c.r}`, !!got && (np >= paras || got.has('all')), Math.max(3, (data.lib[c.r]?.minutes || 1) * 3), np ? tr('{0} of {1}', np, paras) : undefined);
      return { key, level, n, title: c.t, steps, finished: steps.every(s => s.done), started: steps.some(s => s.done || s.part), sound: node?.id };
    };
    const list = (level: Level) => data.course[level].map((_, i) => lesson(level, i + 1)!);
    const current = (level: Level) => list(level).find(x => !x.finished) || null;
    const finished = () => LEVELS.reduce((k, l) => k + list(l).filter(x => x.finished).length, 0);
    return { data, lesson, list, current, finished };
  }, [data, error, plan, sounds, grammar, reading]);
}

// ---------------------------------------------------------------- the lesson the learner is inside now
const CTX = 'accentlab.lesson';
export function enterLesson(l: Lesson) {
  if (l.sound) giveSound(l.key, l.sound);
  try { sessionStorage.setItem(CTX, l.key); } catch { /* ignore */ }
}
export function insideLesson(): { level: Level; n: number } | null {
  try {
    const m = /^([ABC][12])-(\d+)$/.exec(sessionStorage.getItem(CTX) || '');
    return m ? { level: m[1] as Level, n: Number(m[2]) } : null;
  } catch { return null; }
}
export function leaveLesson() { try { sessionStorage.removeItem(CTX); } catch { /* ignore */ } }
export const courseLevel = (): Level => getState().plan.level || 'A1';
