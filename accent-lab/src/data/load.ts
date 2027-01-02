import type { Level, SoundsData, Story, StoryMeta, VocabItem, WordMap } from './types';
import { key } from '../lib/text';
import { LANG, tr } from '../i18n';

const base = import.meta.env.BASE_URL;
export const url = (p: string) => base + p.replace(/^\//, '');

const cache = new Map<string, Promise<unknown>>();
function getJSON<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    const p = fetch(url(path)).then(r => {
      if (!r.ok) throw new Error(tr('Could not load {0} ({1})', path, r.status));
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path) as Promise<T>;
}

/** texts of a data file in the interface language: { English: translation }. Without them the English ones are shown. */
export const loadLocal = (name: string): Promise<Record<string, string>> => LANG === 'en' ? Promise.resolve({}) : getJSON<Record<string, string>>(`data/${LANG}/${name}.json`).catch(() => ({}));
/** the same for words; the English interface takes the Russian ones: the games need them to keep words with the same meaning apart */
const loadWords = (name: string) => getJSON<Record<string, string>>(`data/${LANG === 'en' ? 'ru' : LANG}/${name}.json`).catch(() => ({} as Record<string, string>));

let sounds: Promise<SoundsData> | null = null;
const TEXTS = ['name', 'category', 'tongue', 'lips', 'jaw', 'voicing', 'airflow', 'feel', 'note', 'contrast'] as const;
export function loadSounds(): Promise<SoundsData> {
  if (LANG === 'en') return getJSON<SoundsData>('data/sounds.json');
  return sounds ||= Promise.all([getJSON<SoundsData>('data/sounds.json'), loadLocal('sounds')]).then(([d, ru]) => ({
    ...d,
    sections: d.sections.map(s => ({ ...s, title: ru[s.title] ?? s.title, blurb: ru[s.blurb] ?? s.blurb })),
    nodes: d.nodes.map(n => { const o = { ...n }; for (const k of TEXTS) o[k] = ru[n[k]] ?? n[k]; return o; }),
  })).catch(e => { sounds = null; throw e; });
}
export const loadLibrary = () => getJSON<StoryMeta[]>('data/stories/index.json');
export const loadStory = (id: string) => Promise.all([getJSON<Story>(`data/stories/${id}.json`), loadLocal('gloss')]).then(([s, ru]) => {
  for (const g of s.gloss || []) g.r = ru[`${g.w}|${g.d}`];
  if (!s.keys) s.keys = s.paragraphs.flatMap(p => p.sents.flatMap(x => x.toks.flatMap(t => t.n.map(key))));
  return s;
});
/** topics of phrasal verbs of a level (shapes: lib/phrasal.ts) */
export const loadPhrasalFile = <T>(name: string) => getJSON<T>(`data/phrasal/${name}.json`);
/** groups of irregular verbs of a level (shapes: lib/irregular.ts) */
export const loadIrregularFile = <T>(name: string) => getJSON<T>(`data/irregular/${name}.json`);
export const loadWordMap = () => getJSON<WordMap>('data/words.json');
/** words of the texts: [check, ref, ...confusable words] (see WordCheck) */
export const loadCheckMap = () => getJSON<Record<string, (string | number)[]>>('data/checks.json');
export const loadDurations = () => getJSON<Record<string, number>>('data/audio.json');
export const loadVocabIndex = () => getJSON<Record<Level, number>>('data/vocab/index.json');
export const loadVocab = (l: Level) => getJSON<VocabItem[]>(`data/vocab/${l}.json`);
/** words and senses that only the texts have; k is their key, l the lowest level of a text with them */
export const loadTextWords = () => getJSON<(VocabItem & { k: string; l: Level })[]>('data/vocab/texts.json');
/** their translations: { 'word|definition': translation } */
export const loadTextTr = () => loadWords('gloss');
/** translations of a level's words: { 'word|part of speech': translation } */
export const loadVocabTr = (l: Level) => loadWords(`vocab-${l}`);
/** the lessons of every level: text id, its title, grammar topic, ten words 'LEVEL|word|part of speech' */
export interface CourseLesson { r: string; t: string; g: string; w: string[] }
export const loadCourse = () => getJSON<Record<Level, CourseLesson[]>>('data/course.json');
