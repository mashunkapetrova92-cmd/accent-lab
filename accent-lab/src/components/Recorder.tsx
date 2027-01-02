import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Level } from './ui';
import { canRecord, engineLabel, markNativeBroken, pickEngine, type Assessment, type Session, type StartOptions } from '../assess';
import { BROKEN_CODES } from '../assess/browser';
import { MODEL_MB, useModel } from '../assess/asr';
import { PHON_MB, usePhonModel } from '../assess/phon';
import { stop as stopAudio } from '../lib/audio';
import { learnFrom, touch } from '../lib/store';
import { tr, trx } from '../i18n';

export type RecState = 'idle' | 'starting' | 'listening' | 'analyzing' | 'done' | 'error';
type Mode = StartOptions['mode'];

export function useRecorder() {
  const [state, setState] = useState<RecState>('idle');
  const [level, setLevel] = useState(0);
  const [partial, setPartial] = useState('');
  const [result, setResult] = useState<Assessment | null>(null);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [engineId, setEngineId] = useState('');
  const session = useRef<Session | null>(null);
  const stopping = useRef(false);
  const stopAsked = useRef(false);
  const alive = useRef(true);
  const turn = useRef(0); // grows with every new or dropped recording: a late answer to an old one is thrown away

  const fail = (e: unknown) => {
    const code = (e as { code?: string }).code || '';
    if (BROKEN_CODES.has(code)) markNativeBroken();
    setError((e as Error).message || String(e)); setErrorCode(code); setState('error');
  };

  const stop = useCallback(async () => {
    if (!session.current) { stopAsked.current = true; return; }
    if (stopping.current) return;
    stopping.current = true;
    const my = turn.current;
    setState('analyzing'); setLevel(0);
    try {
      const r = await session.current.stop();
      if (!alive.current || my !== turn.current) return;
      if (r.checked !== false) learnFrom(r);
      (window as unknown as { __lastResult?: Assessment }).__lastResult = r; // read by the automated tests
      setResult(r); setState('done');
    } catch (e) {
      if (alive.current && my === turn.current) fail(e);
    } finally { if (my === turn.current) { session.current = null; stopping.current = false; } }
  }, []);

  const start = useCallback(async (reference: string, refKeys: string[], mode: Mode, word?: { alt?: string[]; check?: 'p' | 'o' | 'n'; ref?: number; phones?: string[] }) => {
    touch(); stopAudio();
    const can = canRecord(mode);
    if (!can.ok) { setError(can.reason!); setErrorCode('unsupported'); setState('error'); return; }
    setResult(null); setError(''); setErrorCode(''); setPartial(''); setState('starting');
    stopAsked.current = false;
    const my = ++turn.current; stopping.current = false;
    const engine = pickEngine(mode);
    setEngineId(engine.id);
    try {
      const s = await engine.start({
        reference, refKeys, mode, alternatives: word?.alt, check: mode === 'word' ? word?.check : undefined, ref: word?.ref, phones: word?.phones,
        onPartial: t => setPartial(t),
        onLevel: v => setLevel(v),
        onEnded: () => { if (my === turn.current) stop(); },
      });
      if (!alive.current || my !== turn.current) { s.cancel(); return; }
      session.current = s;
      setState('listening');
      if (stopAsked.current) stop();
    } catch (e) {
      if (my !== turn.current) return;
      session.current = null;
      if (alive.current) fail(e);
    }
  }, [stop]);

  const reset = useCallback(() => { turn.current++; stopping.current = false; session.current?.cancel(); session.current = null; setState('idle'); setResult(null); setError(''); setPartial(''); }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; session.current?.cancel(); }; }, []);
  return { state, level, partial, result, error, errorCode, engineId, start, stop, reset };
}

export function RecordButton({ rec, onStart, big, labelIdle = tr('Tap to record'), mode = 'sentence', part }: { rec: ReturnType<typeof useRecorder>; onStart: () => void; big?: boolean; labelIdle?: string; mode?: Mode; part?: 'button' | 'status' }) {
  const on = rec.state === 'listening' || rec.state === 'starting';
  const busy = rec.state === 'analyzing';
  const model = useModel();
  const usesModel = rec.engineId === 'local' || (rec.state === 'idle' && pickEngine(mode).id === 'local');
  const ph = usePhonModel();
  const phDl = mode === 'sentence' && ph.status === 'loading' && busy && !(usesModel && model.status === 'loading');
  const downloading = (usesModel && model.status === 'loading' && (on || busy)) || phDl;
  const btn = (
      <button className={`rec${on ? ' on' : ''}${big ? ' big' : ''}${part ? ' small' : ''}`} disabled={busy} aria-label={on ? tr('Stop recording') : tr('Start recording')}
        onClick={() => (on ? rec.stop() : onStart())}>
        {busy ? <svg className="spin" viewBox="0 0 24 24" width="34" height="34"><circle cx="12" cy="12" r="9" fill="none" stroke="#fff" strokeWidth="2.5" strokeDasharray="40 20" /></svg> : <Icon name={on ? 'stop' : 'mic'} />}
      </button>);
  if (part === 'button') return btn;
  const label = <div className="rec-label">{busy ? (downloading ? tr('Preparing the speech checker…') : tr('Checking…')) : rec.state === 'starting' ? tr('Starting the microphone…') : on ? (mode === 'word' ? tr('Listening — say the word') : tr('Listening — tap to finish')) : labelIdle}</div>;
  if (part === 'status') return (
    <div className="rec-status">
      <div className="row" style={{ gap: 8, justifyContent: 'center' }}>{on ? <Level v={rec.level} /> : null}{label}</div>
      {downloading && (
        <div className="model-dl" role="status">
          <div className="bar"><i style={{ width: `${Math.round((phDl ? ph.progress : model.progress) * 100)}%` }} /></div>
          <span className="small muted">{trx('One-time download of the speech checker (about {0} MB): {1}%', phDl ? PHON_MB : MODEL_MB, Math.round((phDl ? ph.progress : model.progress) * 100))}</span>
        </div>
      )}
      {rec.state === 'error' && <div className="notice bad small" role="alert">{rec.error}</div>}
    </div>);
  return (
    <div className="rec-wrap">
      {btn}
      {on ? <Level v={rec.level} /> : null}
      {label}
      {on && rec.engineId === 'browser' && <div className="live-text">{rec.partial ? `“${rec.partial.split(' ').slice(-10).join(' ')}”` : tr('Start speaking')}</div>}
      {on && rec.engineId !== 'browser' && mode === 'passage' && rec.partial && <div className="live-text">“{rec.partial.split(' ').slice(-10).join(' ')}”</div>}
      {downloading && (
        <div className="model-dl" role="status">
          <div className="bar"><i style={{ width: `${Math.round((phDl ? ph.progress : model.progress) * 100)}%` }} /></div>
          <span className="small muted">{phDl ? tr('One-time download of the sound checker (about {0} MB)', PHON_MB) : tr('One-time download of the speech checker (about {0} MB)', MODEL_MB)}: {Math.round((phDl ? ph.progress : model.progress) * 100)}%</span>
        </div>
      )}
      {rec.state === 'error' && <div className="notice bad" role="alert" style={{ maxWidth: 440 }}>{rec.error}</div>}
      {(rec.state === 'idle' || rec.state === 'done') && <div className="small muted">{trx('Checked by {0}', engineLabel(mode))}</div>}
    </div>
  );
}
