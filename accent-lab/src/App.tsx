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
import Words from './screens/Words';
import WordsPractice from './screens/words/Practice';
import WordsSort from './screens/words/Sort';
import GrammarHome, { GrammarGame } from './screens/grammar/GrammarHome';
import GrammarLesson from './screens/grammar/Lesson';
import { setDurations, stop } from './lib/audio';
import { loadDurations } from './data/load';
import { AudioToast } from './components/ui';
import ErrorBoundary from './components/ErrorBoundary';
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
  if (top === 'admin') return <main><Admin /></main>;
  if (ACCOUNTS_ON && !acc.token) return <main><Auth /></main>;
  if (ACCOUNTS_ON && acc.me && !hasAccess(acc.me)) return <main><Expired me={acc.me} /></main>;
  let screen;
  if (!ready) screen = <div className="screen" />;
  else if (top === 'sounds' && id) screen = <SoundPage key={id} id={id} />;
  else if (top === 'reading' && id) screen = <Reader key={id} id={id} />;
  else if (top === 'reading') screen = <Library />;
  else if (top === 'progress') screen = <Progress />;
  else if (top === 'settings') screen = <Settings />;
  else if (top === 'sounds') screen = <SoundMap />;
  else if (top === 'words' && id === 'practice') screen = <WordsPractice game={sub} />;
  else if (top === 'words' && id === 'sort') screen = <WordsSort key={sub} level={sub || ''} />;
  else if (top === 'words') screen = <Words />;
  else if (top === 'grammar' && id === 'game') screen = <GrammarGame key={`${sub}/${scope}`} game={sub} scope={scope} />;
  else if (top === 'grammar' && id) screen = <GrammarLesson key={id} id={id} />;
  else if (top === 'grammar') screen = <GrammarHome />;
  else screen = <Home />;
  const tab = top === 'reading' ? 'reading' : top === 'progress' ? 'progress' : top === 'sounds' ? 'sounds' : top === 'settings' || top === 'words' || top === 'grammar' ? '' : 'home';
  return (
    <div className={`app${(top === 'sounds' || top === 'reading' || top === 'grammar' || top === 'words') && id ? ' lesson' : ''}`}>
      <main><ErrorBoundary resetKey={route.join('/')}>{screen}</ErrorBoundary></main>
      <AudioToast />
      <nav className="nav" aria-label={tr('Main')}>
        <div className="nav-inner">
          <a href="#/home" aria-current={tab === 'home' ? 'page' : undefined}><Icon name="home" />{tr('Home')}</a>
          <a href="#/sounds" aria-current={tab === 'sounds' ? 'page' : undefined}><Icon name="map" />{tr('Phonetics')}</a>
          <a href="#/reading" aria-current={tab === 'reading' ? 'page' : undefined}><Icon name="book" />{tr('Reading')}</a>
          <a href="#/progress" aria-current={tab === 'progress' ? 'page' : undefined}><Icon name="chart" />{tr('Progress')}</a>
        </div>
      </nav>
    </div>
  );
}
