import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { Celebrate, ErrorBox, Loading, ScoreRing } from '../../components/ui';
import { levelOfUnit, loadPhrasal, type Unit } from '../../lib/phrasal';
import { PHRASAL_PASS, phrasalMarks, setPhrasal, touch, useAsync, useStore } from '../../lib/store';
import { back, go } from '../../router';
import { Rich } from '../grammar/parts';
import { Pairs, Rain, Speed } from '../words/games';
import { plan, Trainer, VerbCard } from './parts';
import Story from './Story';
import { tr, trx } from '../../i18n';

type Tab = 'verbs' | 'practice' | 'games';
type Game = 'story' | 'pairs' | 'speed' | 'rain';
export const GAME_NAME: Record<string, string> = { story: tr('Story'), pairs: tr('Pairs'), speed: tr('True or false?'), rain: tr('Falling words') };

export default function PhrasalUnit({ id }: { id: string }) {
  const { data, error } = useAsync(() => loadPhrasal(levelOfUnit(id)), [id]);
  if (error) return <div className="screen"><ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!data) return <div className="screen"><Loading lines={4} /></div>;
  const u = data.find(x => x.id === id);
  if (!u) return <div className="screen"><ErrorBox text={tr('This topic was not found.')} /></div>;
  return <Inner u={u} all={data} />;
}

function Inner({ u, all }: { u: Unit; all: Unit[] }) {
  const p = useStore(s => s.phrasal)[u.id], best = useStore(s => s.gbest);
  const [tab, setTab] = useState<Tab>(() => p?.read && (p.best || 0) < PHRASAL_PASS ? 'practice' : 'verbs');
  const [game, setGame] = useState<Game | null>(null);
  const open = (t: Tab) => { touch(); setGame(null); setTab(t); window.scrollTo(0, 0); };
  const play = (g: Game) => { touch(); setTab('games'); setGame(g); window.scrollTo(0, 0); };
  const set = useMemo(() => u.v.map(v => v.entry), [u]);
  const entries = useMemo(() => all.flatMap(x => x.v.map(v => v.entry)), [all]);
  const G = { set, pool: { [u.level]: entries }, rec: `p:${u.id}:`, onExit: () => setGame(null), onFinish: phrasalMarks };
  const TABS: [Tab, string, boolean][] = [['verbs', tr('Verbs'), !!p?.read], ['practice', tr('Practice'), (p?.best || 0) >= PHRASAL_PASS], ['games', tr('[tab]Games'), p?.story !== undefined]];
  return (
    <div className="screen g-lesson pv">
      <div className="lesson-head">
        <button className="icon-btn" onClick={() => game ? setGame(null) : back('/phrasal')} aria-label={tr('Back')}><Icon name="back" /></button>
        <div className="grow"><h1>{game === 'story' ? u.s.t : game ? GAME_NAME[game] : u.t}</h1><div className="small muted">{game ? u.t : tr('Phrasal verbs, level {0}', u.level)}</div></div>
      </div>
      {!game && <div className="seg" role="tablist" aria-label={tr('Lesson')}>{TABS.map(([t, label, done]) => <button key={t} role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => open(t)}>{done && <Icon name="check" size={16} />}{label}</button>)}</div>}
      {tab === 'verbs' && <>
        <p className="g-intro">{u.i}</p>
        <section className="card pv-key">
          <h2>{u.h}</h2>
          <table className="g-table"><tbody>{u.k.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Rich t={c} /></td>)}</tr>)}</tbody></table>
        </section>
        {u.v.some(v => v.f) && <p className="pv-legend">{tr('sth = something, sb = somebody')}</p>}
        {u.v.map(v => <VerbCard key={v.w} v={v} />)}
        <button className="btn primary block stage-next" onClick={() => { setPhrasal(u.id, { read: true }); open('practice'); }}>{tr('Start practice')}{' '}<Icon name="next" /></button>
      </>}
      {tab === 'practice' && <Practice u={u} entries={entries} next={all[all.indexOf(u) + 1]} onStory={() => play('story')} />}
      {tab === 'games' && !game && <div className="stack">
        <button className="vs-train" onClick={() => play('story')}><b>{u.s.t}</b><span>{tr('A short story with gaps. Put all eight verbs in their places.')}{p?.story !== undefined && ' ' + tr('Best {0}', `${p.story}%`)}</span><Icon name="play" /></button>
        <div className="vs-games">
          {([['pairs', tr('Match words and meanings')], ['speed', tr('60 seconds, combos')], ['rain', tr('Catch them in time')]] as [Game, string][]).map(([g, d]) => <button key={g} className={`g-game k-${g}`} onClick={() => play(g)}><b>{GAME_NAME[g]}</b><span>{g !== 'pairs' && best[`p:${u.id}:${g}`] !== undefined ? tr('Record {0}', best[`p:${u.id}:${g}`]) : d}</span></button>)}
        </div>
      </div>}
      {game === 'story' && <Story unit={u} onExit={() => setGame(null)} />}
      {game === 'pairs' && <Pairs {...G} />}
      {game === 'speed' && <Speed {...G} />}
      {game === 'rain' && <Rain {...G} />}
    </div>
  );
}

function Practice({ u, entries, next, onStory }: { u: Unit; entries: Unit['v'][number]['entry'][]; next?: Unit; onStory: () => void }) {
  const best = useStore(s => s.phrasal)[u.id]?.best || 0;
  const [run, setRun] = useState(0);
  const [res, setRes] = useState<{ right: number; total: number } | null>(null);
  const [party, setParty] = useState(false);
  if (!res) return <Trainer key={run} set={u.v} pool={entries} make={() => plan(u.v, entries)} onFinish={(right, total, m) => {
    const pct = Math.round(right / total * 100);
    if (pct >= PHRASAL_PASS && best < PHRASAL_PASS) setParty(true);
    phrasalMarks(m); setPhrasal(u.id, { read: true, best: pct }); setRes({ right, total }); window.scrollTo(0, 0);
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
        {pass && next && <button className="btn block" onClick={() => go(`/phrasal/${next.id}`)}>{trx('Next topic: {0}', next.t)}</button>}
        <button className={`btn block${pass ? '' : ' primary'}`} onClick={() => { setRes(null); setRun(run + 1); window.scrollTo(0, 0); }}><Icon name="replay" />{' '}{tr('Practice again')}</button>
      </div>
    </div>
  );
}
