import { useMemo } from 'react';
import Icon from '../../components/Icon';
import { ErrorBox, Loading, PlayButton } from '../../components/ui';
import { LEVELS, type Level } from '../../data/types';
import { getState, SET_GOAL, SET_MAX, setLearning, touch, useAsync, useStore } from '../../lib/store';
import { loadEntries, meaning, type Entry } from '../../lib/vocab';
import { back, go } from '../../router';
import { Learned, Pairs, Quiz, Rain, Speed, Training } from './games';
import { Dots } from './parts';
import { tr, trx } from '../../i18n';

const NEED = 4; // a game needs at least this many words
export const lastLevel = (): Level => { try { const v = localStorage.getItem('accentlab.vlevel') as Level; return LEVELS.includes(v) ? v : 'A1'; } catch { return 'A1'; } };
const levelsOf = (ks: string[]) => LEVELS.filter(l => ks.some(k => k.startsWith(l + '|')));

/** the words being learned, with everything the games need */
function useSet(ks: string[]) {
  const ls = levelsOf(ks).join(',');
  const { data, error } = useAsync(() => Promise.all(ls.split(',').filter(Boolean).map(l => loadEntries(l as Level, true).then(r => [l, r] as const))), [ls]);
  const pool = useMemo(() => data && Object.fromEntries(data) as Record<string, Entry[]>, [data]);
  const byKey = useMemo(() => { const m = new Map<string, Entry>(); data?.forEach(([, r]) => r.forEach(e => m.set(e.k, e))); return m; }, [data]);
  return { pool, byKey, error };
}

const TITLES: Record<string, string> = { training: tr('Training'), pairs: tr('Pairs'), speed: tr('True or false?'), rain: tr('Falling words'), spell: tr('Letter by letter'), gap: tr('Missing word'), listen: tr('By ear') };

export default function Practice({ game }: { game?: string }) {
  return game && TITLES[game] ? <Game key={game} game={game} /> : <Menu />;
}

function Game({ game }: { game: string }) {
  // the set stays the same during a game, even when its words are moved to "Known" at the end
  const ks = useMemo(() => Object.keys(getState().vset), []);
  const { pool, byKey, error } = useSet(ks);
  const set = useMemo(() => ks.map(k => byKey.get(k)).filter((e): e is Entry => !!e), [ks, byKey]);
  const exit = () => back('/words/practice');
  const p = { set, pool: pool || {}, onExit: exit };
  const enough = set.length >= (game === 'training' ? 1 : NEED);
  return (
    <div className="screen g-lesson">
      <div className="lesson-head"><button className="icon-btn" onClick={exit} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{TITLES[game] || ''}</h1></div></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!pool && !error && <Loading lines={3} />}
      {pool && !enough && <p className="muted">{tr('Choose at least {0} words for this game.', NEED)}</p>}
      {pool && enough && <>
        {game === 'training' && <Training {...p} />}
        {game === 'pairs' && <Pairs {...p} />}
        {game === 'speed' && <Speed {...p} />}
        {game === 'rain' && <Rain {...p} />}
        {(game === 'spell' || game === 'gap' || game === 'listen') && <Quiz {...p} kind={game} />}
      </>}
    </div>
  );
}

function Menu() {
  const vset = useStore(s => s.vset);
  const ks = Object.keys(vset);
  const { pool, byKey, error } = useSet(ks);
  const set = ks.map(k => byKey.get(k)).filter((e): e is Entry => !!e);
  const learned = set.filter(e => vset[e.k] >= SET_GOAL);
  const sound = set.filter(e => e.x.c).length;
  const play = (g: string) => { touch(); go(`/words/practice/${g}`); };
  const G: { id: string; d: string; off?: boolean }[] = [
    { id: 'pairs', d: tr('Match words and meanings') },
    { id: 'speed', d: tr('60 seconds, combos') },
    { id: 'rain', d: tr('Catch them in time') },
    { id: 'spell', d: tr('Put the word together') },
    { id: 'gap', d: tr('Finish the sentence') },
    { id: 'listen', d: sound < NEED ? tr('Few of these words are recorded') : tr('Hear it, get it'), off: sound < NEED },
  ];
  const add = <button className="btn block" onClick={() => go(`/words/sort/${lastLevel()}`)}>{tr('Add words')}</button>;
  return (
    <div className="screen g-lesson">
      <div className="lesson-head"><button className="icon-btn" onClick={() => back('/words')} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{tr('My words')}</h1></div><span className="vs-count">{ks.length}/{SET_MAX}</span></div>
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
      {!ks.length && <div className="card stack center"><h2 style={{ fontSize: 24 }}>{tr('Nothing to practice yet')}</h2><p className="lead">{tr('Go through the words of your level and mark up to {0} that you don’t know.', SET_MAX)}</p><button className="btn primary block" onClick={() => go(`/words/sort/${lastLevel()}`)}>{tr('Choose words')}</button></div>}
      {ks.length > 0 && !pool && !error && <Loading lines={4} />}
      {ks.length > 0 && pool && <>
        {learned.length > 0 && <div style={{ marginBottom: 12 }}><Learned list={learned} /></div>}
        <button className="vs-train" onClick={() => play('training')}><b>{tr('Training')}</b><span>{tr('Meet the words, then recognize, recall and spell them. About ten minutes.')}</span><Icon name="play" /></button>
        <div className="vs-games">
          {G.map(g => <button key={g.id} className={`g-game k-${g.id}`} disabled={g.off || set.length < NEED} onClick={() => play(g.id)}><b>{TITLES[g.id]}</b><span>{g.d}</span></button>)}
        </div>
        {set.length < NEED && <p className="small muted center" style={{ marginTop: 8 }}>{tr('The games open when you have {0} words.', NEED)}</p>}
        <section className="card vs-result" style={{ marginTop: 16 }}>
          {set.map(e => (
            <div key={e.k} className="vs-line">
              {e.x.c ? <PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} /> : <span className="vs-noplay" aria-hidden="true" />}
              <div className="grow"><b>{e.x.w}</b><span>{meaning(e)}</span></div>
              <Dots n={vset[e.k]} />
              <button className="vs-x" aria-label={tr('Take {0} out', e.x.w)} onClick={() => setLearning(e.k, false)}><Icon name="close" /></button>
            </div>
          ))}
        </section>
        <p className="small muted" style={{ margin: '10px 4px 14px' }}>{trx('A word is learned when all {0} dots are filled.', SET_GOAL)}</p>
        {ks.length < SET_MAX && add}
      </>}
    </div>
  );
}
