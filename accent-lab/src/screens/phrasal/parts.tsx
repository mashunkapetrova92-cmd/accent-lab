import { Fragment, useEffect, useMemo, useState } from 'react';
import Line, { type Marks } from '../../components/Line';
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
/** a line of questions about phrasal verbs */
export function Trainer({ make, set, pool, onFinish }: { make: () => Q[]; set: Verb[]; pool: Entry[]; onFinish: (right: number, total: number, m: Marks) => void }) {
  return <Line make={make} keyOf={q => q.v.key} retry={q => question(q.t, q.v, set, pool)} onFinish={onFinish} render={(q, again, done) => <Question q={q} again={again} onDone={done} />} />;
}
