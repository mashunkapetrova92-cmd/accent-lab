import { useSyncExternalStore } from 'react';

const subs = new Set<() => void>();
const read = () => (location.hash.replace(/^#/, '') || '/home');

// every entry of the browser's history carries its place, so "back" is right after swipes, the phone's own back button and a reload
type Mark = { i?: number } | null;
const place = () => (history.state as Mark)?.i;
const mark = (i: number, hash?: string) => { try { history.replaceState({ i }, '', hash); } catch { /* not allowed: the fallback page is used */ } };
let at = place() ?? 0;
if (place() === undefined) mark(0);
window.addEventListener('hashchange', () => {
  const i = place();
  if (i === undefined) mark(++at); else at = i;
  subs.forEach(f => f());
});

export function useRoute(): string[] {
  const h = useSyncExternalStore(cb => { subs.add(cb); return () => subs.delete(cb); }, read);
  return h.split('?')[0].split('/').filter(Boolean);
}
export function go(path: string) {
  location.hash = path;
  window.scrollTo(0, 0);
}
/** Open a page instead of the current one: "back" will not return here. */
export function replace(path: string) {
  mark(at, '#' + path);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo(0, 0);
}
/** Go back inside the app, or to a sensible parent when the page was opened directly. */
export function back(fallback: string) {
  if (at > 0) history.back(); else replace(fallback);
}
