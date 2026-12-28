import { useEffect, useMemo, useState } from 'react';
import StepBar from '../../components/StepBar';
import { HlWord, IpaMark, PlayButton } from '../../components/ui';
import { RecordButton, useRecorder } from '../../components/Recorder';
import { WordResultView } from '../../components/Results';
import { normTokens, key } from '../../lib/text';
import { recordWordScore, soundProgress, useStore } from '../../lib/store';
import type { SoundNode } from '../../data/types';
import { tr, trx } from '../../i18n';

export function knownIpaOf(node: SoundNode) {
  const m: Record<string, string> = {};
  for (const d of node.drills) Object.assign(m, d.optIpa || {});
  for (const w of node.words) m[w.text.toLowerCase()] = w.ipa;
  return m;
}

export default function SayStage({ node, onDone }: { node: SoundNode; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [tried, setTried] = useState<Set<number>>(new Set());
  const rec = useRecorder();
  const scores = useStore(() => soundProgress(node.id).words);
  const w = node.words[i];
  const known = useMemo(() => knownIpaOf(node), [node]);
  const need = Math.min(6, node.words.length);

  useEffect(() => { rec.reset(); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (rec.state === 'done' && rec.result) {
      if (rec.result.checked !== false) recordWordScore(node.id, w.text, rec.result.overall, rec.result.engine);
      setTried(t => new Set(t).add(i));
    }
  }, [rec.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const refKeys = normTokens(w.text).map(key);
  return (
    <div className="stack">
      <p className="lead">{trx('Listen to the model, then record yourself. Try at least {0} words to complete this stage.', need)}</p>
      <div className="chips" role="tablist" aria-label={tr('Words')}>
        {node.words.map((x, k) => {
          const s = scores[x.text];
          return <button key={x.text} className="chip" aria-pressed={k === i} onClick={() => setI(k)}>
            {x.text}{s !== undefined && <span className={`pill ${s >= 90 ? 'good' : s >= 70 ? 'warn' : 'bad'}`} style={{ marginLeft: 2 }}>{s}</span>}
          </button>;
        })}
      </div>
      <div className="card stack">
        <div className="row">
          <div className="grow">
            <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1 }}><HlWord w={w} /></div>
            <div style={{ fontSize: 19 }}><IpaMark ipa={w.ipa} marks={node.marks} /></div>
          </div>
          <PlayButton clip={w.clip} label={tr('Play {0}', w.text)} />
          <PlayButton clip={w.clip} slow label={tr('Play {0} slowly', w.text)} />
          {w.real && <PlayButton clip={w.real} real label={tr('Play {0} by a real speaker', w.text)} />}
        </div>
        <RecordButton mode={w.text.includes(' ') ? 'sentence' : 'word'} rec={rec} onStart={() => rec.start(w.text, refKeys, w.text.includes(' ') ? 'sentence' : 'word', w)} labelIdle={tr('Tap and say “{0}”', w.text)} />
        {rec.state === 'done' && rec.result && <WordResultView r={rec.result} refIpa={w.ipa} marks={node.marks} model={w.clip} knownIpa={known} word={w.text} />}
      </div>
      <StepBar
        prev={i > 0 ? () => setI(i - 1) : undefined}
        next={i < node.words.length - 1 ? () => setI(i + 1) : undefined} nextLabel={tr('Next word')}
        left={Math.max(0, need - Math.max(tried.size, Object.keys(scores).length))} unit="word"
        onDone={onDone} doneLabel={tr('Continue')} />
    </div>
  );
}
