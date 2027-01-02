import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton } from '../../components/ui';
import { loadWordMap } from '../../data/load';
import type { Clip, Gloss, Story, Tok } from '../../data/types';
import { learnWord, touch, useStore } from '../../lib/store';
import { playRange, stop as stopAudio, usePlaying } from '../../lib/audio';
import { split } from '../../lib/vocab';
import { LANG, tr } from '../../i18n';

/** What a hard word of a text means: a small card right at the word. Russian: translation and example; English: simple explanation and example. */
export default function GlossCard({ story, tok, g, anchor, onClose, onMore }: { story: Story; tok: Tok; g: Gloss; anchor: HTMLElement; onClose: () => void; onMore: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; up: boolean; tip: number } | null>(null);
  const [map, setMap] = useState<Record<string, Clip> | null>(null);
  const ctx = usePlaying('gloss');
  const on = useStore(s => g.k in s.vset ? 'set' : s.vwait.includes(g.k) ? 'wait' : '');
  useEffect(() => { loadWordMap().then(setMap).catch(() => setMap({})); }, []);
  // under the word, or above it when the controls at the bottom of the screen would cover the card
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current, host = el?.offsetParent as HTMLElement | null; if (!el || !host) return;
      const h = host.getBoundingClientRect(), rs = anchor.getClientRects(), a = rs[0], z = rs[rs.length - 1]; if (!a) return;
      const dock = document.querySelector('.read-dock')?.getBoundingClientRect().top ?? innerHeight;
      const up = z.bottom + 8 + el.offsetHeight > Math.min(dock, innerHeight) && a.top - 8 - el.offsetHeight > 0;
      const mid = up ? a.left + a.width / 2 : z.left + z.width / 2;
      const left = Math.max(0, Math.min(mid - h.left - el.offsetWidth / 2, h.width - el.offsetWidth));
      setPos({ left, top: up ? a.top - h.top - el.offsetHeight - 8 : z.bottom - h.top + 8, up, tip: Math.max(16, Math.min(mid - h.left - left, el.offsetWidth - 16)) });
    };
    place(); addEventListener('resize', place); return () => removeEventListener('resize', place);
  }, [anchor, g, on]);
  useEffect(() => {
    const down = (e: Event) => { const t = e.target as HTMLElement; if (!box.current?.contains(t) && !t.closest('.tok.gl')) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { onClose(); anchor.focus(); } };
    document.addEventListener('click', down); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('click', down); document.removeEventListener('keydown', key); };
  }, [anchor, onClose]);

  const word = tok.d.replace(/^['’]|['’]$/g, '');
  const ipa = tok.n.map(n => (story.ipa[n] || '').replace(/^\/|\/$/g, '')).filter(Boolean).join(' ');
  const t0 = story.times[tok.i]?.[0], t1 = story.times[tok.i + tok.n.length - 1]?.[1];
  const clip = tok.n.length === 1 ? map?.[tok.n[0]] : undefined;
  const base = g.w.toLowerCase() !== word.toLowerCase().replace(/['’]s$/, '') ? g.w : '';
  const ex = split({ k: '', l: 'A1', ru: '', x: { w: g.w, p: g.p, i: '', d: g.d, e: g.e } });
  const inText = () => { if (ctx) stopAudio(); else playRange(story.audio, Math.max(0, t0 - .06), t1 + .1, { id: 'gloss' }).catch(() => {}); };
  return (
    <div ref={box} className={`gl-card${pos?.up ? ' up' : ''}`} role="dialog" aria-label={tr('Word: {0}', word)} style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden', left: 0, top: 0 }}>
      <i className="gl-tip" style={{ left: pos?.tip }} aria-hidden="true" />
      <div className="gl-top">
        <div><b lang="en">{word}</b> <span className="ipa">{ipa}</span></div>
        {clip || tok.n.length === 1 ? <PlayButton clip={clip || null} label={tr('Play the word')} />
          : <button className={`play${ctx ? ' playing' : ''}`} aria-label={tr('Play the word')} onClick={inText}><Icon name={ctx ? 'pause' : 'play'} /></button>}
      </div>
      <p className="gl-mean">{base && <span lang="en">{base}: </span>}{LANG !== 'en' && g.r ? g.r : g.d}</p>
      <p className="gl-ex" lang="en">{ex ? <>{ex[0]}<b>{ex[1]}</b>{ex[2]}</> : g.e}</p>
      <div className="gl-foot">
        <button className="gl-more" onClick={onMore}>{tr('Pronunciation')}<Icon name="next" size={14} /></button>
        {g.k && <button className={`gl-learn${on ? ' on' : ''}`} aria-pressed={!!on} onClick={() => { touch(); learnWord(g.k); }}>{on && <Icon name="check" size={14} />}{on === 'set' ? tr('Learning') : on ? tr('In the queue') : tr('Learn it')}</button>}
      </div>
    </div>
  );
}
