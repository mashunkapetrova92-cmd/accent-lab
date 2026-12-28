import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import { ScoreRing } from '../../components/ui';
import type { Topic } from '../../lib/grammar';
import { setGrammar, touch } from '../../lib/store';
import { shuffle } from '../../lib/text';
import { tr, trx } from '../../i18n';

/** A conversation: pick the reply that is good English. A wrong reply gets a hint and another try. */
export default function Scene({ topic, onExit }: { topic: Topic; onExit: () => void }) {
  const lines = topic.d.l;
  const [i, setI] = useState(0);
  const [tried, setTried] = useState<string[]>([]);
  const [first, setFirst] = useState(0);
  const [typing, setTyping] = useState(true);
  const opts = useMemo(() => lines.map(l => shuffle(l.o)), [lines]);
  const end = useRef<HTMLDivElement>(null);
  const over = i >= lines.length;
  useEffect(() => { if (over) return; setTyping(true); const t = setTimeout(() => setTyping(false), 700); return () => clearTimeout(t); }, [i, over]);
  useEffect(() => { if (i || tried.length) end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [i, typing, tried.length]);
  const pick = (o: string) => {
    touch();
    if (o !== lines[i].o[0]) { setTried(t => [...t, o]); return; }
    const f = first + (tried.length ? 0 : 1); setFirst(f);
    if (i + 1 >= lines.length) setGrammar(topic.id, { scene: Math.round(f / lines.length * 100) });
    setTried([]); setI(i + 1);
  };
  const again = () => { setI(0); setTried([]); setFirst(0); window.scrollTo(0, 0); };
  return (
    <div className="g-scene">
      <div className="g-scene-set"><b>{topic.d.t}</b><p>{topic.d.s}</p></div>
      {lines.slice(0, over ? undefined : i + 1).map((l, k) => (
        <div key={k} className="g-turn">
          {k === i && typing ? <div className="bub them dots" aria-label={tr('typing')}><i /><i /><i /></div> : <div className="bub them">{l.a}</div>}
          {k < i && <><div className="bub me">{l.o[0]}</div><p className="g-why">{l.w}</p></>}
        </div>
      ))}
      {!over && !typing && (
        <div className="g-replies" role="group" aria-label={tr('Your reply')}>
          {opts[i].map(o => <button key={o} disabled={tried.includes(o)} className={tried.includes(o) ? 'no' : ''} onClick={() => pick(o)}>{o}</button>)}
          {tried.length > 0 && <p className="g-hint" role="status"><Icon name="info" />{trx('{0} Try another reply.', lines[i].w)}</p>}
        </div>
      )}
      {over && (
        <div className="card stack center">
          <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={Math.round(first / lines.length * 100)} label="%" /></div>
          <h2 style={{ fontSize: 22 }}>{first === lines.length ? tr('Smooth talker.') : first >= lines.length / 2 ? tr('You got your message across.') : tr('Awkward, but you survived.')}</h2>
          <p className="muted">{trx('{0} of {1} replies right on the first try.', first, lines.length)}</p>
          <div className="row"><button className="btn grow" onClick={again}><Icon name="replay" />{' '}{tr('Again')}</button><button className="btn primary grow" onClick={onExit}>{tr('More games')}</button></div>
        </div>
      )}
      <div ref={end} className="g-end" />
    </div>
  );
}
