import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { SectionHero } from '../../components/Section';
import { LevelTabs } from '../course';
import { ErrorBox, Loading } from '../../components/ui';
import { GLEVELS, choicesOf, claims, findItem, levelOf, loadGrammar, loadGrammarIndex, type GLevel, type Item, type Topic } from '../../lib/grammar';
import { GRAMMAR_PASS, getState, useAsync, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { back, go } from '../../router';
import { Bet, Ladder, Rush, type LadderQ } from './games';
import { Trainer } from './Lesson';
import { LOCALE, tr, trx } from '../../i18n';

const KEY = 'accentlab.glevel';
const readLevel = (): GLevel => { try { const v = localStorage.getItem(KEY) as GLevel; return GLEVELS.includes(v) ? v : 'A1'; } catch { return 'A1'; } };

export default function GrammarHome() {
  const { data: idx, error } = useAsync(loadGrammarIndex, []);
  const g = useStore(s => s.grammar), best = useStore(s => s.gbest), miss = useStore(s => s.gmiss);
  const [level, setLevelRaw] = useState<GLevel>(readLevel);
  const setLevel = (l: GLevel) => { setLevelRaw(l); try { localStorage.setItem(KEY, l); } catch { /* ignore */ } };
  const done = (id: string) => (g[id]?.best || 0) >= GRAMMAR_PASS;
  const topics = useMemo(() => idx?.[level] || [], [idx, level]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof topics>();
    topics.forEach(t => m.set(t.g, [...(m.get(t.g) || []), t]));
    return [...m];
  }, [topics]);
  const next = topics.find(t => !done(t.id)), nextId = next?.id;
  const [games, setGames] = useState(false);
  const n = topics.filter(t => done(t.id)).length;
  const money = best[`ladder:${level}`];

  return (
    <div className="screen">
      <SectionHero id="grammar" meter={{ n, of: topics.length || 1, label: tr('{0} of {1} rules, level {2}', n, topics.length, level) }}
        next={next && { label: g[next.id] ? tr('Continue') : n ? tr('Next rule') : tr('Start with this rule'), name: next.t, onClick: () => go(`/grammar/${next.id}`) }} />
      <LevelTabs value={level} onPick={setLevel} />
      <div className="seg two" role="group" aria-label={tr('Grammar')}><button aria-pressed={!games} onClick={() => setGames(false)}>{tr('Rules')}</button><button aria-pressed={games} onClick={() => setGames(true)}>{tr('[tab]Games')}{miss.length > 0 && <small>{miss.length}</small>}</button></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!idx && !error && <Loading lines={4} />}
      {idx && <>
        {games && <>
        <button className="g-ladder-tile" onClick={() => go(`/grammar/game/ladder/${level}`)}>
          <span className="g-rungs" aria-hidden="true">{Array.from({ length: 12 }, (_, k) => <i key={k} className={k === 3 || k === 7 ? 'safe' : ''} />)}</span>
          <b>{tr('The Ladder')}</b>
          <span>{trx('Twelve questions, three lifelines, one imaginary million.{0}', money ? ' ' + tr('Your best: ${0}.', money.toLocaleString(LOCALE)) : '')}</span>
        </button>
        <div className="g-games">
          <button className="g-game rush" onClick={() => go(`/grammar/game/rush/${level}`)}><b>{tr('Right or wrong?')}</b><span>{best[`rush:${level}`] !== undefined ? tr('Record {0}', best[`rush:${level}`]) : tr('60 seconds, all of {0}', level)}</span></button>
          <button className="g-game bet" onClick={() => go(`/grammar/game/bet/${level}`)}><b>{tr('High stakes')}</b><span>{best[`bet:${level}`] !== undefined ? tr('Best night {0}', best[`bet:${level}`]) : tr('Bet on what you know')}</span></button>
        </div>
        {miss.length > 0 && <button className="g-review" onClick={() => go('/grammar/game/mistakes/all')}><Icon name="replay" /><span className="grow"><b>{tr('Review my mistakes')}</b></span><span className="pill bad">{miss.length}</span></button>}

        </>}
        {!games && groups.map(([name, ts]) => (
          <section key={name} className="g-group">
            <h2 className="section-title">{name}</h2>
            <div className="g-list">
              {ts.map(t => {
                const p = g[t.id], ok = done(t.id);
                return (
                  <button key={t.id} className={`g-row${ok ? ' done' : ''}`} onClick={() => go(`/grammar/${t.id}`)}>
                    <span className="g-row-mark">{ok ? <Icon name="check" size={18} /> : p?.best !== undefined ? <small>{p.best}</small> : null}</span>
                    <span className="grow"><b>{t.t}</b><span className="g-row-k">{t.k}</span></span>
                    {t.id === nextId && <span className="pill accent">{p ? tr('Continue') : n ? tr('Next') : tr('Start here')}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </>}
    </div>
  );
}

/** games that mix a whole level, and the review of mistakes */
export function GrammarGame({ game, scope }: { game: string; scope: string }) {
  const lv = GLEVELS.includes(scope as GLevel) ? scope as GLevel : 'A1';
  // the ladder starts one level lower and ends one level higher
  const at = GLEVELS.indexOf(lv), low = GLEVELS[Math.max(0, at - 1)], high = GLEVELS[Math.min(GLEVELS.length - 1, at + 1)];
  const need = useMemo<GLevel[]>(() => game === 'mistakes' ? [...new Set(getState().gmiss.map(levelOf))].filter(l => GLEVELS.includes(l)) : game === 'ladder' ? [low, lv, high] : [lv], [game, lv, low, high]);
  const { data, error } = useAsync(() => Promise.all(need.map(loadGrammar)), [need]);
  const exit = () => back('/grammar');
  const NAME: Record<string, string> = { ladder: tr('The Ladder'), rush: tr('Right or wrong?'), bet: tr('High stakes'), mistakes: tr('My mistakes') };
  return (
    <div className="screen g-lesson">
      <div className="lesson-head"><button className="icon-btn" onClick={exit} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{NAME[game] || tr('Grammar')}</h1><div className="small muted">{game === 'mistakes' ? tr('Get them right to clear the list') : tr('Level {0}', lv)}</div></div></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!data && !error && <Loading lines={3} />}
      {data && game === 'rush' && <Rush make={() => claims(data[0], 60)} record={`rush:${lv}`} onExit={exit} />}
      {data && game === 'bet' && <Bet make={() => claims(data[0], 10)} record={`bet:${lv}`} onExit={exit} />}
      {data && game === 'ladder' && <Ladder make={() => ladder(data[0], data[1], data[2])} record={`ladder:${lv}`} onExit={exit} />}
      {data && game === 'mistakes' && <Mistakes topics={data.flat()} onExit={exit} />}
    </div>
  );
}

function ladder(low: Topic[], mid: Topic[], high: Topic[]): LadderQ[] {
  const seen = new Set<string>();
  const take = (ts: Topic[], n: number) => {
    // one question per topic, so every climb is a tour of the level
    const out: LadderQ[] = [];
    for (const t of shuffle(ts)) { if (out.length >= n) break; const q = shuffle(choicesOf(t).filter(x => !seen.has(x.key)))[0]; if (q) { seen.add(q.key); out.push(q); } }
    return out;
  };
  return [...take(low, 4), ...take(mid, 5), ...take(high, 3), ...take(mid, 1)];
}

const BATCH = 15;
function Mistakes({ topics, onExit }: { topics: Topic[]; onExit: () => void }) {
  const [run, setRun] = useState(0);
  const items = useMemo(() => shuffle(getState().gmiss.map(k => findItem(topics, k)).filter((x): x is Item => !!x)).slice(0, BATCH), [topics, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [over, setOver] = useState(false);
  const left = useStore(s => s.gmiss).length;
  if (over || !items.length) return (
    <div className="card stack center">
      <h2 style={{ fontSize: 24 }}>{left ? tr('Good work.') : tr('Your list is empty.')}</h2>
      <p className="lead">{left ? tr(left === 1 ? '{0} more question is waiting.' : '{0} more questions are waiting.', left) : tr('Questions you get wrong in lessons and games are collected here.')}</p>
      {left > 0 && <button className="btn primary block" onClick={() => { setRun(r => r + 1); setOver(false); }}>{tr('Keep going')}</button>}
      <button className="btn block" onClick={onExit}>{tr('Back to grammar')}</button>
    </div>
  );
  return <Trainer key={run} items={items} onFinish={() => { setOver(true); window.scrollTo(0, 0); }} />;
}
