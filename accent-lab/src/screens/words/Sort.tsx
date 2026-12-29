import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { ErrorBox, Loading, PlayButton } from '../../components/ui';
import { LEVELS, type Level } from '../../data/types';
import { getState, SET_MAX, setKnown, setLearning, touch, useAsync, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { loadEntries, type Entry } from '../../lib/vocab';
import { back, go } from '../../router';
import { Example, Meaning, Sub } from './parts';
import { tr } from '../../i18n';

/** the words of a level one by one: know it / don't know it, until ten unknown ones are found */
export default function Sort({ level }: { level: string }) {
  const l = (LEVELS.includes(level as Level) ? level : 'A1') as Level;
  const { data, error } = useAsync(() => loadEntries(l), [l]);
  const deck = useMemo(() => { if (!data) return null; const s = getState(); return shuffle(data.filter(e => !s.known[e.k] && !(e.k in s.vset))); }, [data]);
  const n = Object.keys(useStore(s => s.vset)).length;
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<{ e: Entry; know: boolean } | null>(null);
  const e = deck?.[i], full = n >= SET_MAX;
  const say = (know: boolean) => {
    if (!e) return;
    touch();
    if (know) setKnown(e.k, true); else setLearning(e.k, true);
    setLast({ e, know }); setOpen(false); setI(i + 1);
  };
  const undo = () => { if (!last) return; if (last.know) setKnown(last.e.k, false); else setLearning(last.e.k, false); setLast(null); setOpen(false); setI(i - 1); };
  return (
    <div className="screen g-lesson">
      <div className="lesson-head"><button className="icon-btn" onClick={() => back('/words')} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{tr('Do you know this word?')}</h1></div><span className="vs-count">{n}/{SET_MAX}</span></div>
      <div className="vs-fill" aria-label={tr('{0} of {1} words chosen', n, SET_MAX)}>{Array.from({ length: SET_MAX }, (_, k) => <i key={k} className={k < n ? 'on' : ''} />)}</div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!deck && !error && <Loading lines={2} />}
      {deck && full && <div className="g-title words center" style={{ marginTop: 14 }}><h2>{tr('Ten words are ready')}</h2><p>{tr('Practice them, and then choose the next ten.')}</p><button className="btn block" onClick={() => go('/words/practice')}>{tr('Practice')}</button></div>}
      {deck && !full && !e && <div className="card center stack" style={{ marginTop: 14 }}><p className="lead">{tr('That was the last word of this level.')}</p>{n > 0 && <button className="btn primary block" onClick={() => go('/words/practice')}>{tr('Practice')}</button>}</div>}
      {e && !full && <>
        <article key={e.k} className="vs-card sort">
          <span className="pill">{l}</span>
          <h2>{e.x.w}</h2><Sub e={e} />
          {e.x.c && <div className="vs-ear small"><PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} /></div>}
          {open ? <div className="vs-open"><Meaning e={e} /><Example e={e} /></div> : <button className="btn ghost" onClick={() => { touch(); setOpen(true); }}>{tr('Show the meaning')}</button>}
        </article>
        <div className="g-judge">
          <button className="dont" onClick={() => say(false)}>{tr('I don’t know it')}</button>
          <button className="yes" onClick={() => say(true)}>{tr('I know it')}</button>
        </div>
      </>}
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 12, minHeight: 48 }}>
        {last && <button className="btn ghost" onClick={undo}><Icon name="back" />{' '}{tr('Undo: {0}', last.e.x.w)}</button>}
        {!full && n > 0 && <button className="btn small" style={{ marginLeft: 'auto' }} onClick={() => go('/words/practice')}>{tr('Practice {0}', n)}</button>}
      </div>
    </div>
  );
}
