import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { SectionHero } from '../../components/Section';
import { ErrorBox, Loading } from '../../components/ui';
import { LEVELS, type Level } from '../../data/types';
import { levelOfUnit, loadPhrasal, loadPhrasalIndex, type Verb } from '../../lib/phrasal';
import { getState, PHRASAL_PASS, phrasalMarks, useAsync, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { back, go } from '../../router';
import { LevelTabs } from '../course';
import { Pairs, Rain, Speed } from '../words/games';
import { question, Trainer, type Kind } from './parts';
import { GAME_NAME } from './Unit';
import { tr } from '../../i18n';

const KEY = 'accentlab.plevel';
const readLevel = (): Level => { try { const v = localStorage.getItem(KEY) as Level; return LEVELS.includes(v) ? v : 'A1'; } catch { return 'A1'; } };

export default function PhrasalHome() {
  const { data, error } = useAsync(loadPhrasalIndex, []);
  const st = useStore(s => s.phrasal), miss = useStore(s => s.pmiss), best = useStore(s => s.gbest);
  const [level, setLevelRaw] = useState<Level>(readLevel);
  const setLevel = (l: Level) => { setLevelRaw(l); try { localStorage.setItem(KEY, l); } catch { /* ignore */ } };
  const [games, setGames] = useState(false);
  const list = data?.[level] || [], done = (id: string) => (st[id]?.best || 0) >= PHRASAL_PASS;
  const n = list.filter(u => done(u.id)).length, next = list.find(u => !done(u.id)), up = LEVELS[LEVELS.indexOf(level) + 1];
  return (
    <div className="screen pv">
      <SectionHero id="phrasal" meter={{ n, of: list.length || 1, label: tr('{0} of {1} topics, level {2}', n, list.length, level) }}
        next={!next && data && up ? { label: tr('You’ve finished level {0}', level), name: tr('Go to level {0}', up), onClick: () => { setLevel(up); window.scrollTo(0, 0); } } : next && { label: st[next.id] ? tr('Continue') : n ? tr('Next topic') : tr('Start here'), name: next.t, onClick: () => go(`/phrasal/${next.id}`) }} />
      <LevelTabs value={level} onPick={setLevel} />
      <div className="seg two" role="group" aria-label={tr('Phrasal verbs')}><button aria-pressed={!games} onClick={() => setGames(false)}>{tr('Topics')}</button><button aria-pressed={games} onClick={() => setGames(true)}>{tr('[tab]Games')}{miss.length > 0 && <small>{miss.length}</small>}</button></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!data && !error && <Loading lines={4} />}
      {data && !games && <div className="g-list">
        {list.map(u => { const p = st[u.id], ok = done(u.id); return (
          <button key={u.id} className={`g-row${ok ? ' done' : ''}`} onClick={() => go(`/phrasal/${u.id}`)}>
            <span className="g-row-mark">{ok ? <Icon name="check" size={18} /> : p?.best !== undefined ? <small>{p.best}</small> : null}</span>
            <span className="grow"><b>{u.t}</b><span className="g-row-k" lang="en">{u.w.slice(0, 4).join(', ')}…</span></span>
            {u === next && <span className="pill accent">{p ? tr('Continue') : n ? tr('Next') : tr('Start here')}</span>}
          </button>
        ); })}
      </div>}
      {data && games && <>
        <button className="vs-train" onClick={() => go(`/phrasal/game/particle/${level}`)}><b>{tr('Up, off or out?')}</b><span>{tr('Fifteen verbs of the level. Choose the small word.')}</span><Icon name="play" /></button>
        <div className="vs-games">
          {([['pairs', tr('Match words and meanings')], ['speed', tr('60 seconds, combos')], ['rain', tr('Catch them in time')]] as [string, string][]).map(([g, d]) => <button key={g} className={`g-game k-${g}`} onClick={() => go(`/phrasal/game/${g}/${level}`)}><b>{GAME_NAME[g]}</b><span>{g !== 'pairs' && best[`p:${level}:${g}`] !== undefined ? tr('Record {0}', best[`p:${level}:${g}`]) : d}</span></button>)}
        </div>
        {miss.length > 0 && <button className="g-review" onClick={() => go('/phrasal/game/mistakes/all')}><Icon name="replay" /><span className="grow"><b>{tr('Review my mistakes')}</b></span><span className="pill bad">{miss.length}</span></button>}
      </>}
    </div>
  );
}

const HOW: Kind[] = ['mean', 'part', 'gap'];
/** games with a whole level, and the review of mistakes */
export function PhrasalGame({ game, scope }: { game: string; scope: string }) {
  const lv = LEVELS.includes(scope as Level) ? scope as Level : 'A1';
  const need = useMemo<Level[]>(() => game === 'mistakes' ? [...new Set(getState().pmiss.map(k => levelOfUnit(k)))] : [lv], [game, lv]);
  const { data, error } = useAsync(() => Promise.all(need.map(loadPhrasal)), [need]);
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<[number, number] | null>(null);
  const exit = () => back('/phrasal');
  const all = useMemo(() => (data || []).flat().flatMap(u => u.v), [data]);
  // the same verb can stand in two topics; one round takes it once
  const set = useMemo(() => {
    const want = game === 'mistakes' ? new Set(getState().pmiss) : null, seen = new Set<string>(), out: Verb[] = [];
    for (const v of shuffle(all)) if (!seen.has(v.w) && (!want || want.has(v.key))) { seen.add(v.w); out.push(v); }
    return out.slice(0, game === 'pairs' ? 10 : game === 'rain' || game === 'speed' ? 20 : 15);
  }, [all, game, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => set.map(v => v.entry), [set]), pool = useMemo(() => all.map(v => v.entry), [all]);
  const G = { set: entries, pool: { [lv]: pool }, rec: `p:${lv}:`, onExit: exit, onFinish: phrasalMarks };
  const name = game === 'mistakes' ? tr('My mistakes') : game === 'particle' ? tr('Up, off or out?') : GAME_NAME[game] || tr('Phrasal verbs');
  const quiz = game === 'particle' || game === 'mistakes';
  return (
    <div className="screen g-lesson pv">
      <div className="lesson-head"><button className="icon-btn" onClick={exit} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{name}</h1><div className="small muted">{game === 'mistakes' ? tr('Get them right to clear the list') : tr('Level {0}', lv)}</div></div></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!data && !error && <Loading lines={3} />}
      {data && game === 'pairs' && <Pairs {...G} />}
      {data && game === 'speed' && <Speed {...G} />}
      {data && game === 'rain' && <Rain {...G} />}
      {data && quiz && !res && set.length > 0 && <Trainer key={run} set={set} pool={pool} make={() => set.map((v, i) => question(game === 'particle' ? 'part' : HOW[i % 3], v, set, pool))}
        onFinish={(right, total, m) => { phrasalMarks(m); setRes([right, total]); window.scrollTo(0, 0); }} />}
      {data && quiz && (res || !set.length) && <div className="card stack center">
        <h2 style={{ fontSize: 24 }}>{res ? tr('{0} of {1}', res[0], res[1]) : tr('Your list is empty.')}</h2>
        <p className="lead">{res ? tr('right on the first try') : tr('Verbs you get wrong in topics and games are collected here.')}</p>
        {res && <button className="btn primary block" onClick={() => { setRes(null); setRun(run + 1); }}>{tr('Again')}</button>}
        <button className="btn block" onClick={exit}>{tr('Done')}</button>
      </div>}
    </div>
  );
}
