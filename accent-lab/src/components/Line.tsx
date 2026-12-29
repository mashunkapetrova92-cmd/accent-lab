import { Fragment, useState, type ReactNode } from 'react';
import Icon from './Icon';
import { tr } from '../i18n';

export type Marks = Record<string, { ok: number; bad: number }>;
/** a line of questions with a progress bar; a mistake comes back a little later */
export default function Line<Q>({ make, keyOf, retry, render, onFinish }: { make: () => Q[]; keyOf: (q: Q) => string; retry: (q: Q) => Q; render: (q: Q, again: boolean, done: (ok: boolean) => void) => ReactNode; onFinish: (right: number, total: number, m: Marks) => void }) {
  const [list, setList] = useState<{ q: Q; again?: boolean }[]>(() => make().map(q => ({ q })));
  const [i, setI] = useState(0);
  const [marks, setMarks] = useState<Marks>({});
  const [streak, setStreak] = useState(0);
  const [missed, setMissed] = useState(0); // wrong on the first try
  const s = list[i];
  const done = (ok: boolean) => {
    const k = keyOf(s.q), m = { ...marks, [k]: { ok: (marks[k]?.ok || 0) + (ok ? 1 : 0), bad: (marks[k]?.bad || 0) + (ok ? 0 : 1) } };
    const next = list.slice(); if (!ok) next.splice(Math.min(next.length, i + 4), 0, { q: retry(s.q), again: true });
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
      <Fragment key={i}>{render(s.q, !!s.again, done)}</Fragment>
    </div>
  );
}
