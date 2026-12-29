import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton } from '../../components/ui';
import { playClip } from '../../lib/audio';
import { getState, grammarRecord, graduateWords, SET_GOAL, touch, trainWords, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { alike, brief, decoys, isLetter, meaning, split, type Entry } from '../../lib/vocab';
import { ChoiceButtons, Feedback } from '../grammar/parts';
import { Answer, Dots, Example, Meaning, Sub } from './parts';
import { tr, trx } from '../../i18n';

export interface GameProps { set: Entry[]; pool: Record<string, Entry[]>; onExit: () => void; onFinish?: (m: Marks) => void; /** not from "My words": own records, no strength dots */ rec?: string;
  /** own wrong answers instead of other words */ fake?: (e: Entry, n: number) => Entry[] }

// ---------------------------------------------------------------- what a game changes in the strength of the words
export type Marks = Record<string, { ok: number; bad: number }>;
/** collects the answers; saves them once: at the end, or when the learner leaves in the middle */
function useMarks(full: number) {
  const marks = useRef<Marks>({}), saved = useRef(false);
  const mark = useCallback((e: Entry, ok: boolean) => { touch(); const m = marks.current[e.k] ||= { ok: 0, bad: 0 }; if (ok) m.ok++; else m.bad++; }, []);
  const save = useCallback((finished: boolean) => {
    const ks = Object.keys(marks.current);
    if (saved.current || !ks.length) return;
    saved.current = true;
    const d: Record<string, number> = {};
    for (const k of ks) { const { ok, bad } = marks.current[k]; d[k] = !bad && ok ? (finished ? full : 1) : bad > 1 ? (full > 1 ? 0 : -1) : full > 1 && ok ? 1 : 0; }
    trainWords(d);
  }, [full]);
  const reset = useCallback(() => { save(true); marks.current = {}; saved.current = false; }, [save]);
  useEffect(() => () => save(false), [save]);
  return { marks, mark, save, reset };
}

/** the end of every game: the result and every word with its strength */
function Over({ title, big, sub, record, set, marks, onAgain, onExit, lesson }: { lesson?: boolean; title: string; big: string; sub?: string; record?: string; set: Entry[]; marks: Marks; onAgain: () => void; onExit: () => void }) {
  const vset = useStore(s => s.vset);
  const learned = set.filter(e => (vset[e.k] ?? 0) >= SET_GOAL);
  const rows = set.filter(e => lesson || e.k in vset).sort((a, b) => (marks[b.k]?.bad || 0) - (marks[a.k]?.bad || 0));
  return (
    <div className="stack">
      <div className="g-title words center">
        <p>{title}</p><div className="g-big">{big}</div>{sub && <p>{sub}</p>}{record && <p className="g-best">{record}</p>}
        <div className="row"><button className="btn grow" onClick={onAgain}><Icon name="replay" />{' '}{tr('Again')}</button><button className="btn grow" onClick={onExit}>{tr('Done')}</button></div>
      </div>
      {learned.length > 0 && <Learned list={learned} />}
      <section className="card vs-result">
        {rows.map(e => <div key={e.k} className="vs-line"><div className="grow"><b>{e.x.w}</b><span>{meaning(e)}</span></div>{marks[e.k]?.bad ? <span className="pill bad">{tr('Mistakes: {0}', marks[e.k].bad)}</span> : null}{lesson ? !marks[e.k]?.bad && <span className="vs-okmark"><Icon name="check" /></span> : <Dots n={vset[e.k]} />}</div>)}
      </section>
    </div>
  );
}
export function Learned({ list }: { list: Entry[] }) {
  return (
    <div className="vs-learned">
      <Icon name="trophy" />
      <div className="grow"><b>{trx('Words learned: {0}', list.length)}</b><span>{list.map(e => e.x.w).join(', ')}</span></div>
      <button className="btn small dark" onClick={() => graduateWords(list.map(e => e.k))}>{tr('Move to “Known”')}</button>
    </div>
  );
}

// ---------------------------------------------------------------- one question
export type Kind = 'mean' | 'word' | 'listen' | 'gap' | 'spell';
interface Q { t: Kind; e: Entry; o: Entry[] }
const TASK: Record<Kind, string> = { mean: tr('What does it mean?'), word: tr('Which word is it?'), listen: tr('Listen. What does it mean?'), gap: tr('Which word is missing?'), spell: tr('Put the letters in order') };
function question(t: Kind, e: Entry, set: Entry[], pool: Record<string, Entry[]>): Q {
  if (t === 'listen' && !e.x.c) t = 'mean';
  if (t === 'gap' && !split(e)) t = 'word';
  if (t === 'spell' && [...e.x.w].filter(isLetter).length < 3) t = 'word';
  return { t, e, o: t === 'spell' ? [] : [e, ...decoys(e, set.filter(s => s !== e), pool[e.l] || [], 3)] };
}
function Question({ q, onDone, again }: { q: Q; onDone: (ok: boolean) => void; again?: boolean }) {
  const { t, e } = q;
  const [picked, setPicked] = useState<string | null>(null);
  const [ok, setOk] = useState<boolean | null>(null);
  const show = (x: Entry) => t === 'mean' || t === 'listen' ? brief(x) : x.x.w;
  const c = useMemo(() => ({ q: '', o: q.o.map(show), w: '' }), [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = t === 'gap' ? split(e) : null;
  useEffect(() => { if (t === 'listen') playClip(e.x.c).catch(() => {}); }, [t, e]);
  const finish = (r: boolean) => { touch(); setOk(r); if (t !== 'listen' && e.x.c) playClip(e.x.c).catch(() => {}); };
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{TASK[t]}</span>{again && <span className="pill">{tr('Second try')}</span>}</div>
      {t === 'mean' && <div className="vs-word"><div className="grow"><h2>{e.x.w}</h2><Sub e={e} /></div>{e.x.c && <PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} />}</div>}
      {t === 'word' && <p className="vs-ask">{meaning(e)}</p>}
      {t === 'listen' && <div className="vs-ear"><PlayButton clip={e.x.c!} label={tr('Play')} />{e.x.c!.length >= 6 && <PlayButton clip={e.x.c!} slow label={tr('Play slowly')} />}</div>}
      {g && <><p className="g-q" style={{ marginBottom: 8 }}>{g[0]}<span className={`g-gap${ok === null ? '' : ' ok'}`}>{ok === null ? '\u00a0' : g[1]}</span>{g[2]}</p><p className="vs-hint">{meaning(e)}</p></>}
      {t === 'spell'
        ? <Letters e={e} onDone={finish} />
        : <ChoiceButtons c={c} picked={picked} onPick={o => { setPicked(o); finish(o === c.o[0]); }} />}
      {ok !== null && <Feedback ok={ok} onNext={() => onDone(ok)}><Answer e={e} /></Feedback>}
    </div>
  );
}

/** tap the letters one after another; a wrong letter does not go in */
export function Letters({ e, onDone }: { e: Entry; onDone: (ok: boolean) => void }) {
  const w = e.x.w, chars = useMemo(() => [...w], [w]);
  const need = useMemo(() => chars.map((c, i) => ({ c: c.toLowerCase(), i })).filter(x => isLetter(x.c)), [chars]);
  const tiles = useMemo(() => {
    const extra = shuffle([...'aeioulnrst'].filter(c => !need.some(x => x.c === c))).slice(0, need.length > 11 ? 0 : 2);
    return shuffle([...need.map(x => x.c), ...extra]);
  }, [need]);
  const [used, setUsed] = useState<number[]>([]);
  const [bad, setBad] = useState(0);
  const [shake, setShake] = useState(-1);
  const n = used.length, over = n >= need.length;
  const allowed = need.length > 7 ? 2 : 1;
  const tap = (i: number) => {
    if (over || used.includes(i)) return;
    touch();
    if (tiles[i] === need[n].c) {
      setUsed([...used, i]); setShake(-1);
      if (n + 1 === need.length) onDone(bad <= allowed);
    } else { setBad(bad + 1); setShake(i); }
  };
  const hint = () => { setBad(bad + 1); const i = tiles.findIndex((c, k) => c === need[n].c && !used.includes(k)); setUsed([...used, i]); if (n + 1 === need.length) onDone(bad + 1 <= allowed); };
  const onKey = useRef<(k: string) => void>(() => {});
  onKey.current = k => { if (over || !isLetter(k) || k.length !== 1) return; const i = tiles.findIndex((c, j) => c === k.toLowerCase() && !used.includes(j)); if (i >= 0) tap(i); };
  useEffect(() => { const h = (ev: KeyboardEvent) => onKey.current(ev.key); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
  let k = -1;
  return (
    <>
      <p className="vs-ask small">{meaning(e)}</p>
      <div className={`vs-slots${chars.length > 11 ? ' long' : ''}`} aria-label={tr('Your word')}>
        {chars.map((c, i) => { if (!isLetter(c)) return <span key={i} className="fix">{c === ' ' ? '\u00a0' : c}</span>; k++; return <span key={i} className={k < n ? 'on' : k === n ? 'cur' : ''}>{k < n ? c : ''}</span>; })}
      </div>
      <div className="vs-letters">
        {tiles.map((c, i) => <button key={`${i}${shake === i ? `s${bad}` : ''}`} className={`g-tile${shake === i ? ' bad' : ''}`} disabled={over || used.includes(i)} onClick={() => tap(i)}>{c}</button>)}
      </div>
      {!over && <button className="btn ghost block" onClick={hint}>{tr('Show the next letter')}</button>}
    </>
  );
}

// ---------------------------------------------------------------- one kind of question for the whole set
export function Quiz({ set, pool, kind, onExit }: GameProps & { kind: Kind }) {
  const words = useMemo(() => kind === 'listen' ? set.filter(e => e.x.c) : set, [set, kind]);
  const make = () => shuffle(words).map(e => question(kind, e, set, pool));
  const [queue, setQueue] = useState(make);
  const [i, setI] = useState(0);
  const { marks, mark, save, reset } = useMarks(1);
  const [over, setOver] = useState<Marks | null>(null);
  const again = () => { reset(); setQueue(make()); setI(0); setOver(null); window.scrollTo(0, 0); };
  if (over) { const good = words.filter(e => !over[e.k]?.bad).length; return <Over title={good === words.length ? tr('Not a single mistake') : tr('Right on the first try')} big={`${good}/${words.length}`} set={set} marks={over} onAgain={again} onExit={onExit} />; }
  const done = (ok: boolean) => {
    const q = queue[i]; mark(q.e, ok);
    const next = ok ? queue : [...queue, question(kind, q.e, set, pool)];
    setQueue(next); window.scrollTo(0, 0);
    if (i + 1 >= next.length) { save(true); setOver({ ...marks.current }); } else setI(i + 1);
  };
  return <><Bar i={i} n={queue.length} /><Question key={i} q={queue[i]} again={i >= words.length} onDone={done} /></>;
}
function Bar({ i, n }: { i: number; n: number }) {
  return <div className="g-bar-row"><div className="g-bar vs" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={i} aria-label={tr('Progress')}><i style={{ width: `${i / n * 100}%` }} /></div><span className="small muted">{i + 1}/{n}</span></div>;
}

// ---------------------------------------------------------------- the full training: meet five words, then recognize, recall and spell them
type Step = { card: Entry } | { q: Q; again?: boolean };
function plan(set: Entry[], pool: Record<string, Entry[]>, strength: Record<string, number>): Step[] {
  const words = shuffle(set), out: Step[] = [];
  const size = words.length > 5 && words.length < 8 ? 4 : 5;
  for (let a = 0; a < words.length; a += size) {
    const part = words.slice(a, a + size), ask = (t: (e: Entry, i: number) => Kind) => shuffle(part).map((e, i) => ({ q: question(t(e, i), e, set, pool) }));
    out.push(...part.filter(e => !strength[e.k]).map(card => ({ card })), ...ask((_, i) => i % 2 ? 'listen' : 'mean'), ...ask(() => 'word'), ...ask((_, i) => i % 2 ? 'gap' : 'spell'));
  }
  return out;
}
export function Training({ set, pool, onExit, onFinish }: GameProps) {
  const make = () => plan(set, pool, getState().vset);
  const [steps, setSteps] = useState(make);
  const [i, setI] = useState(0);
  const { marks, mark, save, reset } = useMarks(2);
  const [over, setOver] = useState<Marks | null>(null);
  const again = () => { reset(); setSteps(make()); setI(0); setOver(null); window.scrollTo(0, 0); };
  if (over) {
    const asked = steps.filter(s => 'q' in s && !s.again).length, bad = Object.values(over).reduce((n, m) => n + m.bad, 0), pct = Math.max(0, Math.round((1 - bad / asked) * 100));
    return <Over title={pct === 100 ? tr('Not a single mistake') : tr('Training finished')} big={`${pct}%`} lesson={!!onFinish} sub={bad ? onFinish ? tr('The words with mistakes are now in “My words”.') : tr('The words with mistakes are at the top of the list.') : undefined} set={set} marks={over} onAgain={again} onExit={onExit} />;
  }
  const next = (list = steps) => { setSteps(list); window.scrollTo(0, 0); if (i + 1 >= list.length) { save(true); setOver({ ...marks.current }); onFinish?.({ ...marks.current }); } else setI(i + 1); };
  const s = steps[i];
  return (
    <>
      <Bar i={i} n={steps.length} />
      {'card' in s ? <Card key={i} e={s.card} onNext={() => { touch(); next(); }} /> : <Question key={i} q={s.q} again={s.again} onDone={ok => {
        mark(s.q.e, ok);
        if (ok) return next();
        // a mistake comes back four questions later
        const list = steps.slice(); list.splice(Math.min(list.length, i + 5), 0, { q: question(s.q.t, s.q.e, set, pool), again: true }); next(list);
      }} />}
    </>
  );
}
function Card({ e, onNext }: { e: Entry; onNext: () => void }) {
  useEffect(() => { if (e.x.c) playClip(e.x.c).catch(() => {}); }, [e]);
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{tr('New word')}</span></div>
      <article className="vs-card">
        <h2>{e.x.w}</h2><Sub e={e} />
        {e.x.c && <div className="vs-ear small"><PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} />{e.x.c.length >= 6 && <PlayButton clip={e.x.c} slow label={tr('Play {0} slowly', e.x.w)} />}</div>}
        <Meaning e={e} /><Example e={e} />
      </article>
      <button className="btn dark block" onClick={onNext}>{tr('Got it')}{' '}<Icon name="next" /></button>
    </div>
  );
}

// ---------------------------------------------------------------- Pairs
const PAIRS = 5;
const longest = (e: Entry) => Math.max(...e.x.w.split(/[ -]/).map(w => w.length));
export function Pairs({ set, onExit, onFinish, rec: own, fake }: GameProps) {
  const make = () => { const s = shuffle(set), out: Entry[][] = []; const size = s.length > PAIRS && s.length < 8 ? 4 : PAIRS; for (let a = 0; a < s.length; a += size) out.push(s.slice(a, a + size)); return out; };
  const [rounds, setRounds] = useState(make);
  const [r, setR] = useState(0);
  const right = useMemo(() => shuffle(rounds[r]), [rounds, r]);
  const [gone, setGone] = useState<string[]>([]); // words already matched
  const [goneR, setGoneR] = useState<string[]>([]);
  const [a, setA] = useState<string | null>(null);
  const [b, setB] = useState<string | null>(null);
  const [bad, setBad] = useState<[string, string] | null>(null);
  const [miss, setMiss] = useState(0);
  const start = useRef(Date.now());
  const [secs, setSecs] = useState(0);
  const { marks, mark, save, reset } = useMarks(1);
  const [over, setOver] = useState<{ t: number; rec: boolean; m: Marks } | null>(null);
  const rec = `${own || 'v'}pairs:${set.length}`, best = useStore(s => s.gbest)[rec];
  useEffect(() => { if (over) return; const id = setInterval(() => setSecs(Math.floor((Date.now() - start.current) / 1000)), 500); return () => clearInterval(id); }, [over]);
  const again = () => { reset(); setRounds(make()); setR(0); setGone([]); setGoneR([]); setA(null); setB(null); setBad(null); setMiss(0); setSecs(0); start.current = Date.now(); setOver(null); window.scrollTo(0, 0); };
  if (over) return <Over lesson={!!own} title={over.rec ? tr('New record') : tr('All pairs found')} big={trStr(over.t)} sub={miss ? tr('Wrong pairs: {0}', miss) : tr('Not a single wrong pair')} record={best !== undefined ? tr('Your record: {0}', trStr(-best)) : undefined} set={set} marks={over.m} onAgain={again} onExit={onExit} />;
  const list = rounds[r];
  const tryPair = (ka: string, kb: string) => {
    const ea = list.find(e => e.k === ka)!, eb = list.find(e => e.k === kb)!;
    const ok = ka === kb || (alike(ea, eb) && brief(ea) === brief(eb));
    mark(ea, ok); setA(null); setB(null);
    if (!ok) { setMiss(miss + 1); setBad([ka, kb]); setTimeout(() => setBad(null), 550); return; }
    if (ea.x.c) playClip(ea.x.c).catch(() => {});
    const g = [...gone, ka]; setGone(g); setGoneR([...goneR, kb]);
    if (g.length === list.length) setTimeout(() => {
      if (r + 1 < rounds.length) { setR(r + 1); setGone([]); setGoneR([]); return; }
      const t = Math.max(1, Math.round((Date.now() - start.current) / 1000));
      const old = getState().gbest[rec]; grammarRecord(rec, -t);
      save(true); onFinish?.({ ...marks.current }); setOver({ t, rec: old !== undefined && -t > old, m: { ...marks.current } }); window.scrollTo(0, 0);
    }, 420);
  };
  return (
    <div className="g-arena">
      <div className="g-hud"><span className="g-score">{trStr(secs)}</span><span className="muted small">{trx('Part {0} of {1}', r + 1, rounds.length)}</span></div>
      <p className="small muted" style={{ marginBottom: 10 }}>{fake ? tr('Tap a verb, then its forms.') : tr('Tap a word, then its meaning.')}</p>
      <div className={`vs-pairs${list.some(e => longest(e) > 11) ? ' wide' : ''}`} key={r}>
        <div>{list.map(e => <button key={e.k} style={longest(e) > 16 ? { fontSize: 14 } : longest(e) > 12 ? { fontSize: 16 } : undefined} className={`w${gone.includes(e.k) ? ' gone' : ''}${bad?.[0] === e.k ? ' bad' : ''}`} aria-pressed={a === e.k} disabled={gone.includes(e.k)} onClick={() => { touch(); if (b) tryPair(e.k, b); else setA(a === e.k ? null : e.k); }}>{e.x.w}</button>)}</div>
        <div>{right.map(e => <button key={e.k} className={`m${goneR.includes(e.k) ? ' gone' : ''}${bad?.[1] === e.k ? ' bad' : ''}`} aria-pressed={b === e.k} disabled={goneR.includes(e.k)} onClick={() => { touch(); if (a) tryPair(a, e.k); else setB(b === e.k ? null : e.k); }}>{brief(e)}</button>)}</div>
      </div>
    </div>
  );
}
const trStr = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---------------------------------------------------------------- True or false (60 seconds)
const SECONDS = 60;
interface Claim { e: Entry; m: Entry; ok: boolean }
function claims(set: Entry[], pool: Record<string, Entry[]>, fake?: GameProps['fake']): Claim[] {
  const out: Claim[] = [];
  while (out.length < 80) {
    let round = shuffle(set);
    if (out.length && round.length > 1 && round[0] === out[out.length - 1].e) round = [...round.slice(1), round[0]];
    for (const e of round) { const ok = Math.random() < .5, d = ok ? undefined : fake ? fake(e, 1)[0] : decoys(e, set.filter(s => s !== e), pool[e.l] || [], 1)[0]; out.push({ e, m: d || e, ok: !d }); }
  }
  return out;
}
export function Speed({ set, pool, onExit, onFinish, rec: own, fake }: GameProps) {
  const rec = `${own || 'v'}speed`, best = useStore(s => s.gbest)[rec];
  const [deck, setDeck] = useState(() => claims(set, pool, fake));
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [stop, setStop] = useState(false);
  const { marks, mark, save, reset } = useMarks(1);
  const [over, setOver] = useState<{ rec: boolean; m: Marks } | null>(null);
  useEffect(() => {
    if (over || stop) return;
    let last = performance.now();
    const id = setInterval(() => { const now = performance.now(), d = (now - last) / 1000; last = now; if (!document.hidden) setLeft(l => Math.max(0, l - d)); }, 100);
    return () => clearInterval(id);
  }, [over, stop]);
  const end = !over && !stop && (left <= 0 || i >= deck.length);
  const done = useRef(onFinish); done.current = onFinish;
  useEffect(() => { if (end) { save(true); done.current?.({ ...marks.current }); setOver({ rec: grammarRecord(rec, score), m: { ...marks.current } }); window.scrollTo(0, 0); } }, [end, save, score, marks, rec]);
  const mult = combo >= 10 ? 4 : combo >= 6 ? 3 : combo >= 3 ? 2 : 1;
  const answer = useCallback((says: boolean) => {
    const c = deck[i]; if (over || stop || !c || left <= 0) return;
    const ok = says === c.ok; mark(c.e, ok);
    if (ok) { setScore(s => s + 10 * mult); setCombo(k => k + 1); setI(i + 1); } else { setCombo(0); setStop(true); }
  }, [deck, i, over, stop, left, mult, mark]);
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') answer(false); if (e.key === 'ArrowRight') answer(true); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [answer]);
  if (over) return <Over lesson={!!own} title={over.rec ? tr('New record') : tr('Time is up')} big={String(score)} record={best !== undefined ? tr('Your record: {0}', best) : undefined} set={set} marks={over.m} onExit={onExit}
    onAgain={() => { reset(); setDeck(claims(set, pool, fake)); setI(0); setLeft(SECONDS); setScore(0); setCombo(0); setStop(false); setOver(null); window.scrollTo(0, 0); }} />;
  const c = deck[Math.min(i, deck.length - 1)];
  return (
    <div className="g-arena">
      <div className="g-hud"><span className="g-score">{score}</span><span className={`g-combo${mult > 1 ? ' on' : ''}`}>×{mult}</span><span className="g-time">{Math.ceil(left)}</span></div>
      <div className="g-clock" aria-hidden="true"><i style={{ transform: `scaleX(${left / SECONDS})` }} className={left < 10 ? 'low' : ''} /></div>
      <div key={i} className="g-claim vs"><div><b>{c.e.x.w}</b><span>{brief(c.m)}</span></div></div>
      <div className="g-judge">
        <button className="no" disabled={stop} onClick={() => answer(false)}><Icon name="close" />{tr('False')}</button>
        <button className="yes" disabled={stop} onClick={() => answer(true)}><Icon name="check" />{tr('True')}</button>
      </div>
      {stop && <Feedback ok={false} title={c.ok ? tr('This one was true') : fake ? tr('Look at the right forms') : tr('It means something else')} onNext={() => { setStop(false); setI(i + 1); }}><Answer e={c.e} /></Feedback>}
    </div>
  );
}

// ---------------------------------------------------------------- Falling words: choose the meaning before the word lands
const LIVES = 3;
export function Rain({ set, pool, onExit, onFinish, rec: own, fake }: GameProps) {
  const rec = `${own || 'v'}rain`, best = useStore(s => s.gbest)[rec];
  const { marks, mark, save, reset } = useMarks(1);
  const deal = useCallback((prev?: Entry): Q => { const c = set.length > 1 && prev ? set.filter(e => e !== prev) : set; const e = c[Math.floor(Math.random() * c.length)]; return { t: 'mean', e, o: shuffle([e, ...(fake ? fake(e, 2) : decoys(e, set.filter(s => s !== e), pool[e.l] || [], 2))]) }; }, [set, pool, fake]);
  const [q, setQ] = useState<Q>(() => deal());
  const [n, setN] = useState(0);
  const [y, setY] = useState(0);
  const [x, setX] = useState(30);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [res, setRes] = useState<{ ok: boolean; pick?: string } | null>(null);
  const [over, setOver] = useState<{ rec: boolean; m: Marks } | null>(null);
  const secs = Math.max(2.8, 8 - score * .16);
  const settle = useCallback((ok: boolean, pick?: string) => {
    if (res || over) return;
    mark(q.e, ok); setRes({ ok, pick });
    if (ok) setScore(s => s + 1); else setLives(l => l - 1);
    const dead = !ok && lives <= 1;
    setTimeout(() => {
      if (dead) { save(true); onFinish?.({ ...marks.current }); setOver({ rec: grammarRecord(rec, score), m: { ...marks.current } }); window.scrollTo(0, 0); return; }
      setQ(deal(q.e)); setY(0); setX(8 + Math.random() * 50); setN(k => k + 1); setRes(null);
    }, ok ? 420 : 1700);
  }, [res, over, mark, q, lives, save, score, marks, deal, rec, onFinish]);
  const land = useRef(settle); land.current = settle;
  useEffect(() => {
    if (res || over) return;
    let last = performance.now(), v = 0, raf = 0;
    const step = (t: number) => { const d = (t - last) / 1000; last = t; if (!document.hidden && d < .5) { v += d / secs; setY(Math.min(1, v)); } if (v >= 1) land.current(false); else raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n, res, over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (over) return <Over lesson={!!own} title={over.rec ? tr('New record') : tr('Words caught')} big={String(score)} record={best !== undefined ? tr('Your record: {0}', best) : undefined} set={set} marks={over.m} onExit={onExit}
    onAgain={() => { reset(); setScore(0); setLives(LIVES); setQ(deal()); setY(0); setRes(null); setN(k => k + 1); setOver(null); window.scrollTo(0, 0); }} />;
  return (
    <div className="g-arena vs-rain">
      <div className="g-hud"><span className="g-score">{score}</span><span className="vs-lives" aria-label={tr('Lives: {0}', lives)}>{Array.from({ length: LIVES }, (_, i) => <i key={i} className={i < lives ? 'on' : ''} />)}</span></div>
      <div className="vs-sky">
        <div key={n} className={`vs-drop${res ? res.ok ? ' ok' : ' no' : ''}`} style={{ top: `calc(${y} * (100% - 58px))`, left: `${x}%`, transform: `translateX(-${x}%)` }}>{q.e.x.w}</div>
      </div>
      <div className="g-opts">
        {q.o.map(o => <button key={o.k} className={`g-opt${res ? o === q.e ? ' right' : o.k === res.pick ? ' wrong' : ' off' : ''}`} disabled={!!res} onClick={() => settle(o === q.e, o.k)}>{brief(o)}</button>)}
      </div>
    </div>
  );
}
