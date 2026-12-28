import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import type { Choice, Claim, Topic } from '../../lib/grammar';
import { grammarMiss, grammarRecord, touch, useStore } from '../../lib/store';
import { ChoiceButtons, Feedback, Gapped, RuleSheet } from './parts';
import { tr, trx } from '../../i18n';

/** what went wrong, after a game */
function Misses({ list }: { list: Claim[] }) {
  if (!list.length) return null;
  return (
    <section className="g-misses">
      <h3>{tr('Worth another look')}</h3>
      {list.map(c => <div key={c.key + c.s}>{!c.ok && <p className="no"><s>{c.s}</s></p>}<p className="yes">{c.fix}</p><p className="small muted">{c.w}</p></div>)}
    </section>
  );
}

// ---------------------------------------------------------------- Right or wrong? (60 seconds)
const RUSH_SECONDS = 60;
export function Rush({ make, record, onExit }: { make: () => Claim[]; record: string; onExit: () => void }) {
  const [phase, setPhase] = useState<'intro' | 'play' | 'over'>('intro');
  const [deck, setDeck] = useState<Claim[]>([]);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(RUSH_SECONDS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState<Claim[]>([]);
  const [show, setShow] = useState<Claim | null>(null); // the clock stands still while a mistake is explained
  const [isRecord, setIsRecord] = useState(false);
  const best = useStore(s => s.gbest)[record];
  const start = () => { touch(); setDeck(make()); setI(0); setLeft(RUSH_SECONDS); setScore(0); setCombo(0); setRight(0); setWrong([]); setShow(null); setIsRecord(false); setPhase('play'); window.scrollTo(0, 0); };

  useEffect(() => {
    if (phase !== 'play' || show) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(), d = (now - last) / 1000; last = now; if (!document.hidden) setLeft(l => Math.max(0, l - d)); }, 100);
    return () => clearInterval(id);
  }, [phase, show]);
  const over = phase === 'play' && !show && (left <= 0 || i >= deck.length);
  useEffect(() => { if (over) { setIsRecord(grammarRecord(record, score)); setPhase('over'); window.scrollTo(0, 0); } }, [over, record, score]);

  const mult = combo >= 10 ? 4 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1;
  const answer = useCallback((says: boolean) => {
    const c = deck[i]; if (phase !== 'play' || show || !c) return;
    touch();
    if (says === c.ok) { setScore(s => s + 10 * mult); setCombo(k => k + 1); setRight(n => n + 1); setI(i + 1); }
    else { setCombo(0); setWrong(w => [...w, c]); grammarMiss(c.key, true); setShow(c); }
  }, [deck, i, phase, show, mult]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') answer(false); if (e.key === 'ArrowRight') answer(true); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [answer]);

  if (phase === 'intro') return (
    <div className="g-title rush">
      <h2>{tr('Right or wrong?')}</h2>
      <p>{trx('You have {0} seconds. Is the sentence good English? Three right in a row double your points, six triple them, ten multiply them by four.', RUSH_SECONDS)}</p>
      <p>{tr('The clock stops while you read why you were wrong.')}</p>
      {best !== undefined && <p className="g-best">{trx('Your record: {0}', <b>{best}</b>)}</p>}
      <button className="btn block" onClick={start}>{tr('Start the clock')}</button>
    </div>
  );
  if (phase === 'over') return (
    <div className="stack">
      <div className="g-title rush center">
        <p>{isRecord ? tr('New record') : left <= 0 ? tr('Time is up') : tr('You judged them all')}</p>
        <div className="g-big">{score}</div>
        <p>{trx('{0} right, {1} wrong{2}', right, wrong.length, best !== undefined && !isRecord ? tr('. Record: {0}', Math.max(best, score)) : '')}</p>
        <div className="row"><button className="btn grow" onClick={start}><Icon name="replay" />{' '}{tr('Again')}</button><button className="btn grow" onClick={onExit}>{tr('Done')}</button></div>
      </div>
      <Misses list={wrong} />
    </div>
  );
  const c = show || deck[i];
  return (
    <div className="g-arena">
      <div className="g-hud"><span className="g-score">{score}</span><span className={`g-combo${mult > 1 ? ' on' : ''}`}>×{mult}</span><span className="g-time">{Math.ceil(left)}</span></div>
      <div className="g-clock" aria-hidden="true"><i style={{ transform: `scaleX(${left / RUSH_SECONDS})` }} className={left < 10 ? 'low' : ''} /></div>
      {c && <div key={i} className="g-claim">{c.s}</div>}
      <div className="g-judge">
        <button className="no" disabled={!!show} onClick={() => answer(false)}><Icon name="close" />{tr('Wrong')}</button>
        <button className="yes" disabled={!!show} onClick={() => answer(true)}><Icon name="check" />{tr('Right')}</button>
      </div>
      {show && <Feedback ok={false} title={show.ok ? tr('This one was right') : tr('There was a mistake')} onNext={() => { setShow(null); setI(i + 1); }}>
        {!show.ok && <p className="g-answer">{show.fix}</p>}<p>{show.w}</p>
      </Feedback>}
    </div>
  );
}

// ---------------------------------------------------------------- High stakes (betting on your own knowledge)
const START = 100;
const verdict = (c: number) => c <= 0 ? tr('Broke. The house always loves a guess.') : c < START ? tr('You are leaving lighter than you came.') : c === START ? tr('Exactly what you came with. Suspicious.') : c < 300 ? tr('A tidy little profit.') : c < 800 ? tr('The dealer is getting nervous.') : tr('They have asked you to leave the casino.');
export function Bet({ make, record, onExit }: { make: () => Claim[]; record: string; onExit: () => void }) {
  const [run, setRun] = useState(0);
  const deck = useMemo(make, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [chips, setChips] = useState(START);
  const [stake, setStake] = useState(0);
  const [res, setRes] = useState<{ ok: boolean; d: number } | null>(null);
  const [wrong, setWrong] = useState<Claim[]>([]);
  const [over, setOver] = useState(false);
  const best = useStore(s => s.gbest)[record];
  const again = () => { setRun(r => r + 1); setI(0); setChips(START); setStake(0); setRes(null); setWrong([]); setOver(false); window.scrollTo(0, 0); };
  if (over) return (
    <div className="stack">
      <div className="g-title bet center">
        <p>{tr('You leave with')}</p><div className="g-big">{chips}</div><p>{verdict(chips)}</p>
        {best !== undefined && <p className="g-best">{trx('Best night: {0}', <b>{best}</b>)}</p>}
        <div className="row"><button className="btn grow" onClick={again}><Icon name="replay" />{' '}{tr('Play again')}</button><button className="btn grow" onClick={onExit}>{tr('Done')}</button></div>
      </div>
      <Misses list={wrong} />
    </div>
  );
  const c = deck[i];
  const bets = [10, 25, 50].filter(b => b < chips);
  const say = (v: boolean) => {
    touch();
    const ok = v === c.ok, d = ok ? stake : -stake;
    setChips(chips + d); setRes({ ok, d });
    if (!ok) { setWrong(w => [...w, c]); grammarMiss(c.key, true); }
  };
  const nextRound = () => {
    if (i + 1 >= deck.length || chips <= 0) { grammarRecord(record, chips); setOver(true); }
    else { setI(i + 1); setStake(0); setRes(null); }
    window.scrollTo(0, 0);
  };
  return (
    <div className="g-arena">
      <div className="g-hud bet"><span className="g-chips"><span>{tr('Chips')}</span>{chips}</span><span className="muted small">{trx('Round {0} of {1}', i + 1, deck.length)}</span></div>
      <div key={i} className="g-claim felt">{c.s}</div>
      <div className="g-stakes" role="group" aria-label={tr('Your bet')}>
        {bets.map(b => <button key={b} aria-pressed={stake === b} disabled={!!res} onClick={() => setStake(b)}>{b}</button>)}
        <button aria-pressed={stake === chips && !res} disabled={!!res} onClick={() => setStake(chips)}>{tr('All in')}</button>
      </div>
      <p className="small muted center">{stake ? tr('You are betting {0}. Is this good English?', stake) : tr('First place your bet. The surer you are, the more you bet.')}</p>
      <div className="g-judge">
        <button className="no" disabled={!stake || !!res} onClick={() => say(false)}><Icon name="close" />{tr('Wrong')}</button>
        <button className="yes" disabled={!stake || !!res} onClick={() => say(true)}><Icon name="check" />{tr('Right')}</button>
      </div>
      {res && <Feedback ok={res.ok} title={res.ok ? tr('You win {0} chips', res.d) : tr('You lose {0} chips', -res.d)} onNext={nextRound} next={i + 1 >= deck.length || chips <= 0 ? tr('Cash out') : tr('Next round')}>
        {!c.ok && <p className="g-answer">{c.fix}</p>}{c.ok && !res.ok && <p>{tr('The sentence is correct.')}</p>}<p>{c.w}</p>
      </Feedback>}
    </div>
  );
}

// ---------------------------------------------------------------- The Ladder (twelve questions, three lifelines)
const PRIZE = [100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 125000, 500000, 1000000];
const SAFE = [3, 7];
const usd = (n: number) => '$' + n.toLocaleString('en-US');
export interface LadderQ { key: string; topic: Topic; c: Choice }
export function Ladder({ make, record, onExit }: { make: () => LadderQ[]; record: string; onExit: () => void }) {
  const [run, setRun] = useState(0);
  const qs = useMemo(make, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [spare, setSpare] = useState(PRIZE.length); // questions after the twelfth are used by "Swap"
  const [order, setOrder] = useState<number[]>(() => PRIZE.map((_, k) => k));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [hide, setHide] = useState<string[]>([]);
  const [used, setUsed] = useState<string[]>([]);
  const [rule, setRule] = useState(false);
  const [end, setEnd] = useState<{ won: number; why: 'lost' | 'left' | 'top' } | null>(null);
  const best = useStore(s => s.gbest)[record];
  const top = useRef<HTMLDivElement>(null);
  const finish = (won: number, why: 'lost' | 'left' | 'top') => { grammarRecord(record, won); setEnd({ won, why }); window.scrollTo(0, 0); };
  const again = () => { setRun(r => r + 1); setSpare(PRIZE.length); setOrder(PRIZE.map((_, k) => k)); setI(0); setPicked(null); setHide([]); setUsed([]); setEnd(null); window.scrollTo(0, 0); };
  if (end) return (
    <div className="g-title ladder center">
      <p>{end.why === 'top' ? tr('You reached the top') : end.why === 'left' ? tr('You took the money') : tr('You fell off the ladder')}</p>
      <div className="g-big">{usd(end.won)}</div>
      <p>{end.why === 'top' ? tr('Twelve out of twelve. Nobody argues with your grammar now.') : end.why === 'left' ? tr('A wise decision. Probably.') : end.won ? tr('But the safe step saved some of it.') : tr('Everybody starts at the bottom.')}</p>
      {best !== undefined && <p className="g-best">{trx('Best result: {0}', <b>{usd(best)}</b>)}</p>}
      <div className="row"><button className="btn grow" onClick={again}><Icon name="replay" />{' '}{tr('Climb again')}</button><button className="btn grow" onClick={onExit}>{tr('Done')}</button></div>
    </div>
  );
  const q = qs[order[i]];
  const ok = picked === q.c.o[0];
  const safe = [...SAFE].reverse().find(s => i > s);
  const use = (l: string) => { touch(); setUsed(u => [...u, l]); };
  const next = () => {
    if (!ok) return finish(safe === undefined ? 0 : PRIZE[safe], 'lost');
    if (i + 1 >= PRIZE.length) return finish(PRIZE[i], 'top');
    setI(i + 1); setPicked(null); setHide([]); window.scrollTo(0, 0);
  };
  return (
    <div className="g-arena" ref={top}>
      <div className="g-rungs" aria-label={tr('Question {0} of {1}', i + 1, PRIZE.length)}>{PRIZE.map((_, k) => <i key={k} className={`${k < i ? 'done' : k === i ? 'cur' : ''}${SAFE.includes(k) ? ' safe' : ''}`} />)}</div>
      <div className="g-hud"><span className="g-prize">{trx('For {0}', usd(PRIZE[i]))}</span><span className="small muted">{safe === undefined ? tr('Safe step at {0}', usd(PRIZE[SAFE[0]])) : tr('Safe: {0}', usd(PRIZE[safe]))}</span></div>
      <div key={order[i]} className="g-ladder-q">
        <Gapped q={q.c.q} value={picked === null ? undefined : q.c.o[0]} state={picked === null ? undefined : 'ok'} />
        <ChoiceButtons c={q.c} picked={picked} hide={hide} onPick={o => { touch(); setPicked(o); if (o !== q.c.o[0]) grammarMiss(q.key, true); }} />
      </div>
      <div className="g-lines" role="group" aria-label={tr('Lifelines')}>
        <button disabled={used.includes('cut') || picked !== null} onClick={() => { use('cut'); setHide([q.c.o[1 + Math.floor(Math.random() * (q.c.o.length - 1))]]); }}><b>{tr('Remove one')}</b><span>{tr('wrong answer')}</span></button>
        <button disabled={used.includes('rule') || picked !== null} onClick={() => { use('rule'); setRule(true); }}><b>{tr('See the rule')}</b><span>{tr('just once')}</span></button>
        <button disabled={used.includes('swap') || picked !== null || spare >= qs.length} onClick={() => { use('swap'); const n = order.slice(); n[i] = spare; setOrder(n); setSpare(spare + 1); setHide([]); }}><b>{tr('Swap it')}</b><span>{tr('new question')}</span></button>
      </div>
      {i > 0 && picked === null && <button className="btn ghost block" onClick={() => finish(PRIZE[i - 1], 'left')}>{trx('Stop here and take {0}', usd(PRIZE[i - 1]))}</button>}
      {picked !== null && <Feedback ok={ok} title={ok ? SAFE.includes(i) ? tr('{0} is safe now', usd(PRIZE[i])) : tr('{0} is yours', usd(PRIZE[i])) : undefined} onNext={next} next={ok ? i + 1 >= PRIZE.length ? tr('Collect it') : tr('Climb on') : tr('See the result')}><p>{q.c.w}</p></Feedback>}
      <RuleSheet topic={q.topic} open={rule} onClose={() => setRule(false)} />
    </div>
  );
}
