import { useEffect } from 'react';
import Icon from './components/Icon';
import { useRoute } from './router';
import { init, useActivityClock, useStore } from './lib/store';
import SoundMap from './screens/SoundMap';
import SoundPage from './screens/SoundPage';
import Library from './screens/Library';
import Reader from './screens/Reader';
import Progress from './screens/Progress';
import Settings from './screens/Settings';
import Home from './screens/Home';
import { CoursePage, StepBanner } from './screens/course';
import Words from './screens/Words';
import WordsGame from './screens/words/Practice';
import LessonWords from './screens/words/LessonWords';
import WordsSort from './screens/words/Sort';
import GrammarHome, { GrammarGame } from './screens/grammar/GrammarHome';
import GrammarLesson from './screens/grammar/Lesson';
import IrregularHome, { IrregularGame } from './screens/irregular/IrregularHome';
import IrregularUnit from './screens/irregular/Unit';
import PhrasalHome, { PhrasalGame } from './screens/phrasal/PhrasalHome';
import PhrasalUnit from './screens/phrasal/Unit';
import { setDurations, stop } from './lib/audio';
import { loadDurations } from './data/load';
import { AudioToast } from './components/ui';
import { leaveLesson } from './lib/course';
import { NAV } from './components/Section';
import ErrorBoundary from './components/ErrorBoundary';
import LevelTest from './screens/LevelTest';
import Auth, { Expired } from './screens/Auth';
import Admin from './screens/Admin';
import { ACCOUNTS_ON, hasAccess, refresh, useAccount } from './lib/account';
import { tr } from './i18n';

export default function App() {
  const route = useRoute();
  const ready = useStore(s => s.ready);
  useEffect(() => { init(); loadDurations().then(setDurations).catch(() => {}); }, []);
  useEffect(() => { stop(); }, [route.join('/')]);
  useActivityClock();
  const acc = useAccount();
  // check the account when the app opens and whenever it comes back to the screen
  useEffect(() => {
    if (!ACCOUNTS_ON) return;
    refresh();
    const h = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  const [top, id, sub, scope] = route;
  const inner = !!id && (top === 'sounds' || top === 'reading' || top === 'grammar' || top === 'words' || top === 'phrasal' || top === 'irregular');
  const newcomer = useStore(s => !s.plan.level);
  // the lesson is over for this visit as soon as the learner goes back to a section or home
  useEffect(() => { if (!inner) leaveLesson(); }, [inner, route.join('/')]);
  if (top === 'admin') return <main><Admin /></main>;
  if (ACCOUNTS_ON && !acc.token) return <main><Auth /></main>;
  if (ACCOUNTS_ON && acc.me && !hasAccess(acc.me)) return <main><Expired me={acc.me} /></main>;
  let screen;
  if (!ready) screen = <div className="screen" />;
  else if (top === 'sounds' && id) screen = <SoundPage key={id} id={id} />;
  else if (top === 'reading' && id) screen = <Reader key={id} id={id} />;
  else if (top === 'reading') screen = <Library />;
  else if (top === 'progress') screen = <Progress />;
  else if (top === 'test') screen = <LevelTest key={`${id}/${sub}`} page={id} at={sub} />;
  else if (top === 'settings') screen = <Settings />;
  else if (top === 'sounds') screen = <SoundMap />;
  else if (top === 'course') screen = <CoursePage key={`${id}/${sub}`} level={id} n={sub} />;
  else if (top === 'words' && id === 'practice' && sub) screen = <WordsGame key={sub} game={sub} />;
  else if (top === 'words' && id === 'lesson') screen = <LessonWords key={`${sub}/${scope}`} level={sub} n={scope} />;
  else if (top === 'words' && id === 'sort') screen = <WordsSort key={sub} level={sub || ''} />;
  else if (top === 'words') screen = <Words />;
  else if (top === 'grammar' && id === 'game') screen = <GrammarGame key={`${sub}/${scope}`} game={sub} scope={scope} />;
  else if (top === 'grammar' && id) screen = <GrammarLesson key={id} id={id} />;
  else if (top === 'phrasal' && id === 'game') screen = <PhrasalGame key={`${sub}/${scope}`} game={sub} scope={scope} />;
  else if (top === 'phrasal' && id) screen = <PhrasalUnit key={id} id={id} />;
  else if (top === 'phrasal') screen = <PhrasalHome />;
  else if (top === 'irregular' && id === 'game') screen = <IrregularGame key={`${sub}/${scope}`} game={sub} scope={scope} />;
  else if (top === 'irregular' && id) screen = <IrregularUnit key={id} id={id} />;
  else if (top === 'irregular') screen = <IrregularHome />;
  else if (top === 'grammar') screen = <GrammarHome />;
  else screen = <Home />;
  const tab = NAV.some(x => x.id === top) ? top : 'home';
  return (
    <div className={`app${inner || top === 'test' ? ' lesson' : ''}`}>
      <main>{ready && inner && <StepBanner path={'/' + route.join('/')} />}<ErrorBoundary resetKey={route.join('/')}>{screen}</ErrorBoundary></main>
      <AudioToast />
      {!(tab === 'home' && (top || 'home') === 'home' && ready && newcomer) && <nav className="nav" aria-label={tr('Main')}>
        <div className="nav-inner">
          <a href="#/home" aria-current={tab === 'home' ? 'page' : undefined}><Icon name="home" />{tr('Home')}</a>
          {NAV.map(x => <a key={x.id} href={`#/${x.id}`} className={`c-${x.id}`} aria-current={tab === x.id ? 'page' : undefined}><span className="nav-sign" aria-hidden="true">{x.sign}</span>{x.name}</a>)}
        </div>
      </nav>}
    </div>
  );
}
