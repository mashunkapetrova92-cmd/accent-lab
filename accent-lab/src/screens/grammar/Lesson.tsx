import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { Celebrate, ErrorBox, Loading, ScoreRing } from '../../components/ui';
import { claims, itemsOf, levelOf, loadGrammar, type Item, type Topic } from '../../lib/grammar';
import { GRAMMAR_PASS, grammarMiss, setGrammar, touch, useAsync, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { back, go } from '../../router';
import { Bet, Rush } from './games';
import { ChoiceButtons, ExerciseCard, Feedback, Gapped, RuleBlocks, RuleSheet } from './parts';
import Scene from './Scene';
import { tr, trx } from '../../i18n';

type Tab = 'rule' | 'practice' | 'play';
type Play = 'scene' | 'rush' | 'bet';

export default function Lesson({ id }: { id: string }) {
  const { data, error } = useAsync(() => loadGrammar(levelOf(id)), [id]);
  const topic = data?.find(t => t.id === id);
  if (error) return <div className="screen"><ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!data) return <div className="screen"><Loading lines={4} /></div>;
  if (!topic) return <div className="screen"><ErrorBox text={tr('This topic was not found.')} /></div>;
  return <LessonInner topic={topic} next={data[data.indexOf(topic) + 1]} />;
}

function LessonInner({ topic, next }: { topic: Topic; next?: Topic }) {
  const p = useStore(s => s.grammar)[topic.id];
  const [tab, setTab] = useState<Tab>(() => p?.read && (p.best || 0) < GRAMMAR_PASS ? 'practice' : 'rule');
  const [play, setPlay] = useState<Play | null>(null);
  const open = (t: Tab) => { touch(); setPlay(null); setTab(t); window.scrollTo(0, 0); };
  const mastered = (p?.best || 0) >= GRAMMAR_PASS;
  const TABS: [Tab, string, boolean][] = [['rule', tr('Rule'), !!p?.read], ['practice', tr('Practice'), mastered], ['play', tr('[tab]Games'), (p?.scene || 0) >= 100]];
  return (
    <div className="screen g-lesson">
      <div className="lesson-head">
        <button className="icon-btn" onClick={() => play ? setPlay(null) : back('/grammar')} aria-label={tr('Back')}><Icon name="back" /></button>
        <div className="grow"><h1>{topic.t}</h1><div className="small muted">{levelOf(topic.id)} · {topic.g}</div></div>
      </div>
      {!play && <div className="seg" role="tablist" aria-label={tr('Lesson')}>
        {TABS.map(([t, label, done]) => <button key={t} role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => open(t)}>{done && <Icon name="check" size={16} />}{label}</button>)}
      </div>}
      {tab === 'rule' && <Rule topic={topic} onDone={() => { setGrammar(topic.id, { read: true }); open('practice'); }} />}
      {tab === 'practice' && <Practice topic={topic} next={next} onPlay={() => open('play')} />}
      {tab === 'play' && !play && <Menu topic={topic} onPick={g => { touch(); setPlay(g); window.scrollTo(0, 0); }} />}
      {play === 'scene' && <Scene topic={topic} onExit={() => setPlay(null)} />}
      {play === 'rush' && <Rush make={() => claims([topic], 40)} record={`rush:${topic.id}`} onExit={() => setPlay(null)} />}
      {play === 'bet' && <Bet make={() => claims([topic], 8)} record={`bet:${topic.id}`} onExit={() => setPlay(null)} />}
    </div>
  );
}

/** the rule, one point per page, each with a question to try at once */
function Rule({ topic, onDone }: { topic: Topic; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const p = topic.p[i], last = i === topic.p.length - 1;
  const move = (k: number) => { touch(); setPicked(null); setI(k); window.scrollTo(0, 0); };
  return (
    <div className="g-rule">
      <div className="g-steps" aria-label={tr('Part {0} of {1}', i + 1, topic.p.length)}>{topic.p.map((x, k) => <button key={k} aria-label={x.h} aria-current={k === i ? 'step' : undefined} className={k < i ? 'done' : ''} onClick={() => move(k)} />)}</div>
      {i === 0 && <p className="g-intro">{topic.i}</p>}
      <article key={i} className="card g-point">
        <h2>{p.h}</h2>
        <RuleBlocks blocks={p.b} />
      </article>
      <section className="g-try">
        <h3>{tr('Try it')}</h3>
        <Gapped q={p.q.q} value={picked === null ? undefined : p.q.o[0]} state={picked === null ? undefined : 'ok'} />
        <ChoiceButtons c={p.q} picked={picked} onPick={o => { touch(); setPicked(o); grammarMiss(`${topic.id}|p${i}`, o !== p.q.o[0]); }} />
      </section>
      {picked !== null && <Feedback ok={picked === p.q.o[0]} onNext={() => last ? onDone() : move(i + 1)} next={last ? tr('Start practice') : tr('Next part')}><p>{p.q.w}</p></Feedback>}
    </div>
  );
}

// recognition first, then production; the order inside each group changes every time
const ORDER: Record<string, number> = { c: 0, f: 1, s: 2, o: 3, t: 4 };
const plan = (t: Topic) => shuffle(itemsOf(t)).sort((a, b) => ORDER[a.x.k] - ORDER[b.x.k]);

function Practice({ topic, next, onPlay }: { topic: Topic; next?: Topic; onPlay: () => void }) {
  const [run, setRun] = useState(0);
  const items = useMemo(() => plan(topic), [topic, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const [party, setParty] = useState(false);
  const best = useStore(s => s.grammar)[topic.id]?.best;
  const [res, setRes] = useState<{ right: number; total: number } | null>(null);
  const again = () => { setRes(null); setRun(r => r + 1); window.scrollTo(0, 0); };
  if (res) {
    const pct = Math.round(res.right / res.total * 100), pass = pct >= GRAMMAR_PASS;
    return (
      <div className="card stack center" style={{ marginTop: 4 }}>
        {party && <Celebrate title={tr('Rule mastered')} text={topic.t} onDone={() => setParty(false)} />}
        <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={pct} label="%" /></div>
        <h2 style={{ fontSize: 24 }}>{pct === 100 ? tr('Flawless.') : pass ? tr('You have got this rule.') : tr('Nearly there.')}</h2>
        <p className="lead">{trx('{0} of {1} right on the first try.{2}', res.right, res.total, !pass ? ' ' + tr('You need {0}% to master the rule.', GRAMMAR_PASS) : '')}</p>
        <div className="stack">
          {pass && <button className="btn primary block" onClick={onPlay}>{tr('Use it in a real situation')}{' '}<Icon name="next" /></button>}
          {pass && next && <button className="btn block" onClick={() => { go(`/grammar/${next.id}`); }}>{trx('Next topic: {0}', next.t)}</button>}
          <button className={`btn block${pass ? '' : ' primary'}`} onClick={again}><Icon name="replay" />{' '}{tr('Practice again')}</button>
        </div>
      </div>
    );
  }
  return <Trainer key={run} items={items} onFinish={(right, total) => {
    const pct = Math.round(right / total * 100);
    if (pct >= GRAMMAR_PASS && (best || 0) < GRAMMAR_PASS) setParty(true);
    setGrammar(topic.id, { best: pct, read: true }); setRes({ right, total }); window.scrollTo(0, 0);
  }} />;
}

/** a queue of exercises: the ones answered wrong come back at the end until they are right */
export function Trainer({ items, onFinish }: { items: Item[]; onFinish: (right: number, total: number) => void }) {
  const [queue, setQueue] = useState<Item[]>(items);
  const [i, setI] = useState(0);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [streak, setStreak] = useState(0);
  const [rule, setRule] = useState(false);
  const it = queue[i];
  const retry = i >= items.length;
  const done = (ok: boolean) => {
    touch();
    const m = new Set(missed); let q = queue;
    if (!ok) { m.add(it.key); q = [...queue, it]; }
    if (!retry) grammarMiss(it.key, !ok); // a mistake stays on the list until it is right on the first try
    setMissed(m); setQueue(q); setStreak(ok ? streak + 1 : 0); window.scrollTo(0, 0);
    if (i + 1 >= q.length) onFinish(items.length - m.size, items.length); else setI(i + 1);
  };
  return (
    <div className="g-trainer">
      <div className="g-bar-row">
        <div className="g-bar" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={i} aria-label={tr('Progress')}><i style={{ width: `${i / queue.length * 100}%` }} /></div>
        {streak >= 3 && <span className="g-streak" key={streak}><Icon name="flame" />{streak}</span>}
        <button className="btn small" onClick={() => setRule(true)}><Icon name="book" />{' '}{tr('Rule')}</button>
      </div>
      <ExerciseCard key={i} x={it.x} onDone={done} onRule={() => setRule(true)} note={retry ? tr('Second try') : undefined} />
      <RuleSheet topic={it.topic} open={rule} onClose={() => setRule(false)} />
    </div>
  );
}

function Menu({ topic, onPick }: { topic: Topic; onPick: (g: Play) => void }) {
  const best = useStore(s => s.gbest), scene = useStore(s => s.grammar)[topic.id]?.scene;
  const G: { id: Play; t: string; d: string; r?: string }[] = [
    { id: 'scene', t: topic.d.t, d: topic.d.s, r: scene === undefined ? undefined : `${scene}%` },
    { id: 'rush', t: tr('Right or wrong?'), d: tr('Sixty seconds. Judge as many sentences as you can. Combos score extra.'), r: best[`rush:${topic.id}`]?.toString() },
    { id: 'bet', t: tr('High stakes'), d: tr('You have 100 chips. How sure are you that the sentence is correct?'), r: best[`bet:${topic.id}`]?.toString() },
  ];
  return (
    <div className="stack">
      {G.map(g => (
        <button key={g.id} className={`g-game ${g.id}`} onClick={() => onPick(g.id)}>
          <span className="g-game-k">{g.id === 'scene' ? tr('Real situation') : tr('Game')}{g.r !== undefined && <span>{trx('Best {0}', g.r)}</span>}</span>
          <b>{g.t}</b><span>{g.d}</span>
        </button>
      ))}
    </div>
  );
}
