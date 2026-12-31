import { useEffect, useMemo } from 'react';
import Icon from '../../components/Icon';
import { ErrorBox, Loading, PlayButton } from '../../components/ui';
import { LEVELS, type Level } from '../../data/types';
import { fillSet, getState, learnWord, SET_GOAL, SET_MAX, touch, useAsync, useStore, waitWord } from '../../lib/store';
import { fromText, loadEntries, loadTextEntries, meaning, type Entry } from '../../lib/vocab';
import { back, go } from '../../router';
import { Learned, Pairs, Quiz, Rain, Speed, Training } from './games';
import { Dots } from './parts';
import { tr, trx } from '../../i18n';

export const NEED = 4; // a game needs at least this many words
export const lastLevel = (): Level => { try { const v = localStorage.getItem('accentlab.vlevel') as Level; return LEVELS.includes(v) ? v : 'A1'; } catch { return 'A1'; } };
const levelsOf = (ks: string[]) => LEVELS.filter(l => ks.some(k => k.startsWith(l + '|')));

/** the words being learned, with everything the games need */
export function useSet(ks: string[]) {
  const ls = levelsOf(ks).join(','), tx = ks.filter(fromText).join('\n');
  const { data, error } = useAsync(async () => {
    const own = tx ? (await loadTextEntries()).filter(e => tx.split('\n').includes(e.k)) : [];
    const all = LEVELS.filter(l => ls.includes(l) || own.some(e => e.l === l));
    const r = await Promise.all(all.map(l => loadEntries(l, true).then(r => [l, r] as const)));
    return own.length ? [...r, ['+', own] as const] : r;
  }, [ls, tx]);
  const pool = useMemo(() => data && Object.fromEntries(data) as Record<string, Entry[]>, [data]);
  const byKey = useMemo(() => { const m = new Map<string, Entry>(); data?.forEach(([, r]) => r.forEach(e => m.set(e.k, e))); return m; }, [data]);
  return { pool, byKey, error };
}

const TITLES: Record<string, string> = { training: tr('Training'), pairs: tr('Pairs'), speed: tr('True or false?'), rain: tr('Falling words'), spell: tr('Letter by letter'), gap: tr('Missing word'), listen: tr('By ear') };


export default function Game({ game }: { game: string }) {
  // the set stays the same during a game, even when its words are moved to "Known" at the end
  const ks = useMemo(() => Object.keys(getState().vset), []);
  const { pool, byKey, error } = useSet(ks);
  const set = useMemo(() => ks.map(k => byKey.get(k)).filter((e): e is Entry => !!e), [ks, byKey]);
  const exit = () => back('/words');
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

/** the words being learned and the games with them */
export function MyWords({ level }: { level: Level }) {
  const vset = useStore(s => s.vset), wait = useStore(s => s.vwait);
  useEffect(() => { fillSet(); }, []);
  const ks = Object.keys(vset);
  const { pool, byKey, error } = useSet([...ks, ...wait]);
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
  return (
    <>
      {ks.length > 0 && <section className="vs-panel">
        <div className="row"><h2 className="grow">{tr('My words')}</h2><span className="vs-count">{ks.length}/{SET_MAX}</span></div>
        <div className="vs-fill" aria-hidden="true">{Array.from({ length: SET_MAX }, (_, k) => <i key={k} className={k < ks.length ? 'on' : ''} />)}</div>
        {ks.length < SET_MAX && <button className="btn block" style={{ marginTop: 14 }} onClick={() => go(`/words/sort/${level}`)}>{tr('Add words')}</button>}
      </section>}
      {!ks.length && <ol className="how"><li>{tr('Mark the words you don’t know')}</li><li>{tr('Train them in games')}</li><li>{tr('Move the learned ones to “Known”')}</li></ol>}
      {error && <ErrorBox text={error} onRetry={() => location.reload()} />}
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
              <button className="vs-x" aria-label={tr('Take {0} out', e.x.w)} onClick={() => learnWord(e.k)}><Icon name="close" /></button>
            </div>
          ))}
        </section>
        {wait.length > 0 && <details className="fold vs-wait" style={{ marginTop: 10 }}>
          <summary>{trx('Waiting from the texts: {0}', wait.length)}</summary>
          <p className="small muted">{tr('They come in by themselves when places are free.')}</p>
          <div className="vs-result">{wait.map(k => byKey.get(k)).filter((e): e is Entry => !!e).map(e => <div key={e.k} className="vs-line"><div className="grow"><b>{e.x.w}</b><span>{meaning(e)}</span></div><button className="vs-x" aria-label={tr('Take {0} out', e.x.w)} onClick={() => waitWord(e.k, false)}><Icon name="close" /></button></div>)}</div>
        </details>}
        <p className="small muted" style={{ margin: '10px 4px 14px' }}>{trx('A word is learned when all {0} dots are filled.', SET_GOAL)}</p>
      </>}
    </>
  );
}
