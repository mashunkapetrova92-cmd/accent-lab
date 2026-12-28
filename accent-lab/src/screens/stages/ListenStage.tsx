import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { PlayButton, ScoreRing } from '../../components/ui';
import { playClip } from '../../lib/audio';
import { getState, recordListen, soundProgress, touch, useStore } from '../../lib/store';
import { shuffle } from '../../lib/text';
import type { Clip, Drill, SoundNode, SoundsData } from '../../data/types';
import { tr, trx } from '../../i18n';

export interface Q { drill: Drill; clip: Clip; options: string[] }

export function makeQuestions(drills: Drill[], n: number): Q[] {
  if (!drills.length) return [];
  const hv = getState().settings.hvpt;
  const pool: Drill[] = [];
  while (pool.length < n) pool.push(...shuffle(drills));
  return pool.slice(0, n).map(d => ({ drill: d, clip: hv ? d.clips[Math.floor(Math.random() * d.clips.length)] : d.clips[0], options: d.options.length > 2 ? shuffle(d.options) : d.options }));
}

export function QuestionCard({ q, index, total, results, onAnswer, explain, autoPlay = true }: {
  q: Q; index: number; total: number; results: (boolean | null)[]; onAnswer: (ok: boolean) => void; explain: string; autoPlay?: boolean;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setPicked(null); if (autoPlay) playClip(q.clip, false, 'q').catch(() => {}); }, [q, autoPlay]);
  const ok = picked === q.drill.answer;
  return (
    <div className="card drill" data-answer={import.meta.env.DEV ? q.drill.answer : undefined}>
      <div className="progress-dots" aria-label={tr('Question {0} of {1}', index + 1, total)}>
        {Array.from({ length: total }, (_, i) => <i key={i} className={i === index ? 'cur' : results[i] === true ? 'ok' : results[i] === false ? 'no' : ''} />)}
      </div>
      <div className="small muted">{trx('Question {0} of {1}', index + 1, total)}</div>
      <button className="big-play" onClick={() => { touch(); playClip(q.clip, false, 'q').catch(() => {}); }} aria-label={tr('Play the recording again')}><Icon name="play" /></button>
      <div className="small muted">{tr('What did you hear?')}</div>
      <div className={`options${q.options.length === 1 ? ' one' : ''}`}>
        {q.options.map(o => (
          <button key={o} className={`opt${picked ? (o === q.drill.answer ? ' right' : o === picked ? ' wrong' : '') : ''}`} disabled={!!picked}
            onClick={() => { touch(); setPicked(o); onAnswer(o === q.drill.answer); }}>{o}</button>
        ))}
      </div>
      {picked && (
        <div className={`feedback ${ok ? 'ok' : 'no'}`} role="status">
          <b>{ok ? tr('Correct.') : tr('Not quite. You heard “{0}”, not “{1}”.', q.drill.answer, picked)}</b> {explain}
          {q.drill.optClips && (
            <div className="row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {q.options.map(o => q.drill.optClips![o] ? (
                <span key={o} className="row" style={{ gap: 6 }}>
                  <PlayButton clip={q.drill.optClips![o]} label={tr('Play {0}', o)} />
                  <span><b>{o}</b> <span className="ipa">{q.drill.optIpa?.[o]}</span></span>
                </span>) : null)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ListenStage({ node, onDone }: { node: SoundNode; data: SoundsData; onDone: (passed: boolean) => void }) {
  const N = 10;
  const [round, setRound] = useState(0);
  const qs = useMemo(() => makeQuestions(node.drills, N), [node, round]);
  const [i, setI] = useState(-1);
  const [res, setRes] = useState<(boolean | null)[]>([]);
  const [answered, setAnswered] = useState(false);
  const best = useStore(() => soundProgress(node.id).listenBest);

  if (i === -1) return (
    <div className="card stack">
      <h2 style={{ fontSize: 22 }}>{tr('Listening discrimination')}</h2>
      <p className="lead">{trx('You will hear {0} recordings. Choose the word or phrase you heard. Train your ear before your mouth: hearing the difference makes it much easier to produce.', N)}</p>
      {getState().settings.hvpt && <p className="small muted">{tr('Recordings use several American voices, including a real speaker where one is available. Hearing several voices helps you recognize the sound in real life.')}</p>}
      <p className="small muted"><b>{tr('Contrast:')}</b> {node.contrast}</p>
      {best !== undefined && <p className="small">{trx('Your best result: {0}', <b>{best}%</b>)}</p>}
      <button className="btn primary block stage-next" onClick={() => { touch(); setRes(Array(N).fill(null)); setI(0); setAnswered(false); }}>{tr('Start')}{' '}<Icon name="play" /></button>
    </div>
  );
  if (i >= N) {
    const score = Math.round(res.filter(Boolean).length / N * 100);
    const pass = score >= 80;
    return (
      <div className="card stack center">
        <div style={{ display: 'grid', placeItems: 'center' }}><ScoreRing value={score} label="%" /></div>
        <h2 style={{ fontSize: 22 }}>{pass ? tr('Your ear can hear the difference.') : tr('Keep training your ear.')}</h2>
        <p className="lead">{pass ? tr('You reached the 80% needed for this stage.') : tr('You need 80% to complete this stage. Replay the pairs you missed and try again.')}</p>
        <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => { setRound(r => r + 1); setRes(Array(N).fill(null)); setI(0); setAnswered(false); }}><Icon name="replay" />{' '}{tr('Try again')}</button>
          {pass && <button className="btn primary stage-next" onClick={() => onDone(true)}>{tr('Continue')}{' '}<Icon name="next" /></button>}
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      <QuestionCard q={qs[i]} index={i} total={N} results={res} explain={node.contrast}
        onAnswer={ok => { setRes(r => { const c = r.slice(); c[i] = ok; return c; }); setAnswered(true); }} />
      <button className="btn primary block stage-next" disabled={!answered} onClick={() => {
        if (i + 1 >= N) { const sc = Math.round([...res].filter(Boolean).length / N * 100); recordListen(node.id, sc); }
        setI(i + 1); setAnswered(false);
      }}>{i + 1 >= N ? tr('See result') : tr('Next')} <Icon name="next" /></button>
    </div>
  );
}
