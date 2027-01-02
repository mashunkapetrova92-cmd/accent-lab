import { useCallback, useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { SectionHero } from '../../components/Section';
import { ErrorBox, Loading } from '../../components/ui';
import { LEVELS, type Level } from '../../data/types';
import { levelOfUnit, loadIrregular, loadIrregularIndex, wrongPairs, type Verb } from '../../lib/irregular';
import { getState, irregularMarks, PHRASAL_PASS, useAsync, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { back, go } from '../../router';
import { LevelTabs } from '../course';
import { Pairs, Rain, Speed } from '../words/games';
import { question, Trainer, type Kind } from './parts';
import { GAME_NAME } from '../phrasal/Unit';
import { PlayButton } from '../../components/ui';
import { meaning, type Entry } from '../../lib/vocab';
import { tr } from '../../i18n';

const KEY = 'accentlab.ilevel';
const readLevel = (): Level => { try { const v = localStorage.getItem(KEY) as Level; return LEVELS.includes(v) ? v : 'A1'; } catch { return 'A1'; } };

export default function IrregularHome() {
  const { data, error } = useAsync(loadIrregularIndex, []);
  const st = useStore(s => s.irr), miss = useStore(s => s.imiss), best = useStore(s => s.gbest);
  const [level, setLevelRaw] = useState<Level>(readLevel);
  const setLevel = (l: Level) => { setLevelRaw(l); try { localStorage.setItem(KEY, l); } catch { /* ignore */ } };
  const [tab, setTab] = useState<'topics' | 'games' | 'table'>('topics');
  const games = tab === 'games';
  const list = data?.[level] || [], done = (id: string) => (st[id]?.best || 0) >= PHRASAL_PASS;
  const n = list.filter(u => done(u.id)).length, next = list.find(u => !done(u.id)), up = LEVELS[LEVELS.indexOf(level) + 1];
  return (
    <div className="screen pv">
      <SectionHero id="irregular" meter={{ n, of: list.length || 1, label: tr('{0} of {1} groups, level {2}', n, list.length, level) }}
        next={!next && data && up ? { label: tr('You’ve finished level {0}', level), name: tr('Go to level {0}', up), onClick: () => { setLevel(up); window.scrollTo(0, 0); } } : next && { label: st[next.id] ? tr('Continue') : n ? tr('Next group') : tr('Start here'), name: next.t, onClick: () => go(`/irregular/${next.id}`) }} />
      <LevelTabs value={level} onPick={setLevel} />
      <div className="seg" role="group" aria-label={tr('Irregular verbs')}><button aria-pressed={tab === 'topics'} onClick={() => setTab('topics')}>{tr('Groups')}</button><button aria-pressed={games} onClick={() => setTab('games')}>{tr('[tab]Games')}{miss.length > 0 && <small>{miss.length}</small>}</button><button aria-pressed={tab === 'table'} onClick={() => setTab('table')}>{tr('Table')}</button></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!data && !error && <Loading lines={4} />}
      {tab === 'table' && <Table level={level} />}
      {data && tab === 'topics' && <div className="g-list">
        {list.map(u => { const p = st[u.id], ok = done(u.id); return (
          <button key={u.id} className={`g-row${ok ? ' done' : ''}`} onClick={() => go(`/irregular/${u.id}`)}>
            <span className="g-row-mark">{ok ? <Icon name="check" size={18} /> : p?.best !== undefined ? <small>{p.best}</small> : null}</span>
            <span className="grow"><b>{u.t}</b><span className="g-row-k" lang="en">{u.w.slice(0, 4).join(', ')}…</span></span>
            {u === next && <span className="pill accent">{p ? tr('Continue') : n ? tr('Next') : tr('Start here')}</span>}
          </button>
        ); })}
      </div>}
      {data && games && <>
        <button className="vs-train" onClick={() => go(`/irregular/game/forms/${level}`)}><b>{tr('Three forms')}</b><span>{tr('Fifteen verbs of the level. Find the missing form.')}</span><Icon name="play" /></button>
        <div className="vs-games">
          {([['pairs', tr('Match the verb and its forms')], ['speed', tr('60 seconds, combos')], ['rain', tr('Catch them in time')]] as [string, string][]).map(([g, d]) => <button key={g} className={`g-game k-${g}`} onClick={() => go(`/irregular/game/${g}/${level}`)}><b>{GAME_NAME[g]}</b><span>{g !== 'pairs' && best[`i:${level}:${g}`] !== undefined ? tr('Record {0}', best[`i:${level}:${g}`]) : d}</span></button>)}
        </div>
        {miss.length > 0 && <button className="g-review" onClick={() => go('/irregular/game/mistakes/all')}><Icon name="replay" /><span className="grow"><b>{tr('Review my mistakes')}</b></span><span className="pill bad">{miss.length}</span></button>}
      </>}
    </div>
  );
}

/** all verbs of the level in the alphabet; the search looks through every level */
function Table({ level }: { level: Level }) {
  const { data, error } = useAsync(() => Promise.all(LEVELS.map(loadIrregular)), []);
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase(), all = (data || []).flat();
    const vs = (s ? all : all.filter(u => u.level === level)).flatMap(u => u.v);
    return (s ? vs.filter(v => [v.w, ...v.p.split(' / '), v.pp].some(f => f.startsWith(s)) || v.means.ru.toLowerCase().includes(s)) : vs).sort((a, b) => a.w.localeCompare(b.w));
  }, [data, level, q]);
  if (error) return <ErrorBox text={error} onRetry={() => location.reload()} />;
  if (!data) return <Loading lines={4} />;
  return <>
    <div className="search-wrap"><Icon name="search" /><input className="search" type="search" placeholder={tr('Search all verbs')} value={q} onChange={e => setQ(e.target.value)} aria-label={tr('Search all verbs')} /></div>
    <div className="iv-table">
      {list.map(v => <div key={v.key}>{v.c ? <PlayButton clip={v.c} label={tr('Play {0}', v.w)} /> : <span />}<div><p lang="en"><b>{v.w}</b><b>{v.p}</b><b>{v.pp}</b></p><span>{meaning(v.means)}</span></div></div>)}
      {!list.length && <p className="muted" style={{ padding: 16 }}>{tr('Nothing found.')}</p>}
    </div>
  </>;
}

const HOW: Kind[] = ['form', 'gap', 'spell'];
/** games with a whole level, and the review of mistakes */
export function IrregularGame({ game, scope }: { game: string; scope: string }) {
  const lv = LEVELS.includes(scope as Level) ? scope as Level : 'A1';
  const need = useMemo<Level[]>(() => game === 'mistakes' ? [...new Set(getState().imiss.map(k => levelOfUnit(k)))] : [lv], [game, lv]);
  const { data, error } = useAsync(() => Promise.all(need.map(loadIrregular)), [need]);
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<[number, number] | null>(null);
  const exit = () => back('/irregular');
  const all = useMemo(() => (data || []).flat().flatMap(u => u.v), [data]);
  // the same verb can stand in two topics; one round takes it once
  const set = useMemo(() => {
    const want = game === 'mistakes' ? new Set(getState().imiss) : null, seen = new Set<string>(), out: Verb[] = [];
    for (const v of shuffle(all)) if (!seen.has(v.w) && (!want || want.has(v.key))) { seen.add(v.w); out.push(v); }
    return out.slice(0, game === 'pairs' ? 10 : game === 'rain' || game === 'speed' ? 20 : 15);
  }, [all, game, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => set.map(v => v.forms), [set]);
  const fake = useCallback((e: Entry, n: number) => wrongPairs(all.find(v => v.key === e.k)!, n), [all]);
  const G = { set: entries, pool: {}, fake, rec: `i:${lv}:`, onExit: exit, onFinish: irregularMarks };
  const name = game === 'mistakes' ? tr('My mistakes') : game === 'forms' ? tr('Three forms') : GAME_NAME[game] || tr('Irregular verbs');
  const quiz = game === 'forms' || game === 'mistakes';
  return (
    <div className="screen g-lesson pv">
      <div className="lesson-head"><button className="icon-btn" onClick={exit} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{name}</h1><div className="small muted">{game === 'mistakes' ? tr('Get them right to clear the list') : tr('Level {0}', lv)}</div></div></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!data && !error && <Loading lines={3} />}
      {data && game === 'pairs' && <Pairs {...G} />}
      {data && game === 'speed' && <Speed {...G} />}
      {data && game === 'rain' && <Rain {...G} />}
      {data && quiz && !res && set.length > 0 && <Trainer key={run} set={set} make={() => set.map((v, i) => question(game === 'forms' ? 'form' : HOW[i % 3], v, set))}
        onFinish={(right, total, m) => { irregularMarks(m); setRes([right, total]); window.scrollTo(0, 0); }} />}
      {data && quiz && (res || !set.length) && <div className="card stack center">
        <h2 style={{ fontSize: 24 }}>{res ? tr('{0} of {1}', res[0], res[1]) : tr('Your list is empty.')}</h2>
        <p className="lead">{res ? tr('right on the first try') : tr('Verbs you get wrong in groups and games are collected here.')}</p>
        {res && <button className="btn primary block" onClick={() => { setRes(null); setRun(run + 1); }}>{tr('Again')}</button>}
        <button className="btn block" onClick={exit}>{tr('Done')}</button>
      </div>}
    </div>
  );
}
