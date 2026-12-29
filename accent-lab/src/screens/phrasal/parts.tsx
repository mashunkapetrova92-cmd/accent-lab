import { Fragment, useEffect, useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton } from '../../components/ui';
import { playClip } from '../../lib/audio';
import { partQuestion, type PartQ, type Verb } from '../../lib/phrasal';
import { touch } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { brief, decoys, meaning, type Entry } from '../../lib/vocab';
import { ChoiceButtons, Feedback, Rich } from '../grammar/parts';
import { LANG, tr } from '../../i18n';

/** how the verb is used: sth and sb in grey */
export function Form({ f }: { f: string }) {
  return <span className="pv-form" lang="en">{f.split(' = ').map((s, i) => <Fragment key={i}>{i > 0 && <span className="or">{tr('or')}</span>}<span>{s.split(/(\(?\b(?:sth|sb)\b\)?)/).map((x, k) => k % 2 ? <i key={k}>{x}</i> : x)}</span></Fragment>)}</span>;
}

/** everything about one verb */
export function VerbCard({ v }: { v: Verb }) {
  return (
    <article className="pv-card">
      <div className="row">
        <div className="grow"><h3 lang="en">{v.w}</h3><span className="ipa">{v.i}</span></div>
        {v.c && <><PlayButton clip={v.c} label={tr('Play {0}', v.w)} /><PlayButton clip={v.c} slow label={tr('Play {0} slowly', v.w)} /></>}
      </div>
      <p className="pv-mean">{meaning(v.entry)}</p>
      {LANG === 'ru' && <p className="pv-def" lang="en">{v.d}</p>}
      {v.f && <p className="pv-use"><Form f={v.f} /></p>}
      <ul className="pv-ex">{v.e.map((e, i) => <li key={i} lang="en">{v.ec?.[i] && <PlayButton clip={v.ec[i]} label={tr('Play the example')} />}<span><Rich t={e} /></span></li>)}</ul>
    </article>
  );
}

// ---------------------------------------------------------------- questions
export type Kind = 'mean' | 'listen' | 'part' | 'gap' | 'order';
export interface Q { t: Kind; v: Verb; o: Entry[]; p?: PartQ }
const TASK: Record<Kind, string> = { mean: tr('What does it mean?'), listen: tr('Listen. What does it mean?'), part: tr('Which small word is missing?'), gap: tr('Finish the sentence'), order: tr('Where does the small word go?') };
/** a question of the kind asked for, or the nearest one possible for this verb */
export function question(t: Kind, v: Verb, set: Verb[], pool: Entry[]): Q {
  const p = t === 'part' ? partQuestion(v) : null;
  if (t === 'part' && !p) t = 'gap';
  if (t === 'order' && !v.o) t = 'gap';
  if (t === 'gap' && !v.entry.x.g) t = 'mean';
  if (t === 'listen' && !v.c) t = 'mean';
  return { t, v, p: p || undefined, o: t === 'part' || t === 'order' ? [] : [v.entry, ...decoys(v.entry, set.filter(x => x !== v).map(x => x.entry), pool, 3)] };
}
export function Question({ q, onDone, again }: { q: Q; onDone: (ok: boolean) => void; again?: boolean }) {
  const { t, v } = q, e = v.entry;
  const [picked, setPicked] = useState<string | null>(null);
  const c = useMemo(() => ({ q: '', w: '', o: t === 'part' ? q.p!.o : t === 'order' ? v.o! : q.o.map(x => t === 'gap' ? x.x.w : brief(x)) }), [q, t, v]);
  useEffect(() => { if (t === 'listen') playClip(v.c!).catch(() => {}); }, [t, v]);
  const right = c.o[0], ok = picked === null ? null : picked === right;
  const pick = (o: string) => { touch(); setPicked(o); if (t !== 'listen' && v.c) playClip(v.c).catch(() => {}); };
  const g = e.x.g;
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{TASK[t]}</span>{again && <span className="pill">{tr('Second try')}</span>}</div>
      {t === 'mean' && <div className="vs-word"><div className="grow"><h2 lang="en">{v.w}</h2><span className="ipa">{v.i}</span></div>{v.c && <PlayButton clip={v.c} label={tr('Play {0}', v.w)} />}</div>}
      {t === 'listen' && <div className="vs-ear"><PlayButton clip={v.c!} label={tr('Play')} /><PlayButton clip={v.c!} slow label={tr('Play slowly')} /></div>}
      {t === 'part' && <><p className="g-q pv-big" lang="en">{q.p!.verb} <span className={`g-gap${ok === null ? '' : ' ok'}`}>{ok === null ? '\u00a0' : right}</span></p><p className="vs-hint">{meaning(e)}</p></>}
      {t === 'gap' && g && <><p className="g-q" lang="en" style={{ marginBottom: 8 }}>{g[0]}<span className={`g-gap${ok === null ? '' : ' ok'}`}>{ok === null ? '\u00a0' : g[1]}</span>{g[2]}</p><p className="vs-hint">{meaning(e)}</p></>}
      {t === 'order' && <><p className="g-q pv-big" lang="en">{v.w}</p><p className="vs-hint">{meaning(e)}</p></>}
      <ChoiceButtons c={c} picked={picked} onPick={pick} />
      {ok !== null && <Feedback ok={ok} onNext={() => onDone(ok)}>
        <p><b lang="en">{v.w}</b> <span className="ipa">{v.i}</span></p>
        {t === 'order' ? <p>{v.f.startsWith(v.w + ' ') ? tr('This verb never splits.') : tr('Me, him, it, them always go in the middle.')}</p> : <p>{meaning(e)}</p>}
        <p lang="en"><Rich t={v.e[t === 'order' ? 1 : 0]} /></p>
      </Feedback>}
    </div>
  );
}

/** the way through a topic: recognize it, choose the small word, use it, put the object in its place */
export function plan(set: Verb[], pool: Entry[]): Q[] {
  const ask = (vs: Verb[], t: (i: number) => Kind) => shuffle(vs).map((v, i) => question(t(i), v, set, pool));
  return [...ask(set, i => i % 2 ? 'listen' : 'mean'), ...ask(set, () => 'part'), ...ask(set, () => 'gap'), ...ask(shuffle(set.filter(v => v.o)).slice(0, 4), () => 'order')];
}
export type Marks = Record<string, { ok: number; bad: number }>;
/** a line of questions; a mistake comes back a little later */
export function Trainer({ make, set, pool, onFinish }: { make: () => Q[]; set: Verb[]; pool: Entry[]; onFinish: (right: number, total: number, m: Marks) => void }) {
  const [list, setList] = useState<{ q: Q; again?: boolean }[]>(() => make().map(q => ({ q })));
  const [i, setI] = useState(0);
  const [marks, setMarks] = useState<Marks>({});
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState(0); // wrong on the first try
  const s = list[i];
  const done = (ok: boolean) => {
    const k = s.q.v.key, m = { ...marks, [k]: { ok: (marks[k]?.ok || 0) + (ok ? 1 : 0), bad: (marks[k]?.bad || 0) + (ok ? 0 : 1) } };
    const next = list.slice(); if (!ok) next.splice(Math.min(next.length, i + 4), 0, { q: question(s.q.t, s.q.v, set, pool), again: true });
    const bad = missed + (!ok && !s.again ? 1 : 0); setMissed(bad);
    setMarks(m); setList(next); setStreak(ok ? streak + 1 : 0); window.scrollTo(0, 0);
    if (i + 1 >= next.length) { const first = next.filter(x => !x.again).length; onFinish(first - bad, first, m); } else setI(i + 1);
  };
  return (
    <div className="g-trainer">
      <div className="g-bar-row">
        <div className="g-bar" role="progressbar" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={i} aria-label={tr('Progress')}><i style={{ width: `${i / list.length * 100}%` }} /></div>
        {streak >= 3 && <span className="g-streak" key={streak}><Icon name="flame" />{streak}</span>}
        <span className="small muted">{i + 1}/{list.length}</span>
      </div>
      <Question key={i} q={s.q} again={s.again} onDone={done} />
    </div>
  );
}
