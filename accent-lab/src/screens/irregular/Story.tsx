import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton, ScoreRing } from '../../components/ui';
import { formOf, wrongForms, type Unit } from '../../lib/irregular';
import { storyBits } from '../../lib/phrasal';
import { setIrregular, touch } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { tr, trx } from '../../i18n';

/** a short story: every verb stands in brackets, choose its form */
export default function Story({ unit, onExit }: { unit: Unit; onExit: () => void }) {
  const { bits, answers } = useMemo(() => storyBits(unit.s.x), [unit]);
  const [n, setN] = useState(0); // gaps filled
  const [run, setRun] = useState(0);
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [shake, setShake] = useState<[string, number]>(['', 0]);
  const over = n >= answers.length;
  const options = useMemo(() => {
    if (n >= answers.length) return [];
    const v = unit.v.find(x => x.w === unit.s.a[n])!;
    return shuffle([answers[n], ...wrongForms(v, formOf(v, answers[n]), 3)]);
  }, [answers, n, unit, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (o: string) => {
    touch();
    if (o !== answers[n]) { setWrong(new Set(wrong).add(n)); setShake([o, shake[1] + 1]); return; }
    setN(n + 1); setShake(['', 0]);
    if (n + 1 === answers.length) setIrregular(unit.id, { story: Math.round((answers.length - wrong.size) / answers.length * 100) });
  };
  const right = answers.length - wrong.size;
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{over ? tr('The whole story') : tr('Choose the form for the marked verb')}</span><span className="small muted">{Math.min(n + 1, answers.length)}/{answers.length}</span></div>
      <article className="pv-story" lang="en">
        {over && unit.s.c && <div className="pv-listen"><PlayButton clip={unit.s.c} label={tr('Listen to the story')} /><span>{tr('Listen to the story')}</span></div>}
        <p>{bits.map((b, k) => b.gap === undefined ? b.t : b.gap < n ? <b key={k} className={wrong.has(b.gap) ? 'fixed' : ''}>{b.t}</b> : <span key={k} className={`pv-gap${b.gap === n ? ' cur' : ''}`}>{unit.s.a[b.gap]}</span>)}</p>
      </article>
      {!over && <div className="pv-bank">{options.map(o => <button key={`${n}${o}${shake[0] === o ? `s${shake[1]}` : ''}`} className={`g-tile${shake[0] === o ? ' bad' : ''}`} onClick={() => tap(o)} lang="en">{o}</button>)}</div>}
      {over && (
        <div className="card stack center" style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={Math.round(right / answers.length * 100)} label="%" /></div>
          <p className="lead">{trx('{0} of {1} right on the first try.{2}', right, answers.length, '')}</p>
          <div className="row"><button className="btn grow" onClick={() => { setN(0); setWrong(new Set()); setRun(run + 1); window.scrollTo(0, 0); }}><Icon name="replay" />{' '}{tr('Again')}</button><button className="btn primary grow" onClick={onExit}>{tr('Done')}</button></div>
        </div>
      )}
    </div>
  );
}
