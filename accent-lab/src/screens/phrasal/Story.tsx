import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton, ScoreRing } from '../../components/ui';
import { storyBits, type Unit } from '../../lib/phrasal';
import { setPhrasal, touch } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { tr, trx } from '../../i18n';

const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** a short story: put all eight verbs of the topic in their places */
export default function Story({ unit, onExit }: { unit: Unit; onExit: () => void }) {
  const { bits, answers } = useMemo(() => storyBits(unit.s.x), [unit]);
  const [run, setRun] = useState(0);
  const bank = useMemo(() => shuffle(answers.map((a, i) => ({ a, i }))), [answers, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [n, setN] = useState(0); // gaps filled
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [shake, setShake] = useState<[number, number]>([-1, 0]);
  const over = n >= answers.length;
  const tap = (i: number) => {
    touch();
    if (i !== n) { setWrong(new Set(wrong).add(n)); setShake([i, shake[1] + 1]); return; }
    setN(n + 1); setShake([-1, 0]);
    if (n + 1 === answers.length) setPhrasal(unit.id, { story: Math.round((answers.length - wrong.size) / answers.length * 100) });
  };
  const pct = Math.round((answers.length - wrong.size) / answers.length * 100);
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{over ? tr('The whole story') : tr('Tap the right verb for the marked gap')}</span><span className="small muted">{Math.min(n + 1, answers.length)}/{answers.length}</span></div>
      <article className="pv-story" lang="en">
        {over && unit.s.c && <div className="pv-listen"><PlayButton clip={unit.s.c} label={tr('Listen to the story')} /><span>{tr('Listen to the story')}</span></div>}
        <p>{bits.map((b, k) => b.gap === undefined ? b.t : b.gap < n ? <b key={k} className={wrong.has(b.gap) ? 'fixed' : ''}>{b.t}</b> : <span key={k} className={`pv-gap${b.gap === n ? ' cur' : ''}`} aria-label={tr('gap')}>{b.gap + 1}</span>)}</p>
      </article>
      {!over && <div className="pv-bank">{bank.map(({ a, i }) => <button key={`${i}${shake[0] === i ? `s${shake[1]}` : ''}`} className={`g-tile${shake[0] === i ? ' bad' : ''}`} disabled={i < n} onClick={() => tap(i)} lang="en">{low(a)}</button>)}</div>}
      {over && (
        <div className="card stack center" style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={pct} label="%" /></div>
          <p className="lead">{trx('{0} of {1} right on the first try.{2}', answers.length - wrong.size, answers.length, '')}</p>
          <div className="row"><button className="btn grow" onClick={() => { setN(0); setWrong(new Set()); setRun(run + 1); window.scrollTo(0, 0); }}><Icon name="replay" />{' '}{tr('Again')}</button><button className="btn primary grow" onClick={onExit}>{tr('Done')}</button></div>
        </div>
      )}
    </div>
  );
}
