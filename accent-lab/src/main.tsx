// Loads the dictionary of the interface language, then the app: its modules read phrases as soon as they are loaded.
import '@fontsource-variable/source-sans-3/wght.css';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import './styles.css';
import { loadLang } from './i18n';

loadLang().then(() => import('./start'));
