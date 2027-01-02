// Loads the dictionary of the interface language, then the app: its modules read phrases as soon as they are loaded.
import '@fontsource-variable/source-sans-3/wght.css';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import './styles.css';
import { loadLang, tr } from './i18n';

const AGAIN = 'accentlab.again';
loadLang().then(() => import('./start')).then(() => { try { sessionStorage.removeItem(AGAIN); } catch { /* ignore */ } }, async () => {
  // a page kept by the browser from the previous version asks for files that are gone: take the new page, once
  let first = false;
  try { first = !sessionStorage.getItem(AGAIN); sessionStorage.setItem(AGAIN, '1'); } catch { /* ignore */ }
  if (first) { await fetch(location.pathname, { cache: 'reload' }).catch(() => {}); location.reload(); return; }
  const box = document.createElement('div'), b = document.createElement('button');
  box.className = 'screen'; box.textContent = tr('The app could not be loaded. Check your internet connection and try again.');
  b.className = 'btn block'; b.style.marginTop = '14px'; b.textContent = tr('Try again'); b.onclick = () => location.reload();
  box.append(b); document.getElementById('root')!.append(box);
});
