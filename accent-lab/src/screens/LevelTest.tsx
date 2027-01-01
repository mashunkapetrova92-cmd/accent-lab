// The level test: 30 questions from A1 to C2, the approximate level, and the start of the course at it.
import { Fragment, useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { ErrorBox, Loading, PlayButton, Sheet } from '../components/ui';
import { LEVELS, type Level } from '../data/types';
import { loadGrammarIndex } from '../lib/grammar';
import { SKIP, TOTAL, loadTest, nextVariant, order, place, score, tooHard, type TestItem } from '../lib/leveltest';
import { addLevelResult, setCourseLevel, setLevelRun, touch, useAsync, useStore, type LevelResult, type LevelRun } from '../lib/store';
import { stop } from '../lib/audio';
import { back, go } from '../router';
import { Gapped } from './grammar/parts';
import { LevelList } from './course';
import { LOCALE, tr } from '../i18n';

const date = (t: number) => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const MONTH = 30 * 86400_000;

// ---------------------------------------------------------------- ways into the test
export function TestFacts() {
  return (
    <ul className="lt-facts">
      <li><Icon name="check" />{tr('30 questions, about 15–20 minutes')}</li>
      <li><Icon name="check" />{tr('Grammar, words, reading and listening')}</li>
      <li><Icon name="check" />{tr('The questions get harder. If you don’t know the answer, press “I don’t know”')}</li>
    </ul>
  );
}
function begin() { touch(); setLevelRun({ v: nextVariant(), seed: Math.floor(Math.random() * 2 ** 31), a: [], t: Date.now() }); go('/test/run'); }
export function TestStart() {
  const run = useStore(s => s.lrun);
  if (!run?.a.length) return <button className="btn primary block lt-main" onClick={begin}>{tr('Start the test')}</button>;
  return (
    <>
      <button className="btn primary block lt-main" onClick={() => go('/test/run')}>{tr('Continue: question {0} of {1}', run.a.length + 1, TOTAL)}</button>
      <button className="btn ghost block" onClick={begin}>{tr('Start over')}</button>
    </>
  );
}
/** the line in the list of sections */
export function TestRow() {
  const last = useStore(s => s.ltest[s.ltest.length - 1]), run = useStore(s => s.lrun);
  const text = run?.a.length ? tr('Not finished: question {0} of {1}', run.a.length + 1, TOTAL)
    : !last ? tr('30 questions, and you’ll know your level')
    : Date.now() - last.t > MONTH ? tr('Time to check again: last time it was {0}', last.level)
    : tr('Last result: {0}, {1}', last.level, date(last.t));
  return <button className="g-row sec" onClick={() => go('/test')}><span className="sign lt-sign" aria-hidden="true">A–C</span><span className="grow"><b>{tr('Level test')}</b><span className="g-row-k">{text}</span></span><Icon name="next" /></button>;
}
export function TestHistory({ max = 5 }: { max?: number }) {
  const all = useStore(s => s.ltest);
  return <>{[...all].reverse().slice(0, max).map(r => <button key={r.t} className="g-row" onClick={() => go(`/test/result/${r.t}`)}><b className="lv-code">{r.level}</b><span className="grow"><b>{date(r.t)}</b><span className="g-row-k">{tr('Right answers: {0} of {1}', r.a.filter(x => x === 0).length, TOTAL)}</span></span><Icon name="next" /></button>)}</>;
}

export default function LevelTest({ page, at }: { page?: string; at?: string }) {
  const run = useStore(s => s.lrun), all = useStore(s => s.ltest);
  if (page === 'run' && run) return <Run run={run} />;
  const res = page === 'result' ? all.find(r => String(r.t) === at) || all[all.length - 1] : null;
  if (res) return <Result r={res} />;
  return (
    <div className="screen">
      <Head title={tr('Level test')} />
      <p className="lead lt-lead">{all.length ? tr('Take it once a month or so: each time the questions are different.') : tr('You’ll see your approximate level and start with the lessons that fit it.')}</p>
      <TestFacts />
      <TestStart />
      {all.length > 0 && <><h2 className="section-title">{tr('Your results')}</h2><div className="g-list"><TestHistory max={60} /></div></>}
    </div>
  );
}
const Head = ({ title }: { title: string }) => <div className="lesson-head"><button className="icon-btn" onClick={() => back('/home')} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{title}</h1></div></div>;

// ---------------------------------------------------------------- questions
const TASK: Record<TestItem['k'], string> = { g: tr('Fill in the gap'), v: tr('Which word is missing?'), r: tr('Read and answer'), l: tr('Listen and answer') };
function Run({ run }: { run: LevelRun }) {
  const { data, error } = useAsync(() => loadTest(run.v), [run.v]);
  const [go_on, setGoOn] = useState(-1);
  const i = run.a.length;
  useEffect(() => { window.scrollTo(0, 0); stop(); }, [i]);
  const finish = (a: number[], tx?: number) => {
    const { th, level } = score(a), t = Date.now();
    addLevelResult({ t, v: run.v, seed: run.seed, a, th, level, tx });
    location.replace(`#/test/result/${t}`);
  };
  const answer = (x: number, text: boolean) => {
    touch();
    const a = [...run.a, x], tx = (run.tx || 0) + (text ? 1 : 0);
    if (a.length >= TOTAL) finish(a, tx); else setLevelRun({ ...run, a, tx });
  };
  const top = (
    <div className="g-bar-row">
      <button className="icon-btn" onClick={() => back('/test')} aria-label={tr('Leave. The answers will be saved')}><Icon name="close" /></button>
      <div className="g-bar lt"><i style={{ width: `${i / TOTAL * 100}%` }} /></div>
      <span className="lt-n">{Math.min(i + 1, TOTAL)}/{TOTAL}</span>
    </div>
  );
  if (error) return <div className="screen">{top}<ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!data) return <div className="screen">{top}<Loading lines={3} /></div>;
  if (go_on !== i && tooHard(run.a)) return (
    <div className="screen">{top}
      <div className="lt-stop">
        <h1>{tr('The next questions are harder')}</h1>
        <p className="lead">{tr('We can already see your level. Finish here or try the rest?')}</p>
        <button className="btn primary block" onClick={() => finish(run.a, run.tx)}>{tr('Show my level')}</button>
        <button className="btn block" onClick={() => setGoOn(i)}>{tr('Try the rest')}</button>
      </div>
    </div>
  );
  return <div className="screen">{top}<Question key={i} q={data[i]} o={order(run.seed, i, data[i].o.length)} onAnswer={answer} /></div>;
}
function Turns({ s }: { s: [string, string][] }) {
  const two = new Set(s.map(x => x[0])).size > 1;
  return <div className="lt-text" lang="en">{s.map(([w, t], k) => <p key={k}>{two && <b>{w === 'M' ? 'Man: ' : 'Woman: '}</b>}{t}</p>)}</div>;
}
function Question({ q, o, onAnswer }: { q: TestItem; o: number[]; onAnswer: (x: number, text: boolean) => void }) {
  const [sel, setSel] = useState<number | null>(null), [text, setText] = useState(false);
  const gap = q.k === 'g' || q.k === 'v';
  return (
    <div className="lt-q">
      <div className="g-task">{TASK[q.k]}</div>
      {q.t && <div className="lt-text" lang="en"><p>{q.t}</p></div>}
      {q.s && (text ? <Turns s={q.s} /> : (
        <div className="lt-listen">
          <PlayButton clip={q.c || null} label={tr('Listen')} />
          <div className="grow"><span>{tr('You can listen more than once')}</span><button onClick={() => { stop(); setText(true); }}>{tr('I can’t listen now: show the text')}</button></div>
        </div>
      ))}
      {gap ? <div lang="en"><Gapped q={q.q} value={sel === null ? undefined : q.o[sel]} /></div> : <h2 className="lt-ask" lang="en">{q.q}</h2>}
      <div className="g-opts" role="radiogroup" lang="en">
        {o.map(k => <button key={k} className="g-opt" role="radio" aria-checked={sel === k} onClick={() => { touch(); setSel(k); }}>{q.o[k]}</button>)}
      </div>
      <div className="lt-foot">
        <button className="btn" onClick={() => onAnswer(SKIP, text)}>{tr('I don’t know')}</button>
        <button className="btn primary" disabled={sel === null} onClick={() => onAnswer(sel!, text)}>{tr('[test]Next')}</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- result
const SKILLS: [string, TestItem['k']][] = [[tr('Grammar'), 'g'], [tr('[step]Words'), 'v'], [tr('Reading'), 'r'], [tr('Listening'), 'l']];
function Result({ r }: { r: LevelResult }) {
  const { data, error } = useAsync(() => loadTest(r.v), [r.v]);
  const { data: topics } = useAsync(loadGrammarIndex, []);
  const all = useStore(s => s.ltest), mine = useStore(s => s.plan.level);
  const [open, setOpen] = useState(false);
  const prev = all[all.indexOf(r) - 1];
  const start = (l: Level) => { setCourseLevel(l); go('/home'); };
  const top = LEVELS.indexOf(r.level);
  // rules missed at the level or below it, the easiest first
  const rules = useMemo(() => {
    if (!data || !topics) return [];
    const name = new Map(LEVELS.flatMap(l => topics[l]).map(t => [t.id, t.t]));
    return r.a.flatMap((x, i) => x !== 0 && data[i]?.g && LEVELS.indexOf(data[i].l) <= top && name.has(data[i].g!) ? [{ id: data[i].g!, l: data[i].l, t: name.get(data[i].g!)! }] : []);
  }, [data, topics, r, top]);
  const wrong = data ? r.a.map((x, i) => ({ x, i, q: data[i] })).filter(w => w.x !== 0 && w.q) : [];
  return (
    <div className="screen">
      <Head title={tr('Level test')} />
      <section className="lt-res">
        <p>{tr('Your approximate level')}</p>
        <div className="lt-big">{r.level}</div>
        <p className="lt-about">{CAN[r.level]}</p>
        <div className="lt-scale" aria-hidden="true"><div><i style={{ left: `${place(r.th) * 100}%` }} /></div>{LEVELS.map(l => <span key={l} className={l === r.level ? 'on' : ''}>{l}</span>)}</div>
        {prev && <p className="lt-prev">{tr('Last time: {0}, {1}', prev.level, date(prev.t))}</p>}
      </section>
      <button className="btn primary block lt-main" onClick={() => start(r.level)}>{mine === r.level ? tr('Go on at level {0}', r.level) : tr('Start from level {0}', r.level)}</button>
      <button className="btn block" onClick={() => setOpen(true)}>{tr('Choose another level')}</button>
      <p className="lt-note">{tr('The lessons and all sections will open at this level. This is an estimate from {0} questions, not an official certificate.', r.a.length)}</p>

      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {data && <>
        <h2 className="section-title">{tr('Right answers')}</h2>
        <div className="card lt-skills">
          {SKILLS.map(([n, k]) => {
            const mineK = r.a.filter((_, i) => data[i]?.k === k).length, ok = r.a.filter((x, i) => x === 0 && data[i]?.k === k).length;
            return <div key={k}><span>{k === 'l' && r.tx ? tr('Listening (with the text)') : n}</span><div className="bar"><i style={{ width: `${mineK ? ok / mineK * 100 : 0}%` }} /></div><b>{ok}<small>/{mineK}</small></b></div>;
          })}
        </div>
      </>}
      {rules.length > 0 && <>
        <h2 className="section-title">{tr('Rules to repeat')}</h2>
        <div className="g-list">{rules.map(x => <button key={x.id} className="g-row" onClick={() => go(`/grammar/${x.id}`)}><b className="lv-code">{x.l}</b><span className="grow"><b>{x.t}</b></span><Icon name="next" /></button>)}</div>
      </>}
      {wrong.length > 0 && (
        <details className="fold" style={{ marginTop: 18 }}><summary><span className="grow">{tr('My mistakes: {0}', wrong.length)}</span></summary>
          {wrong.map(({ x, i, q }) => <Mistake key={i} q={q} x={x} n={i + 1} />)}
        </details>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} label={tr('My level')}>
        <h2 style={{ fontSize: 24, marginBottom: 12 }}>{tr('My level')}</h2>
        <LevelList value={mine || r.level} onPick={start} />
      </Sheet>
    </div>
  );
}
function Mistake({ q, x, n }: { q: TestItem; x: number; n: number }) {
  const gap = q.k === 'g' || q.k === 'v', parts = q.q.split('___');
  return (
    <div className="lt-miss">
      <div className="lt-miss-n">{n} · {q.l}</div>
      {q.t && <div className="lt-text" lang="en"><p>{q.t}</p></div>}
      {q.s && <><div className="lt-listen sm"><PlayButton clip={q.c || null} label={tr('Listen')} /></div><Turns s={q.s} /></>}
      {gap ? <p lang="en">{parts.map((p, k) => <Fragment key={k}>{p}{k < parts.length - 1 && <b className="ok">{q.o[0]}</b>}</Fragment>)}</p> : <><p lang="en"><b>{q.q}</b></p><p lang="en" className="ok">{q.o[0]}</p></>}
      <p className="lt-yours">{x === SKIP ? tr('You answered “I don’t know”') : <>{tr('Your answer:')}{' '}<span lang="en">{q.o[x]}</span></>}</p>
    </div>
  );
}
/** what a learner of the level can do, after the global scale of the Common European Framework */
const CAN: Record<Level, string> = {
  A1: tr('You understand simple phrases, can introduce yourself and ask easy questions.'),
  A2: tr('You manage everyday situations: shopping, family, work, directions.'),
  B1: tr('You get by on a trip, follow clear speech and can tell a story or explain a plan.'),
  B2: tr('You talk freely with native speakers and understand the main ideas of difficult texts.'),
  C1: tr('You speak fluently, understand long texts and catch hidden meaning.'),
  C2: tr('You understand practically everything and express the finest shades of meaning.'),
};
