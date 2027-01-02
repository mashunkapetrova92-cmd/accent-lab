import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Icon from '../../components/Icon';
import { Sheet } from '../../components/ui';
import { shuffle } from '../../lib/text';
import { bare, fill, isTyped, noHint, tidy, type Block, type Choice, type Exercise, type Topic } from '../../lib/grammar';
import { tr, trx } from '../../i18n';

/** text with *highlighted* parts */
export function Rich({ t }: { t: string }) {
  return <>{t.split('*').map((s, i) => i % 2 ? <b key={i} className="g-hl">{s}</b> : <Fragment key={i}>{s}</Fragment>)}</>;
}

/** places where a long Russian heading may break, with a hyphen (Safari does not find them itself) */
const V = '[аеёиоуыэюя]', C = '[бвгджзклмнпрстфхцчшщ]';
const BREAK = new RegExp(`(${V}ль|${V}${C}|${V})(?=${C}${V}.)`, 'gi');
const soft = (s: string) => s.replace(/[а-яё]{9,}/gi, w => w.replace(BREAK, (m, _a, at: number) => at > 0 ? m + '\u00ad' : m));

/** a table that always fits the width of the screen: long headings (Russian ones above all) get smaller and may break */
function FitTable({ cols, children }: { cols: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current, t = b?.querySelector('table'); if (!b || !t) return;
      for (const f of ['', ' f1', ' f2', ' f3']) { t.className = `g-table c${cols}${f}`; if (t.offsetWidth <= b.clientWidth) break; }
    };
    fit(); document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, [cols, children]);
  return <div className="g-table-wrap" ref={box}><table className={`g-table c${cols}`}>{children}</table></div>;
}

export function RuleBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.k === 'p') return <p key={i} className="g-text"><Rich t={b.t} /></p>;
        if (b.k === 'e') return <ul key={i} className="g-ex">{b.e.map((e, j) => <li key={j}><Rich t={e} /></li>)}</ul>;
        if (b.k === 'x') return (
          <div key={i} className="g-fix">
            <p className="no"><Icon name="close" /><span><span className="sr">{tr('Wrong:')}{' '}</span><Rich t={b.a} /></span></p>
            <p className="yes"><Icon name="check" /><span><span className="sr">{tr('Right:')}{' '}</span><Rich t={b.z} /></span></p>
          </div>
        );
        const cols = b.r[0].length;
        return (
          <FitTable key={i} cols={cols}>
            <thead><tr>{b.r[0].map((c, j) => <th key={j}><Rich t={soft(c)} /></th>)}</tr></thead>
            {b.r.length > 1 && <tbody>{b.r.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}><Rich t={c} /></td>)}</tr>)}</tbody>}
          </FitTable>
        );
      })}
    </>
  );
}

/** the whole rule, one tap away from any exercise */
export function RuleSheet({ topic, open, onClose }: { topic: Topic; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} label={tr('Rule: {0}', topic.t)}>
      <div className="row" style={{ alignItems: 'flex-start', marginBottom: 4 }}>
        <h2 className="grow" style={{ fontSize: 24 }}>{topic.t}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={tr('Close')}><Icon name="close" /></button>
      </div>
      {topic.p.map((p, i) => <section key={i} className="g-sheet-point"><h3>{p.h}</h3><RuleBlocks blocks={p.b} /></section>)}
    </Sheet>
  );
}

/** sentence with its gap(s): empty, or filled in after answering */
export function Gapped({ q, value, state }: { q: string; value?: string; state?: 'ok' | 'no' }) {
  const bits = q.split('___');
  const parts = value === undefined ? [] : bits.length > 2 ? value.split(' … ') : [value];
  return (
    <p className="g-q">
      {bits.map((b, i) => <Fragment key={i}>{b}{i < bits.length - 1 && <span className={`g-gap${state ? ` ${state}` : ''}`}>{parts[i] === undefined ? '\u00a0' : parts[i] === '–' ? 'nothing' : parts[i]}</span>}</Fragment>)}
    </p>
  );
}

/** what happened, why, and the way on */
export function Feedback({ ok, title, children, onNext, next = tr('Continue'), onRule }: { ok: boolean; title?: string; children?: ReactNode; onNext: () => void; next?: string; onRule?: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), 80); return () => clearTimeout(t); }, []);
  return (
    <div className={`g-feedback ${ok ? 'ok' : 'no'}`} role="status">
      <div className="g-feedback-in">
        <div className="g-feedback-t"><Icon name={ok ? 'check' : 'close'} />{title || (ok ? tr('Correct') : tr('Not quite'))}</div>
        <div className="g-feedback-b">{children}</div>
        <div className="row">
          {onRule && <button className="btn" onClick={onRule}><Icon name="book" />{' '}{tr('Rule')}</button>}
          <button ref={ref} className="btn dark grow" onClick={onNext}>{next} <Icon name="next" /></button>
        </div>
      </div>
    </div>
  );
}

/** three options, one tap. onPick fires once; the caller shows the feedback. */
export function ChoiceButtons({ c, picked, onPick, hide }: { c: Choice; picked: string | null; onPick: (o: string) => void; hide?: string[] }) {
  const os = useMemo(() => shuffle(c.o), [c]);
  return (
    <div className="g-opts">
      {os.map(o => (
        <button key={o} className={`g-opt${picked !== null ? (o === c.o[0] ? ' right' : o === picked ? ' wrong' : ' off') : ''}`} disabled={picked !== null || hide?.includes(o)} onClick={() => onPick(o)}>
          {hide?.includes(o) ? '\u00a0' : o === '–' ? 'nothing' : o}
        </button>
      ))}
    </div>
  );
}

const TASK: Record<Exercise['k'], string> = { c: tr('Choose the right words'), t: tr('Type the missing words'), f: tr('Tap the mistake'), o: tr('Build the sentence'), s: tr('Sort the cards') };

/** One exercise from question to feedback. Calls onDone when the learner moves on. */
export function ExerciseCard({ x, onDone, onRule, note }: { x: Exercise; onDone: (ok: boolean) => void; onRule: () => void; note?: string }) {
  const [res, setRes] = useState<{ ok: boolean; body: ReactNode } | null>(null);
  const done = (ok: boolean, body: ReactNode) => setRes({ ok, body });
  return (
    <div className="g-exercise">
      <div className="g-task"><span>{TASK[x.k]}</span>{note && <span className="pill">{note}</span>}</div>
      {x.k === 'c' && <ChooseEx x={x} done={done} />}
      {x.k === 't' && <TypeEx x={x} done={done} />}
      {x.k === 'f' && <FixEx x={x} done={done} />}
      {x.k === 'o' && <OrderEx x={x} done={done} />}
      {x.k === 's' && <SortEx x={x} done={done} />}
      {res && <Feedback ok={res.ok} onRule={res.ok ? undefined : onRule} onNext={() => onDone(res.ok)}>{res.body}</Feedback>}
    </div>
  );
}
type Done = (ok: boolean, body: ReactNode) => void;

function ChooseEx({ x, done }: { x: Extract<Exercise, { k: 'c' }>; done: Done }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <>
      <Gapped q={x.q} value={picked === null ? undefined : x.o[0]} state={picked === null ? undefined : 'ok'} />
      <ChoiceButtons c={x} picked={picked} onPick={o => { setPicked(o); done(o === x.o[0], <p>{x.w}</p>); }} />
    </>
  );
}

function TypeEx({ x, done }: { x: Extract<Exercise, { k: 't' }>; done: Done }) {
  const [v, setV] = useState('');
  const [ok, setOk] = useState<boolean | null>(null);
  const check = () => {
    if (!v.trim() || ok !== null) return;
    const r = isTyped(v, x.a); setOk(r);
    (document.activeElement as HTMLElement | null)?.blur();
    done(r, <><p className="g-answer">{fill(x.s ?? noHint(x.q), x.a[0])}</p>{!r && <p>{trx('You wrote: {0}', <s>{v.trim()}</s>)}</p>}{x.a.length > 1 && <p className="small">{trx('Also possible: {0}', x.a.slice(1, 3).join(' / '))}</p>}<p>{x.w}</p></>);
  };
  return (
    <form onSubmit={e => { e.preventDefault(); check(); }}>
      <Gapped q={x.q} value={ok === null ? undefined : x.a[0]} state={ok === null ? undefined : 'ok'} />
      {ok === null && <div className="g-type">
        <input className="input" value={v} onChange={e => setV(e.target.value)} placeholder={tr('Missing words')} aria-label={tr('Missing words')} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done" />
        <button className="btn dark" type="submit" disabled={!v.trim()}>{tr('Check')}</button>
      </div>}
    </form>
  );
}

function FixEx({ x, done }: { x: Extract<Exercise, { k: 'f' }>; done: Done }) {
  const s = x.a + x.b + x.z, from = x.a.length, to = from + x.b.length;
  const toks = useMemo(() => Array.from(s.matchAll(/\S+/g)).map(m => ({ t: m[0], bad: m.index! < to && m.index! + m[0].length > from })), [s, from, to]);
  const [hit, setHit] = useState<number | null>(null);
  return (
    <>
      <p className="g-q g-tap">
        {toks.map((t, i) => <Fragment key={i}><button disabled={hit !== null} className={hit === null ? '' : t.bad ? 'found' : i === hit ? 'miss' : ''} onClick={() => {
          setHit(i);
          done(t.bad, <><p className="g-answer">{tidy(x.a)}{/\s$/.test(x.a) ? ' ' : ''}<b>{x.c}</b>{x.z}</p>{!t.bad && <p>{trx('The mistake is {0}.', <s>{x.b}</s>)}</p>}<p>{x.w}</p></>);
        }}>{t.t}</button>{' '}</Fragment>)}
      </p>
      {hit === null && <p className="small muted center">{tr('One part of this sentence is wrong. Tap it.')}</p>}
    </>
  );
}

function OrderEx({ x, done }: { x: Extract<Exercise, { k: 'o' }>; done: Done }) {
  const words = useMemo(() => bare(x.a[0]).split(' '), [x]);
  const tiles = useMemo(() => { let t = shuffle(words.map((w, i) => ({ w, i }))); if (t.every((y, i) => y.i === i)) t = t.reverse(); return t; }, [words]);
  const [line, setLine] = useState<number[]>([]);
  const [ok, setOk] = useState<boolean | null>(null);
  const check = () => {
    const mine = line.map(i => words[i]).join(' ').toLowerCase();
    const r = x.a.some(a => bare(a).toLowerCase() === mine); setOk(r);
    done(r, <><p className="g-answer">{x.a[0]}</p><p>{x.w}</p></>);
  };
  return (
    <>
      <div className={`g-line${ok === null ? '' : ok ? ' ok' : ' no'}`} aria-label={tr('Your sentence')}>
        {line.map(i => <button key={i} className="g-tile" disabled={ok !== null} onClick={() => setLine(l => l.filter(k => k !== i))}>{words[i]}</button>)}
        {!line.length && <span className="muted small">{tr('Tap the words in the right order')}</span>}
      </div>
      {ok === null && <>
        <div className="g-tiles">
          {tiles.map(({ w, i }) => <button key={i} className="g-tile" disabled={line.includes(i)} onClick={() => setLine(l => [...l, i])}>{w}</button>)}
        </div>
        <button className="btn dark block" disabled={line.length !== words.length} onClick={check}>{tr('Check')}</button>
      </>}
    </>
  );
}

function SortEx({ x, done }: { x: Extract<Exercise, { k: 's' }>; done: Done }) {
  const cards = useMemo(() => shuffle(x.b.flatMap((b, bi) => b.i.map(t => ({ t, bi })))), [x]);
  const [n, setN] = useState(0);
  const [put, setPut] = useState<{ t: string; bi: number; ok: boolean }[]>([]);
  const cur = cards[n];
  const drop = (bi: number) => {
    const next = [...put, { t: cur.t, bi: cur.bi, ok: bi === cur.bi }];
    setPut(next); setN(n + 1);
    if (next.length === cards.length) {
      const bad = next.filter(p => !p.ok);
      done(bad.length <= 1, bad.length ? <><p>{trx('{0} of {1} in the right place. These went wrong:', cards.length - bad.length, cards.length)}</p>{bad.map(p => <p key={p.t}><b>{p.t}</b> → {x.b[p.bi].h}</p>)}</> : <p>{tr('Every card in the right place.')}</p>);
    }
  };
  const last = put[put.length - 1];
  return (
    <>
      <div className="g-sortcard-wrap">{cur ? <div key={n} className="g-sortcard">{cur.t}</div> : <div className="g-sortcard empty">{tr('All sorted')}</div>}</div>
      <p className="g-sortnote small" aria-live="polite">{last ? last.ok ? <span className="ok">{trx('Yes: {0}', last.t)}</span> : <span className="no">{last.t} → {x.b[last.bi].h}</span> : <span className="muted">{tr('Where does it belong?')}</span>}</p>
      <div className="g-baskets" style={{ gridTemplateColumns: `repeat(${x.b.length}, 1fr)` }}>
        {x.b.map((b, bi) => (
          <button key={bi} className="g-basket" disabled={!cur} onClick={() => drop(bi)}>
            <b>{b.h}</b>
            <span>{put.filter(p => p.bi === bi).map(p => p.t).join(', ') || '\u00a0'}</span>
          </button>
        ))}
      </div>
      <p className="small muted center">{trx('{0} of {1}', n, cards.length)}</p>
    </>
  );
}
