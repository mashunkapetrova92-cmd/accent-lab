import { useEffect, useMemo, useState } from 'react';
import Line, { type Marks } from '../../components/Line';
import { PlayButton } from '../../components/ui';
import { playClip } from '../../lib/audio';
import { wrongForms, type Verb, type Which } from '../../lib/irregular';
import { touch } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { meaning, type Entry } from '../../lib/vocab';
import { ChoiceButtons, Feedback, Rich } from '../grammar/parts';
import { Letters } from '../words/games';
import { LANG, tr } from '../../i18n';

/** go – went – gone; one of them can be hidden */
export function Three({ v, hide, big }: { v: Verb; hide?: Which; big?: boolean }) {
  const n = Math.max(...[v.w, ...v.p.split(' / '), v.pp].map(x => x.length));
  return <div className={`iv-three${big ? ' big' : ''}${n > 8 && !v.p.includes('/') ? ' rows' : n > 6 || v.p.includes('/') ? ' mid' : ''}`} lang="en">{(['w', 'p', 'pp'] as const).map((k, i) => <div key={k} className={k === hide ? 'q' : ''}><b>{k === hide ? '?' : v[k]}</b>{k !== hide && <span className="ipa">{v.i[i]}</span>}</div>)}</div>;
}

export function VerbCard({ v }: { v: Verb }) {
  return (
    <article className="pv-card">
      <Three v={v} />
      <div className="row iv-row"><p className="pv-mean grow">{meaning(v.means)}</p>{v.c && <><PlayButton clip={v.c} label={tr('Play {0}', v.w)} /><PlayButton clip={v.c} slow label={tr('Play {0} slowly', v.w)} /></>}</div>
      {LANG === 'ru' && <p className="pv-def" lang="en">{v.d}</p>}
      <ul className="pv-ex">{v.e.map((e, i) => <li key={i} lang="en">{v.ec?.[i] && <PlayButton clip={v.ec[i]} label={tr('Play the example')} />}<span><Rich t={e} /></span></li>)}</ul>
      {v.n && <p className="iv-note">{v.n}</p>}
    </article>
  );
}

// ---------------------------------------------------------------- questions
/** verb: which verb is this form from; form: one of the three is hidden; gap: in a sentence; spell: put it together from letters */
export type Kind = 'verb' | 'form' | 'gap' | 'spell';
export interface Q { t: Kind; f: Which; v: Verb; o: string[] }
const TASK: Record<Kind, string> = { verb: tr('What does it mean?'), form: tr('Which form is missing?'), gap: tr('Choose the right form'), spell: tr('Put the form together from letters') };
const same = (v: Verb) => v.w === v.p && v.p === v.pp;
export function question(t: Kind, v: Verb, set: Verb[], f: Which = Math.random() < .5 ? 'p' : 'pp'): Q {
  if (t === 'spell' && (same(v) || v[f].includes(' '))) t = 'form';
  if (t === 'verb') {
    const other = shuffle(set.filter(x => x !== v && !meaning(x.means).split(/[,;] ?/).some(m => meaning(v.means).split(/[,;] ?/).includes(m)))).slice(0, 3);
    return { t, f, v, o: [meaning(v.means), ...other.map(x => meaning(x.means))] };
  }
  const right = t === 'gap' ? v.e[f === 'p' ? 0 : 1].split('*')[1] : v[f];
  return { t, f, v, o: [right, ...wrongForms(v, f, 3)] };
}
export function Question({ q, onDone, again }: { q: Q; onDone: (ok: boolean) => void; again?: boolean }) {
  const { t, f, v } = q;
  const [res, setRes] = useState<{ ok: boolean; pick: string } | null>(null);
  const c = useMemo(() => ({ q: '', w: '', o: q.o }), [q]);
  const say = () => { if (v.c) playClip(v.c).catch(() => {}); };
  useEffect(() => { if (t === 'verb' && v.c) playClip(v.c).catch(() => {}); }, [t, v]);
  const end = (ok: boolean, pick: string) => { touch(); setRes({ ok, pick }); if (t !== 'verb') say(); };
  const s = v.e[f === 'p' ? 0 : 1].split('*');
  const what = f === 'p' ? tr('second form: yesterday') : tr('third form: after have');
  const letters = useMemo<Entry>(() => ({ ...v.means, ru: `${v.w}, ${what}`, x: { ...v.means.x, w: v[f], d: `${v.w}, ${what}` } }), [v, f, what]);
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{TASK[t]}</span>{again && <span className="pill">{tr('Second try')}</span>}</div>
      {t === 'verb' && <><Three v={v} big />{v.c && <div className="vs-ear"><PlayButton clip={v.c} label={tr('Play')} /><PlayButton clip={v.c} slow label={tr('Play slowly')} /></div>}</>}
      {t === 'form' && <><Three v={v} big hide={res ? undefined : f} /><p className="vs-hint">{meaning(v.means)}</p></>}
      {t === 'gap' && <><p className="g-q" lang="en" style={{ marginBottom: 8 }}>{s[0]}<span className={`g-gap${res ? ' ok' : ''}`}>{res ? s[1] : '\u00a0'}</span>{s[2]}</p><p className="vs-hint"><b lang="en">{v.w}</b>, {what}</p></>}
      {t === 'spell' ? <Letters e={letters} onDone={ok => end(ok, '')} /> : <ChoiceButtons c={c} picked={res ? res.pick : null} onPick={o => end(o === q.o[0], o)} />}
      {res && <Feedback ok={res.ok} onNext={() => onDone(res.ok)}>
        <p lang="en"><b>{v.w} – {v.p} – {v.pp}</b></p>
        <p>{meaning(v.means)}</p>
        {t !== 'verb' && <p lang="en"><Rich t={v.e[f === 'p' ? 0 : 1]} /></p>}
        {v.n && <p>{v.n}</p>}
      </Feedback>}
    </div>
  );
}

/** the way through a group: meet the verbs, find the missing form, use it in a sentence, write it */
export function plan(set: Verb[]): Q[] {
  const ask = (t: Kind, vs: Verb[], first: Which) => shuffle(vs).map((v, i) => question(t, v, set, (i % 2 ? first === 'p' ? 'pp' : 'p' : first) as Which));
  return [...ask('verb', set, 'p'), ...ask('form', set, 'p'), ...ask('gap', set, 'pp'), ...ask('spell', shuffle(set.filter(v => !same(v) && !v.p.includes(' '))).slice(0, 5), 'p')];
}
export function Trainer({ make, set, onFinish }: { make: () => Q[]; set: Verb[]; onFinish: (right: number, total: number, m: Marks) => void }) {
  return <Line make={make} keyOf={q => q.v.key} retry={q => question(q.t, q.v, set, q.f)} onFinish={onFinish} render={(q, again, done) => <Question q={q} again={again} onDone={done} />} />;
}
