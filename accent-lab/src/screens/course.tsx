import { useState } from 'react';
import Icon from '../components/Icon';
import { ErrorBox, Loading, Sheet } from '../components/ui';
import { LEVELS, LEVEL_NAME, type Level } from '../data/types';
import { enterLesson, insideLesson, leaveLesson, useCourse, type Lesson, type Step } from '../lib/course';
import { markStep, setCourseLevel, touch, useStore } from '../lib/store';
import { back, go } from '../router';
import { tr, trx } from '../i18n';
import type { SectionId } from '../components/Section';
import { TestFacts, TestStart } from './LevelTest';

const COLOR: Record<Step['id'], SectionId> = { s: 'sounds', w: 'words', g: 'grammar', r: 'reading' };

// ---------------------------------------------------------------- level
const ABOUT: Record<Level, [string, string]> = {
  A1: [tr('I’m starting from zero'), tr('I know a few words or nothing at all')],
  A2: [tr('I know the basics'), tr('I understand simple phrases')],
  B1: [tr('I can keep a conversation going'), tr('I talk about work and travel, with mistakes')],
  B2: [tr('I speak with confidence'), tr('I watch shows with subtitles')],
  C1: [tr('I’m fluent'), tr('I read and argue about complex things')],
  C2: [tr('I’m almost like a native speaker'), tr('I want the finest details')],
};
export function LevelList({ value, onPick }: { value?: Level; onPick: (l: Level) => void }) {
  return (
    <div className="lv-list">
      {LEVELS.map(l => <button key={l} aria-pressed={l === value} onClick={() => onPick(l)}><b className="lv-code">{l}</b><span className="grow"><b>{ABOUT[l][0]}</b><span>{ABOUT[l][1]}</span></span>{l === value ? <Icon name="check" /> : <Icon name="next" />}</button>)}
    </div>
  );
}
/** the first screen after the start page: the level test, or the level without a test */
export function FirstLevel() {
  const [open, setOpen] = useState(false);
  const last = useStore(s => s.ltest[s.ltest.length - 1]);
  const pick = (l: Level) => { setCourseLevel(l); window.scrollTo(0, 0); };
  return (
    <div className="screen lv-first">
      {last ? <>
        <h1>{tr('Your level is about {0}', last.level)}</h1>
        <p className="lead">{tr('The lessons and all sections will open at this level. You can change it any time.')}</p>
        <button className="btn primary block lt-main" onClick={() => pick(last.level)}>{tr('Start from level {0}', last.level)}</button>
      </> : <>
        <h1>{tr('Let’s find your level')}</h1>
        <p className="lead">{tr('We’ll put lessons together for your level.')}</p>
        <TestFacts />
        <TestStart />
      </>}
      <div className="lt-other">
        <button className="btn block" onClick={() => setOpen(true)}>{last ? tr('Choose another level') : tr('I know my level')}</button>
        {!last && <button className="btn block" onClick={() => pick('A1')}>{tr('[level]I’m starting from zero')}</button>}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} label={tr('My level')}>
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>{tr('How much English do you know?')}</h2>
        <LevelList value={last?.level} onPick={pick} />
      </Sheet>
    </div>
  );
}
export function LevelButton() {
  const level = useStore(s => s.plan.level);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="lv-chip" onClick={() => setOpen(true)} aria-label={tr('My level: {0}. Change', level || 'A1')}>{trx('Level {0}', <b>{level || 'A1'}</b>)}</button>
      <Sheet open={open} onClose={() => setOpen(false)} label={tr('My level')}>
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>{tr('My level')}</h2>
        <LevelList value={level} onPick={l => { setCourseLevel(l); setOpen(false); }} />
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => { setOpen(false); go('/test'); }}>{tr('Take the level test')}</button>
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------- one lesson: four steps in order
export function LessonCard({ lesson, total }: { lesson: Lesson; total: number }) {
  const next = lesson.steps.find(s => !s.done);
  const open = (s: Step) => { touch(); enterLesson(lesson); go(s.href); };
  const mins = lesson.steps.filter(s => !s.done).reduce((a, s) => a + s.min, 0);
  return (
    <section className="ls" aria-label={tr('Lesson {0}', lesson.n)}>
      <div className="ls-top"><span>{tr('Lesson {0} of {1}', lesson.n, total)}</span>{next && <span>{tr('about {0} min', mins)}</span>}</div>
      <h2 lang="en">{lesson.title}</h2>
      <ol className="ls-steps">
        {lesson.steps.map((s, i) => (
          <li key={s.id} className={`c-${COLOR[s.id]}${s.done ? ' done' : ''}${s === next ? ' now' : ''}`}>
            <button className="ls-step" onClick={() => open(s)}>
              <span className="ls-n">{s.done ? <Icon name="check" /> : i + 1}</span>
              <span className="grow"><b>{s.name}</b><span>{s.what}</span></span>
              {s.part && <span className="ls-part">{s.part}</span>}
              {s.skipped && <span className="ls-part">{tr('skipped')}</span>}
            </button>
          </li>
        ))}
      </ol>
      {next ? <>
        <button className="ls-go" onClick={() => open(next)}>{lesson.started ? tr('Continue: {0}', next.name.toLowerCase()) : tr('Start the lesson')}<Icon name="play" /></button>
        {lesson.started && <button className="ls-skip" onClick={() => { touch(); markStep(lesson.key, next.id, 'skip'); }}>{tr('Skip this step')}</button>}
      </> : <p className="ls-end"><Icon name="check" />{tr('Lesson finished')}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- all lessons of a level
export function CoursePage({ level, n }: { level?: string; n?: string }) {
  const c = useCourse();
  const mine = useStore(s => s.plan.level) || 'A1';
  const [lv, setLv] = useState<Level>(LEVELS.includes(level as Level) ? level as Level : mine);
  const one = n && c.lesson ? c.lesson(lv, Number(n)) : null;
  const list = c.list?.(lv) || [];
  const cur = list.find(x => !x.finished);
  return (
    <div className="screen">
      <div className="lesson-head"><button className="icon-btn" onClick={() => back(n ? '/course' : '/home')} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{one ? tr('Lesson {0}', one.n) : tr('All lessons')}</h1></div></div>
      {c.error && <ErrorBox text={c.error} onRetry={() => location.reload()} />}
      {!c.data && !c.error && <Loading lines={5} />}
      {one && <LessonCard lesson={one} total={list.length} />}
      {c.data && !n && <>
        <LevelTabs value={lv} onPick={setLv} />
        <p className="lv-name">{trx('{0}: {1} lessons', LEVEL_NAME[lv], list.length)}</p>
        <div className="g-list">
          {list.map(x => (
            <button key={x.key} className={`g-row${x.finished ? ' done' : ''}`} onClick={() => go(`/course/${lv}/${x.n}`)}>
              <span className="g-row-mark">{x.finished ? <Icon name="check" size={18} /> : <small>{x.n}</small>}</span>
              <span className="grow"><b lang="en">{x.title}</b><span className="g-row-k">{x.steps.find(s => s.id === 'g')!.what}</span></span>
              {x === cur && <span className="pill accent">{x.started ? tr('Continue') : tr('Next')}</span>}
            </button>
          ))}
        </div>
      </>}
    </div>
  );
}

/** the same level switch in every section */
export function LevelTabs({ value, onPick }: { value: Level | null; onPick: (l: Level) => void }) {
  return <div className="lv-tabs" role="tablist" aria-label={tr('Level')}>{LEVELS.map(l => <button key={l} role="tab" aria-selected={l === value} onClick={() => onPick(l)}>{l}</button>)}</div>;
}

// ---------------------------------------------------------------- "step finished, go on" inside a lesson
export function StepBanner({ path }: { path: string }) {
  const c = useCourse(), at = insideLesson();
  const l = at && c.lesson ? c.lesson(at.level, at.n) : null;
  const here = l?.steps.find(s => s.href === path);
  if (!l || !here?.done || here.skipped) return null;
  const next = l.steps.find(s => !s.done);
  return (
    <div className="step-ok" role="status">
      <Icon name="check" />
      <span className="grow">{next ? tr('Step finished') : tr('Lesson {0} finished!', l.n)}</span>
      <button onClick={() => { if (next) location.replace('#' + next.href); else { leaveLesson(); go('/home'); } window.scrollTo(0, 0); }}>{next ? tr('Next: {0}', next.name.toLowerCase()) : tr('Home')}<Icon name="next" /></button>
    </div>
  );
}
