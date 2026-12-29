import Icon from '../components/Icon';
import { SECTIONS, Sign } from '../components/Section';
import { ErrorBox, Loading } from '../components/ui';
import { LEVELS } from '../data/types';
import { useCourse } from '../lib/course';
import { dayStreak, setCourseLevel, useStore } from '../lib/store';
import { go } from '../router';
import { FirstLevel, LessonCard, LevelButton } from './course';
import { tr, trx } from '../i18n';

/** Home answers one question: what do I do now? The lesson comes first, the sections after it. */
export default function Home() {
  const level = useStore(s => s.plan.level), activity = useStore(s => s.activity);
  const c = useCourse();
  if (!level) return <FirstLevel />;
  const list = c.list?.(level) || [], lesson = list.find(x => !x.finished), days = dayStreak(activity), n = c.finished?.() || 0;
  const up = LEVELS[LEVELS.indexOf(level) + 1];
  return (
    <div className="screen home">
      <div className="topbar">
        <div className="home-brand">{trx('{0}Foxaloud', <span className="home-dot" aria-hidden="true">æ</span>)}</div>
        <LevelButton />
        <button className="icon-btn" aria-label={tr('Settings')} onClick={() => go('/settings')}><Icon name="gear" /></button>
      </div>
      {c.error && <ErrorBox text={c.error} onRetry={() => location.reload()} />}
      {!c.data && !c.error && <Loading lines={2} />}
      {lesson && <LessonCard lesson={lesson} total={list.length} />}
      {c.data && !lesson && <section className="ls"><h2>{tr('You’ve finished level {0}', level)}</h2>{up && <button className="ls-go" onClick={() => setCourseLevel(up)}>{tr('Go to level {0}', up)}<Icon name="play" /></button>}</section>}
      <button className="home-link" onClick={() => go('/course')}><span className="grow">{tr('All lessons')}</span>{n > 0 && <span className="muted">{tr('finished: {0}', n)}</span>}<Icon name="next" /></button>
      <button className="home-link" onClick={() => go('/progress')}><span className="grow">{tr('My progress')}</span>{days > 0 && <span className="muted">{tr('days in a row: {0}', days)}</span>}<Icon name="next" /></button>

      <h2 className="section-title">{tr('Practice one thing')}</h2>
      <div className="g-list">
        {SECTIONS.map(s => <button key={s.id} className="g-row sec" onClick={() => go(`/${s.id}`)}><Sign id={s.id} /><span className="grow"><b>{s.name}</b><span className="g-row-k">{s.text}</span></span><Icon name="next" /></button>)}
      </div>
      <p className="home-soon">{tr('Coming soon: phrasal verbs and irregular verbs')}</p>
    </div>
  );
}
