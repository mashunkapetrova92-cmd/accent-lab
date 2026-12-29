import Icon from '../components/Icon';
import { SectionHero } from '../components/Section';
import { ErrorBox, Loading } from '../components/ui';
import { loadSounds } from '../data/load';
import { nextSound, soundDone } from '../lib/course';
import { STAGES, useAsync, useStore } from '../lib/store';
import { go } from '../router';
import { tr } from '../i18n';

// plain names: a beginner doesn't know what a fricative is
const NAME: Record<string, string> = { vowels: tr('Simple vowels'), consonants: tr('Simple consonants'), diphthongs: tr('Double vowels'), fricatives: tr('Noisy consonants: S, SH, TH'), liquids: tr('W, Y, L and R'), rhotic: tr('Vowels with R'), connected: tr('Sounds in fast speech') };

/** every sound on one page, in the order it is learned; nothing is locked, the next one is marked */
export default function SoundMap() {
  const { data, error } = useAsync(loadSounds, []);
  const sounds = useStore(s => s.sounds);
  if (error) return <div className="screen"><ErrorBox text={error} onRetry={() => location.reload()} /></div>;
  if (!data) return <div className="screen"><SectionHero id="sounds" /><Loading /></div>;
  const done = data.nodes.filter(n => soundDone(sounds[n.id])).length, next = nextSound(data.nodes, sounds);
  const pct = (id: string) => STAGES.filter(s => sounds[id]?.stages[s.id]).length;
  return (
    <div className="screen">
      <SectionHero id="sounds" meter={{ n: done, of: data.nodes.length, label: tr('{0} of {1} sounds', done, data.nodes.length) }}
        next={next && { label: next.id in sounds ? tr('Continue') : done ? tr('Next sound') : tr('Start with this sound'), name: tr('/{0}/ as in {1}', next.symbol, next.key), onClick: () => go(`/sounds/${next.id}`) }} />
      {data.sections.map((sec, i) => (
        <section key={sec.id} className="sd-group">
          <h2 className="section-title">{tr('{0}. {1}', i + 1, NAME[sec.id] || sec.title)}</h2>
          <div className="sd-grid">
            {sec.nodes.map(id => {
              const n = data.nodes.find(x => x.id === id)!, ok = soundDone(sounds[id]), k = pct(id);
              return (
                <button key={id} className={`sd${ok ? ' done' : ''}${n === next ? ' next' : ''}`} onClick={() => go(`/sounds/${id}`)}
                  aria-label={tr('{0} as in {1}, {2}', n.symbol, n.key, ok ? tr('finished') : n === next ? tr('next') : k ? tr('{0} of {1}', k, STAGES.length) : tr('not started'))}>
                  {ok && <Icon name="check" />}
                  <b className="ipa">{n.symbol}</b><span>{n.key}</span>
                  {!ok && k > 0 && <i><i style={{ width: `${k / STAGES.length * 100}%` }} /></i>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
