import { useMemo, useState } from 'react';
import Icon from '../../components/Icon';
import { ErrorBox, Loading, PlayButton } from '../../components/ui';
import type { Level } from '../../data/types';
import { lessonKey, useCourse } from '../../lib/course';
import { markStep, setKnown, setLearning, touch, waitWord } from '../../lib/store';
import { meaning, type Entry } from '../../lib/vocab';
import { back } from '../../router';
import { Training } from './games';
import { useSet } from './Practice';
import { tr } from '../../i18n';

/** the ten words of a lesson: look through them, then train them */
export default function LessonWords({ level, n }: { level: string; n: string }) {
  const c = useCourse();
  const l = c.data?.course[level as Level]?.[Number(n) - 1];
  const ks = useMemo(() => l?.w || [], [l]);
  const { pool, byKey, error } = useSet(ks);
  const set = useMemo(() => ks.map(k => byKey.get(k)).filter((e): e is Entry => !!e), [ks, byKey]);
  const [train, setTrain] = useState(false);
  const exit = () => back('/home');
  return (
    <div className="screen g-lesson">
      <div className="lesson-head"><button className="icon-btn" onClick={exit} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{tr('Words of the lesson')}</h1></div></div>
      {(error || c.error) && <ErrorBox text={error || c.error || ''} onRetry={() => location.reload()} />}
      {!set.length && !error && !c.error && <Loading lines={4} />}
      {set.length > 0 && !train && <>
        <p className="lead" style={{ margin: '2px 2px 12px' }}>{tr('You’ll meet these words in the text “{0}”. Look through them, then train.', l!.t)}</p>
        <section className="card vs-result">
          {set.map(e => (
            <div key={e.k} className="vs-line">
              {e.x.c ? <PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} /> : <span className="vs-noplay" aria-hidden="true" />}
              <div className="grow"><b lang="en">{e.x.w} <span className="ipa">{e.x.i}</span></b><span>{meaning(e)}</span></div>
            </div>
          ))}
        </section>
        <button className="btn primary block stage-next" style={{ marginTop: 14 }} onClick={() => { touch(); setTrain(true); window.scrollTo(0, 0); }}>{tr('Start training')}{' '}<Icon name="next" /></button>
      </>}
      {train && <Training set={set} pool={pool || {}} onExit={exit} onFinish={m => {
        markStep(lessonKey(level as Level, Number(n)), 'w', 'done');
        // right every time: known; with mistakes: goes to "My words", or waits for a place there
        for (const e of set) if (m[e.k]) { if (m[e.k].bad) { if (!setLearning(e.k, true)) waitWord(e.k, true); } else setKnown(e.k, true); }
      }} />}
    </div>
  );
}
