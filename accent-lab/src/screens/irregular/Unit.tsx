import { useCallback, useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { Celebrate, ErrorBox, Loading, ScoreRing } from '../../components/ui';
import { levelOfUnit, loadIrregular, wrongPairs, type Unit } from '../../lib/irregular';
import { PHRASAL_PASS, irregularMarks, setIrregular, touch, useAsync, useStore } from '../../lib/store';
import { back, go } from '../../router';
import { Rich } from '../grammar/parts';
import type { Entry } from '../../lib/vocab';
import { Pairs, Rain, Speed } from '../words/games';
import { GAME_NAME } from '../phrasal/Unit';
import { plan, Trainer, VerbCard } from './parts';
import Story from './Story';
import { tr, trx } from '../../i18n';

type Tab = 'verbs' | 'practice' | 'games';
type Game = 'story' | 'pairs' | 'speed' | 'rain';

export default function IrregularUnit({ id }: { id: string }) {
  const { data, error } = useAsync(() => loadIrregular(levelOfUnit(id)), [id]);
  if (error) return <div className="screen"><ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!data) return <div className="screen"><Loading lines={4} /></div>;
  const u = data.find(x => x.id === id);
  if (!u) return <div className="screen"><ErrorBox text={tr('This topic was not found.')} /></div>;
  return <Inner u={u} all={data} />;
}

function Inner({ u, all }: { u: Unit; all: Unit[] }) {
  const p = useStore(s => s.irr)[u.id], best = useStore(s => s.gbest);
  const [tab, setTab] = useState<Tab>(() => p?.read && (p.best || 0) < PHRASAL_PASS ? 'practice' : 'verbs');
  const [game, setGame] = useState<Game | null>(null);
  const open = (t: Tab) => { touch(); setGame(null); setTab(t); window.scrollTo(0, 0); };
  const play = (g: Game) => { touch(); setTab('games'); setGame(g); window.scrollTo(0, 0); };
  const set = useMemo(() => u.v.map(v => v.forms), [u]);
  const fake = useCallback((e: Entry, n: number) => wrongPairs(u.v.find(v => v.key === e.k)!, n), [u]);
  const G = { set, pool: {}, fake, rec: `i:${u.id}:`, onExit: () => setGame(null), onFinish: irregularMarks };
  const TABS: [Tab, string, boolean][] = [['verbs', tr('Verbs'), !!p?.read], ['practice', tr('Practice'), (p?.best || 0) >= PHRASAL_PASS], ['games', tr('[tab]Games'), p?.story !== undefined]];
  return (
    <div className="screen g-lesson pv iv">
      <div className="lesson-head">
        <button className="icon-btn" onClick={() => game ? setGame(null) : back('/irregular')} aria-label={tr('Back')}><Icon name="back" /></button>
        <div className="grow"><h1>{game === 'story' ? u.s.t : game ? GAME_NAME[game] : u.t}</h1><div className="small muted">{game ? u.t : tr('Irregular verbs, level {0}', u.level)}</div></div>
      </div>
      {!game && <div className="seg" role="tablist" aria-label={tr('Lesson')}>{TABS.map(([t, label, done]) => <button key={t} role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => open(t)}>{done && <Icon name="check" size={16} />}{label}</button>)}</div>}
      {tab === 'verbs' && <>
        <p className="g-intro">{u.i}</p>
        <section className="card pv-key">
          <h2>{u.h}</h2>
          <table className="g-table"><tbody>{u.k.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Rich t={c} /></td>)}</tr>)}</tbody></table>
        </section>
        {u.v.map(v => <VerbCard key={v.w} v={v} />)}
        <button className="btn primary block stage-next" onClick={() => { setIrregular(u.id, { read: true }); open('practice'); }}>{tr('Start practice')}{' '}<Icon name="next" /></button>
      </>}
      {tab === 'practice' && <Practice u={u} next={all[all.indexOf(u) + 1]} onStory={() => play('story')} />}
      {tab === 'games' && !game && <div className="stack">
        <button className="vs-train" onClick={() => play('story')}><b>{u.s.t}</b><span>{tr('A short story. Put all eight verbs in the right form.')}{p?.story !== undefined && ' ' + tr('Best {0}', `${p.story}%`)}</span><Icon name="play" /></button>
        <div className="vs-games">
          {([['pairs', tr('Match the verb and its forms')], ['speed', tr('60 seconds, combos')], ['rain', tr('Catch them in time')]] as [Game, string][]).map(([g, d]) => <button key={g} className={`g-game k-${g}`} onClick={() => play(g)}><b>{GAME_NAME[g]}</b><span>{g !== 'pairs' && best[`i:${u.id}:${g}`] !== undefined ? tr('Record {0}', best[`i:${u.id}:${g}`]) : d}</span></button>)}
        </div>
      </div>}
      {game === 'story' && <Story unit={u} onExit={() => setGame(null)} />}
      {game === 'pairs' && <Pairs {...G} />}
      {game === 'speed' && <Speed {...G} />}
      {game === 'rain' && <Rain {...G} />}
    </div>
  );
}

function Practice({ u, next, onStory }: { u: Unit; next?: Unit; onStory: () => void }) {
  const best = useStore(s => s.irr)[u.id]?.best || 0;
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<{ right: number; total: number } | null>(null);
  const [party, setParty] = useState(false);
  if (!res) return <Trainer key={run} set={u.v} make={() => plan(u.v)} onFinish={(right, total, m) => {
    const pct = Math.round(right / total * 100);
    if (pct >= PHRASAL_PASS && best < PHRASAL_PASS) setParty(true);
    irregularMarks(m); setIrregular(u.id, { read: true, best: pct }); setRes({ right, total }); window.scrollTo(0, 0);
  }} />;
  const pct = Math.round(res.right / res.total * 100), pass = pct >= PHRASAL_PASS;
  return (
    <div className="card stack center" style={{ marginTop: 4 }}>
      {party && <Celebrate title={tr('Topic learned')} text={u.t} onDone={() => setParty(false)} />}
      <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={pct} label="%" /></div>
      <h2 style={{ fontSize: 24 }}>{pct === 100 ? tr('Flawless.') : pass ? tr('You know these verbs.') : tr('Nearly there.')}</h2>
      <p className="lead">{trx('{0} of {1} right on the first try.{2}', res.right, res.total, !pass ? ' ' + tr('You need {0}% to finish the topic.', PHRASAL_PASS) : '')}</p>
      <div className="stack">
        {pass && <button className="btn primary block" onClick={onStory}>{tr('Use them in a story')}{' '}<Icon name="next" /></button>}
        {pass && next && <button className="btn block" onClick={() => go(`/irregular/${next.id}`)}>{trx('Next topic: {0}', next.t)}</button>}
        <button className={`btn block${pass ? '' : ' primary'}`} onClick={() => { setRes(null); setRun(run + 1); window.scrollTo(0, 0); }}><Icon name="replay" />{' '}{tr('Practice again')}</button>
      </div>
    </div>
  );
}
