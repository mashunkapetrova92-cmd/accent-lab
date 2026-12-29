import { useState } from 'react';
import Icon from '../components/Icon';
import { ErrorBox, HlWord, IpaMark, Loading, PlayButton } from '../components/ui';
import MouthDiagram, { VowelChart } from '../components/MouthDiagram';
import { loadSounds } from '../data/load';
import { STAGES, completeStage, useAsync, useStore, type StageId } from '../lib/store';
import { back, go } from '../router';
import ListenStage from './stages/ListenStage';
import SayStage from './stages/SayStage';
import SentenceStage from './stages/SentenceStage';
import TestStage from './stages/TestStage';
import type { SoundNode, SoundsData } from '../data/types';
import { tr, trx } from '../i18n';

export default function SoundPage({ id }: { id: string }) {
  const { data, error } = useAsync(loadSounds, []);
  const sounds = useStore(s => s.sounds);
  const p = sounds[id];
  const [stage, setStage] = useState<StageId>(() => {
    const first = STAGES.find(s => !p?.stages[s.id]);
    return first ? first.id : 'learn';
  });
  if (error) return <div className="screen"><ErrorBox text={error} /></div>;
  if (!data) return <div className="screen"><Loading /></div>;
  const idx = data.nodes.findIndex(n => n.id === id);
  const node = data.nodes[idx];
  if (!node) return <div className="screen"><ErrorBox text={tr('This sound was not found.')} /></div>;
  const next = (s: StageId) => { const i = STAGES.findIndex(x => x.id === s); setStage(STAGES[Math.min(i + 1, STAGES.length - 1)].id); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const done = (s: StageId) => completeStage(node.id, s);
  const at = STAGES.findIndex(x => x.id === stage);

  return (
    <div className="screen" style={{ ['--hl' as string]: node.color }}>
      <div className="lesson-head">
        <button className="icon-btn" onClick={() => back('/sounds')} aria-label={tr('Back to the sound map')}><Icon name="back" /></button>
        <div className="sound-sym ipa" style={{ background: node.color }}>{node.symbol}</div>
        <div className="grow" style={{ minWidth: 0 }}>
          <h1>{tr('Sound /{0}/', node.symbol)}{p?.mastered && <span className="mastered" aria-label={tr('Mastered')}><Icon name="check" size={14} /></span>}</h1>
          <div className="muted small">{trx('as in {0} {1}', <b style={{ color: 'var(--ink)' }}>{node.key}</b>, <span className="ipa">{node.keyIpa}</span>)}</div>
        </div>
      </div>
      <nav className="steps6" aria-label={tr('Lesson stages')}>
        <div>{STAGES.map((s, i) => <button key={s.id} className={p?.stages[s.id] ? 'done' : ''} aria-current={stage === s.id ? 'step' : undefined} aria-label={tr('Step {0}: {1}', i + 1, s.label)} onClick={() => { setStage(s.id); window.scrollTo(0, 0); }}><i /></button>)}</div>
        <p>{trx('Step {0} of {1}: {2}', at + 1, STAGES.length, <b>{STAGES[at].label}</b>)}</p>
      </nav>
      {stage === 'learn' && <LearnStage node={node} onDone={() => { done('learn'); next('learn'); }} />}
      {stage === 'words' && <WordsStage node={node} onDone={() => { done('words'); next('words'); }} />}
      {stage === 'listen' && <ListenStage node={node} data={data} onDone={pass => { if (pass) done('listen'); next('listen'); }} />}
      {stage === 'say' && <SayStage node={node} onDone={() => { done('say'); next('say'); }} />}
      {stage === 'sentences' && <SentenceStage node={node} onDone={() => { done('sentences'); next('sentences'); }} />}
      {stage === 'test' && <TestStage node={node} data={data} onNext={() => {
        const n = data.nodes[idx + 1];
        if (n) go(`/sounds/${n.id}`); else go('/sounds');
      }} />}
    </div>
  );
}

const MAIN: [keyof SoundNode, string, string][] = [['tongue', tr('Tongue'), 'tongue'], ['lips', tr('Lips'), 'lips'], ['jaw', tr('Jaw'), 'jaw'], ['feel', tr('What you should feel'), 'hand']];
const MORE: [keyof SoundNode, string, string][] = [['voicing', tr('Voicing'), 'wave'], ['airflow', tr('Airflow'), 'air']];
const Rows = ({ node, rows }: { node: SoundNode; rows: typeof MAIN }) => <div className="artic">{rows.map(([k, label, icon]) => <div className="artic-row" key={k}><span className="ic"><Icon name={icon} /></span><div><b>{label}</b>{node[k] as string}</div></div>)}</div>;

/** listen, look at the mouth, copy it; the theory is folded */
function LearnStage({ node, onDone }: { node: SoundNode; onDone: () => void }) {
  const isVowel = ['vowel', 'diphthong', 'rhotic'].includes(node.diagram.kind);
  return (
    <div className="stack">
      <div className="card sd-listen">
        <p>{tr('Listen to the word a few times')}</p>
        <div className="row">
          <div className="grow"><b lang="en">{node.key}</b><div className="ipa muted"><IpaMark ipa={node.keyIpa} marks={node.marks} /></div></div>
          <PlayButton clip={node.keyClip} label={tr('Play {0}', node.key)} />
          <PlayButton clip={node.keyClip} slow label={tr('Play {0} slowly', node.key)} />
        </div>
      </div>
      <h2 className="section-title" style={{ margin: '6px 2px 0' }}>{tr('Now make this sound')}</h2>
      <div className="diagram">
        <MouthDiagram d={node.diagram} color={node.color} />
        <div className="legend">
          <span><i style={{ background: node.color }} />{tr('Tongue')}</span>
          <span><i style={{ background: '#E7A3A3' }} />{tr('Lips')}</span>
          <span><i style={{ background: '#5B5BD6' }} />{tr('Airflow')}</span>
          {node.diagram.kind === 'consonant' && <span><i style={{ background: '#CF3F4F', borderRadius: 9 }} />{tr('Contact or narrowing')}</span>}
          <span><i style={{ background: '#D4952A' }} />{node.diagram.kind !== 'consonant' || node.diagram.voiced ? tr('Vocal folds vibrate') : tr('No voicing')}</span>
        </div>
      </div>
      <div className="card"><Rows node={node} rows={MAIN} /></div>
      <details className="fold">
        <summary>{tr('More about this sound')}</summary>
        <div className="stack">
          <Rows node={node} rows={MORE} />
          <p>{node.note}</p>
          {isVowel && <div className="diagram"><VowelChart d={node.diagram} symbol={node.symbol} color={node.color} /><div className="legend"><span>{tr('Tongue position in the mouth, General American vowels')}</span></div></div>}
          <p className="small muted">{node.name}</p>
        </div>
      </details>
      <button className="btn primary block stage-next" onClick={onDone}>{tr('I understand this sound — continue')}{' '}<Icon name="next" /></button>
    </div>
  );
}

function WordsStage({ node, onDone }: { node: SoundNode; onDone: () => void }) {
  return (
    <div className="stack">
      <p className="lead">{tr('Listen to each word at normal speed, then slowly. The colored letters spell the target sound.')}</p>
      <div className="grid-words">
        {node.words.map(w => (
          <div className="word-card" key={w.text}>
            <div className="grow"><HlWord w={w} /><div className="i"><IpaMark ipa={w.ipa} marks={node.marks} /></div></div>
            <PlayButton clip={w.clip} label={tr('Play {0}', w.text)} />
            <PlayButton clip={w.clip} slow label={tr('Play {0} slowly', w.text)} />
            {w.real && <PlayButton clip={w.real} real label={tr('Play {0} by a real speaker', w.text)} />}
          </div>
        ))}
      </div>
      <button className="btn primary block stage-next" onClick={onDone}>{tr('Continue to listening practice')}{' '}<Icon name="next" /></button>
    </div>
  );
}

export type { SoundsData };
