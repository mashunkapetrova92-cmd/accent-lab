import { Fragment, useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import Icon from '../components/Icon';
import { ErrorBox, Loading, ScoreRing, Sheet } from '../components/ui';
import { RecordButton, useRecorder } from '../components/Recorder';
import { loadStory } from '../data/load';
import { F, type Story, type Tok } from '../data/types';
import { playRange, preload, pause as pauseAudio, stop as stopAudio, usePlayingAny } from '../lib/audio';
import { setSettings, touch, useAsync, useStore } from '../lib/store';
import { align, heardTokens } from '../lib/text';
import { back, go } from '../router';
import WordSheet from './reading/WordSheet';
import GlossCard from './reading/GlossCard';
import SentenceSheet from './reading/SentenceSheet';
import ReadingResults from './reading/ReadingResults';
import type { Assessment } from '../assess/types';
import { topicName, tr, trx } from '../i18n';

const FEATURES = [
  { k: 'stress', label: tr('Sentence stress'), c: '#14213D' }, { k: 'weak', label: tr('Weak forms'), c: '#8790A6' },
  { k: 'link', label: tr('Linking'), c: '#0E7C86' }, { k: 'flap', label: tr('Flap T'), c: '#5B5BD6' },
  { k: 'r', label: tr('American R'), c: '#D4952A' }, { k: 'tune', label: tr('Intonation'), c: '#5B5BD6' },
] as const;

export default function Reader({ id }: { id: string }) {
  const { data: story, error } = useAsync(() => loadStory(id), [id]);
  if (error) return <div className="screen"><ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!story) return <div className="screen"><Loading lines={5} /></div>;
  return <ReaderInner key={story.id} story={story} />;
}

type Res = { r: Assessment; scope: string; first: number; saved?: boolean };
const PI_KEY = (id: string) => 'accentlab.para.' + id;
const HINT = 'accentlab.glosshint';
const hinted = () => { try { return !!localStorage.getItem(HINT); } catch { return true; } };
const loadPi = (id: string, n: number) => { try { const v = Number(localStorage.getItem(PI_KEY(id))); return Number.isFinite(v) && v >= 0 && v <= n ? v : 0; } catch { return 0; } };

function ReaderInner({ story }: { story: Story }) {
  const slowPref = useStore(s => s.settings.slowReading);
  const reading = useStore(s => s.reading);
  const slow = slowPref && !!story.slowAudio && !!story.slowTimes;
  const playingId = usePlayingAny();
  const playing = playingId.startsWith('story:');
  const nP = story.paragraphs.length;
  // current paragraph; nP means the summary after the last one
  const [pi, setPiRaw] = useState(() => loadPi(story.id, nP));
  const setPi = (v: number) => { setPiRaw(v); try { localStorage.setItem(PI_KEY(story.id), String(v)); } catch { /* ignore */ } window.scrollTo({ top: 0 }); };
  const [cur, setCur] = useState(-1);
  const [pos, setPos] = useState(0);
  const [study, setStudy] = useState(false);
  const [wordSheet, setWordSheet] = useState<number | null>(null);
  const [card, setCard] = useState<{ i: number; el: HTMLElement } | null>(null);
  const mine = useStore(s => Object.keys(s.vset).length);
  const [hint, setHint] = useState(() => !hinted());
  const [sentSheet, setSentSheet] = useState<number | null>(null);
  const [feat, setFeat] = useState<Record<string, boolean>>({ stress: true, weak: true, link: true, flap: true, r: false, tune: true });
  const [results, setResults] = useState<Record<number, Res>>({});
  const rec = useRecorder();
  const [live, setLive] = useState<Set<number>>(new Set());

  const sents = useMemo(() => story.paragraphs.flatMap(p => p.sents), [story]);
  const toks = useMemo(() => story.paragraphs.flatMap(p => p.sents.flatMap(s => s.toks)), [story]);
  const gloss = useMemo(() => new Map((story.gloss || []).flatMap(g => g.i.map(i => [i, g] as const))), [story]);
  const T = slow ? story.slowTimes! : story.times;
  const file = slow ? story.slowAudio! : story.audio;
  useEffect(() => { preload([file]); }, [file]);

  // best saved score of every paragraph (from attempt history), for the dots and the summary
  const best = useMemo(() => {
    const m: Record<number, number> = {};
    for (const a of reading) if (a.story === story.id && a.scope.startsWith('p')) { const k = Number(a.scope.slice(1)); m[k] = Math.max(m[k] ?? 0, a.overall); }
    return m;
  }, [reading, story.id]);

  const para = pi < nP ? story.paragraphs[pi] : null;
  const range = useMemo(() => {
    if (!para) return [0, 0] as const;
    return [para.sents[0].a, para.sents[para.sents.length - 1].b] as const;
  }, [para]);
  const pStart = para ? T[range[0]][0] : 0;
  const pEnd = para ? T[range[1] - 1][1] + 0.2 : 0;
  const result = results[pi] || null;

  const tokAt = useCallback((t: number, TT = T) => {
    let lo = 0, hi = TT.length - 1, b = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (TT[m][0] <= t + 0.05) { b = m; lo = m + 1; } else hi = m - 1; }
    return b;
  }, [T]);
  const sentOf = useCallback((i: number) => sents.findIndex(s => i >= s.a && i < s.b), [sents]);
  const paraSents = useMemo(() => para ? para.sents.map(s => sents.indexOf(s)) : [], [para, sents]);

  const playIn = useCallback((f: string, TT: [number, number][], from: number, to: number) => {
    touch();
    playRange(f, Math.max(0, from - 0.05), to, {
      id: 'story:' + story.id,
      onTime: t => { setPos(t); setCur(tokAt(t, TT)); },
      onEnd: () => { setCur(-1); setPos(TT[range[0]] ? TT[range[0]][0] : 0); },
    }).catch(() => {});
  }, [story.id, tokAt, range]);
  const play = (from: number, to: number) => playIn(file, T, from, to);
  const curSi = () => { const si = cur >= 0 ? sentOf(cur) : sentOf(Math.max(range[0], tokAt(pos))); return paraSents.includes(si) ? si : paraSents[0]; };
  const toggle = () => {
    if (playing) { pauseAudio(); return; }
    play(pos >= pStart && pos < pEnd - 0.3 ? pos : pStart, pEnd);
  };
  const switchSpeed = () => {
    if (!story.slowAudio) return;
    const was = playing;
    const si = curSi();
    stopAudio();
    setSettings({ slowReading: !slowPref });
    const NT = !slowPref ? story.slowTimes! : story.times;
    const NF = !slowPref ? story.slowAudio! : story.audio;
    const p = NT[sents[si].a][0];
    setPos(p);
    if (was) setTimeout(() => playIn(NF, NT, p, NT[range[1] - 1][1] + 0.2), 30);
  };
  useEffect(() => () => stopAudio(), []);
  useEffect(() => { stopAudio(); setCard(null); setCur(-1); setPos(pStart); setLive(new Set()); rec.reset(); }, [pi]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!playing && cur < 0) setPos(pStart); }, [slow]); // eslint-disable-line react-hooks/exhaustive-deps

  const keys = useMemo(() => story.keys.slice(range[0], range[1]), [story, range]);
  const text = useMemo(() => toks.slice(range[0], range[1]).map(t => (t.pre || '') + t.d + (t.post || '')).join(' '), [toks, range]);
  useEffect(() => {
    if (rec.state !== 'listening' || !rec.partial) return;
    const H = heardTokens(rec.partial, keys);
    const a = align(keys.slice(0, Math.min(keys.length, H.length + 8)), H.map(h => h.k));
    setLive(new Set(a.map((x, i) => x.st === 'ok' ? i + range[0] : -1).filter(i => i >= 0)));
  }, [rec.partial, rec.state, keys, range]);
  useEffect(() => {
    if (rec.state === 'done' && rec.result) { const r = rec.result; setResults(o => ({ ...o, [pi]: { r, scope: 'p' + pi, first: range[0] } })); setLive(new Set()); }
    if (rec.state === 'error') setLive(new Set());
  }, [rec.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const curSent = cur >= 0 ? sentOf(cur) : -1;
  const resultFor = (i: number) => {
    if (!result || study) return null;
    const k = i - result.first;
    return k >= 0 && k < result.r.words.length ? result.r.words[k] : null;
  };

  const closeCard = useCallback(() => setCard(null), []);
  const openWord = (t: Tok, el: HTMLElement) => {
    touch();
    if (study || !gloss.has(t.i)) { setCard(null); setWordSheet(t.i); return; }
    setCard(c => c?.i === t.i ? null : { i: t.i, el });
    if (hint) { setHint(false); try { localStorage.setItem(HINT, '1'); } catch { /* ignore */ } }
  };
  const renderTok = (t: Tok, s: { a: number; b: number; tune: string }, last: boolean) => {
    const f = t.f || 0;
    const cls = ['tok'], gl = !study && gloss.has(t.i);
    if (gl) cls.push('gl'); if (card?.i === t.i) cls.push('open');
    if (t.i === cur) cls.push('now'); else if (curSent >= 0 && t.i >= sents[curSent].a && t.i < sents[curSent].b) cls.push('sent');
    if (study) {
      if (feat.stress && f & F.CONTENT) cls.push('content');
      if (feat.weak && f & F.WEAK) cls.push('weak');
      if (feat.flap && f & F.FLAP) cls.push('f-flap');
      if (feat.r && f & F.RHOTIC) cls.push('f-r');
    } else if (cur < 0) {
      const w = resultFor(t.i);
      if (w) cls.push(w.status === 'good' ? 'g' : w.status === 'fair' ? 'y' : 'r');
      else if (live.has(t.i)) cls.push('heard');
    }
    return (
      <Fragment key={t.i}>
        {t.pre}<span className={cls.join(' ')} onClick={e => openWord(t, e.currentTarget)}
          {...(gl ? { role: 'button', tabIndex: 0, 'aria-expanded': card?.i === t.i, onKeyDown: (e: KeyboardEvent<HTMLElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openWord(t, e.currentTarget); } } } : {})}>{t.d}</span>{t.post}
        {study && feat.tune && last && s.tune !== 'none' && <span className="into" aria-label={s.tune === 'rise' ? tr('rising intonation') : tr('falling intonation')}>{s.tune === 'rise' ? '↗' : '↘'}</span>}
        {study && feat.link && f & F.LINK ? <span className="lk" aria-hidden="true">‿</span> : ' '}
      </Fragment>
    );
  };

  const done = Object.keys(best).length;
  const textScore = done === nP ? Math.round(story.paragraphs.reduce((a, p, k) => a + best[k] * p.sents.reduce((n, x) => n + x.toks.length, 0), 0) / toks.length) : null;
  const recorded = !!result, checking = rec.state === 'analyzing'; // leaving now would lose the recording
  const startRec = () => { stopAudio(); setCur(-1); if (result) setResults(o => { const n = { ...o }; delete n[pi]; return n; }); rec.start(text, keys, 'passage'); };
  const last = pi === nP - 1;

  return (
    <div className="screen reader">
      <div className="topbar">
        <button className="icon-btn" onClick={() => back('/reading')} aria-label={tr('Back to the library')}><Icon name="back" /></button>
        <div className="title-sm">{story.title}</div>
      </div>
      <div className="eyebrow" style={{ marginBottom: 8 }}>{trx('{0} · {1} · {2} min · {3} words', story.level || 'C1', topicName(story.topic), story.minutes, story.words)}</div>

      <div className="para-dots" role="group" aria-label={tr('Paragraphs')}>
        {story.paragraphs.map((_, k) => (
          <button key={k} disabled={checking} aria-current={k === pi ? 'step' : undefined} aria-label={tr('Paragraph {0}{1}', k + 1, best[k] !== undefined ? tr(', best score {0}', best[k]) : '')} onClick={() => setPi(k)}
            className={best[k] === undefined ? '' : best[k] >= 90 ? 'good' : best[k] >= 70 ? 'warn' : 'bad'}>{k + 1}</button>
        ))}
        <button disabled={checking} aria-current={pi === nP ? 'step' : undefined} aria-label={tr('Summary')} onClick={() => setPi(nP)} className="sum"><Icon name="check" /></button>
      </div>

      {para ? (<>
        <div className="row para-head">
          <div className="grow"><b>{trx('Paragraph {0}', pi + 1)}</b> <span className="muted">{trx('of {0}', nP)}</span></div>
          <button className="chip" aria-pressed={study} onClick={() => { setCard(null); setStudy(v => !v); }}>{tr('Study marks')}</button>
        </div>
        {study && (
          <div className="feature-toggles">
            {FEATURES.map(x => <button key={x.k} className="ft" aria-pressed={!!feat[x.k]} onClick={() => setFeat(o => ({ ...o, [x.k]: !o[x.k] }))}><i style={{ background: x.c }} />{x.label}</button>)}
          </div>
        )}

        {hint && !study && para.sents.some(s => s.toks.some(t => gloss.has(t.i))) && <p className="gl-hint">{tr('Tap an underlined word to see what it means.')}</p>}
        <article className={`passage${study ? ' study' : ''}`} lang="en-US">
          <p>
            {para.sents.map(s => {
              const si = sents.indexOf(s);
              return (
                <Fragment key={si}>
                  {study && <button className="pill accent" style={{ marginRight: 4, verticalAlign: 2 }} onClick={() => setSentSheet(si)} aria-label={tr('Notes for sentence {0}', si + 1)}>¶</button>}
                  {s.toks.map((t, k) => renderTok(t, s, k === s.toks.length - 1))}
                </Fragment>
              );
            })}
          </p>
          {card && toks.some(t => t.i === card.i) && <GlossCard key={card.i} story={story} tok={toks.find(t => t.i === card.i)!} g={gloss.get(card.i)!} anchor={card.el} onClose={closeCard} onMore={() => { setWordSheet(card.i); setCard(null); }} />}
        </article>

        {result && (
          <div className="card stack" style={{ marginBottom: 10 }}>
            <ReadingResults key={pi} story={story} toks={toks} result={result} onWord={i => setWordSheet(i)} onSentence={si => setSentSheet(si)} onAgain={() => { setResults(o => { const n = { ...o }; delete n[pi]; return n; }); rec.reset(); }} />
          </div>
        )}

        <div className="read-dock" role="group" aria-label={tr('Listen and record')}>
          <RecordButton part="status" mode="passage" rec={rec} onStart={startRec}
            labelIdle={result ? tr('Saved · score {0}. Details below the text', result.r.overall) : playing ? tr('Listening to the model…') : tr('Listen first, then tap the mic and read')} />
          <div className="row dock-row">
            <button className="icon-btn" disabled={pi === 0 || checking} onClick={() => setPi(pi - 1)} aria-label={tr('Previous paragraph')}><Icon name="back" /></button>
            <button className="dock-play" onClick={toggle} aria-label={playing ? tr('Pause') : tr('Play the model')}><Icon name={playing ? 'pause' : 'play'} /></button>
            <button className="dock-spd" disabled={!story.slowAudio} onClick={switchSpeed} aria-label={slow ? tr('Switch to natural speed') : tr('Switch to the slow recording')}>{slow ? tr('Slow') : '1×'}</button>
            <RecordButton part="button" mode="passage" rec={rec} onStart={startRec} />
            <button className={`btn grow dock-next${recorded ? ' primary' : ''}`} disabled={checking} onClick={() => setPi(pi + 1)} aria-label={last ? tr('Finish the text') : tr('Next paragraph')}>{last ? tr('Finish') : tr('Next')} <Icon name="next" /></button>
          </div>
        </div>
      </>) : (
        <div className="card stack">
          <div className="row">
            <ScoreRing value={textScore} label={tr('text')} />
            <div className="grow">
              <div style={{ fontWeight: 800, fontSize: 19 }}>{textScore === null ? tr('{0} of {1} paragraphs read', done, nP) : tr('Whole text read.')}</div>
              <div className="small muted">{textScore === null ? tr('Read every paragraph to get a score for the whole text.') : tr('Your best score of each paragraph, weighted by length.')}</div>
            </div>
          </div>
          {story.paragraphs.map((_, k) => (
            <button key={k} className="list-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setPi(k)}>
              <span className={`pill ${best[k] === undefined ? '' : best[k] >= 90 ? 'good' : best[k] >= 70 ? 'warn' : 'bad'}`}>{best[k] ?? '–'}</span>
              <span className="grow">{trx('Paragraph {0}{1}{2}', k + 1, <br />, <span className="small muted">{story.paragraphs[k].sents[0].toks.slice(0, 7).map(t => (t.pre || '') + t.d + (t.post || '')).join(' ').replace(/[,;:]$/, '')}…</span>)}</span>
              <Icon name="next" size={18} />
            </button>
          ))}
          {mine > 0 && <button className="btn dark block" onClick={() => go('/words')}>{tr('Train my words: {0}', mine)}</button>}
          <div className="row">
            <button className="btn grow" onClick={() => setPi(0)}>{tr('Start again')}</button>
            <button className="btn primary grow" onClick={() => back('/reading')}>{tr('Library')}</button>
          </div>
        </div>
      )}

      <WordSheet story={story} tokIndex={wordSheet} onClose={() => setWordSheet(null)} result={result ? { r: result.r, first: result.first } : null}
        onSentence={i => { setWordSheet(null); setSentSheet(sentOf(i)); }} />
      <Sheet open={sentSheet !== null} onClose={() => setSentSheet(null)} label={tr('Sentence practice')}>
        {sentSheet !== null && <SentenceSheet story={story} si={sentSheet} sent={sents[sentSheet]} toks={toks} />}
      </Sheet>
    </div>
  );
}
