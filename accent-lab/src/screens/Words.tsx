import { useEffect, useMemo, useState } from 'react';
import Icon from '../components/Icon';
import { ErrorBox, Loading, PlayButton, Sheet } from '../components/ui';
import { loadVocabIndex } from '../data/load';
import { LEVELS, LEVEL_NAME, type Level } from '../data/types';
import { SET_MAX, setKnown, setLearning, touch, useAsync, useStore } from '../lib/store';
import { loadEntries, type Entry } from '../lib/vocab';
import { go } from '../router';
import { Example, Meaning, Sub } from './words/parts';
import { lastLevel } from './words/Practice';
import { LOCALE, tr, trx } from '../i18n';

const PAGE = 30;
type Filter = 'all' | 'learn' | 'known';

export default function Words() {
  const idx = useAsync(loadVocabIndex, []);
  const known = useStore(s => s.known), vset = useStore(s => s.vset);
  const n10 = Object.keys(vset).length;
  const [full, setFull] = useState(false);
  const dont = (k: string) => { touch(); if (!setLearning(k, !(k in vset))) setFull(true); };
  const [level, setLevelRaw] = useState<Level>(lastLevel);
  const setLevel = (l: Level) => { setLevelRaw(l); setN(PAGE); try { localStorage.setItem('accentlab.vlevel', l); } catch { /* ignore */ } };
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [n, setN] = useState(PAGE);
  const ready = !!idx.data && !!idx.data[level];
  const cur = useAsync(() => idx.data && !idx.data[level] ? Promise.resolve([] as Entry[]) : loadEntries(level), [level, idx.data]);
  // a search looks through every level
  const [all, setAll] = useState<Record<Level, Entry[]> | null>(null);
  useEffect(() => {
    if (!q || all || !idx.data) return;
    const ls = LEVELS.filter(l => idx.data![l]);
    Promise.all(ls.map(l => loadEntries(l))).then(r => setAll(Object.fromEntries(ls.map((l, i) => [l, r[i]])) as Record<Level, Entry[]>)).catch(() => {});
  }, [q, all, idx.data]);
  useEffect(() => { setN(PAGE); }, [q, filter]);

  const knownIn = useMemo(() => {
    const c = {} as Record<Level, number>;
    for (const L of LEVELS) c[L] = 0;
    for (const k of Object.keys(known)) { const L = k.slice(0, 2) as Level; if (L in c) c[L]++; }
    return c;
  }, [known]);

  const list = useMemo(() => {
    let rows: Entry[];
    if (q) {
      const t = q.trim().toLowerCase();
      const starts = (e: Entry) => e.x.w.toLowerCase().startsWith(t) || e.ru.toLowerCase().startsWith(t);
      rows = all ? LEVELS.flatMap(l => (all[l] || []).filter(e => starts(e) || (t.length > 2 && e.ru.toLowerCase().includes(t)) || (t.length > 3 && e.x.d.toLowerCase().includes(t)))) : [];
      rows.sort((a, b) => Number(!starts(a)) - Number(!starts(b)));
    } else rows = cur.data || [];
    if (filter !== 'all') rows = rows.filter(e => (filter === 'known') === !!known[e.k]);
    return rows;
  }, [q, all, cur.data, level, filter, known]);

  const total = idx.data?.[level] || 0;
  const pct = total ? Math.round(knownIn[level] / total * 100) : 0;

  return (
    <div className="screen">
      <div className="topbar"><h1>{tr('New words')}</h1><button className="icon-btn" aria-label={tr('Settings')} onClick={() => go('/settings')}><Icon name="gear" /></button></div>
      <section className="vs-panel">
        <div className="row"><h2 className="grow">{tr('My words')}</h2><span className="vs-count">{n10}/{SET_MAX}</span></div>
        <div className="vs-fill" aria-hidden="true">{Array.from({ length: SET_MAX }, (_, k) => <i key={k} className={k < n10 ? 'on' : ''} />)}</div>
        <p>{n10 >= SET_MAX ? tr('Ten words are ready. Time to play with them.') : tr('Mark up to {0} words you don’t know and learn them in games.', SET_MAX)}</p>
        <div className="row">
          {n10 < SET_MAX && <button className="btn small grow dark" onClick={() => go(`/words/sort/${level}`)}>{tr('Choose words')}</button>}
          {n10 > 0 && <button className={`btn small grow${n10 >= SET_MAX ? ' dark' : ''}`} onClick={() => go('/words/practice')}>{tr('Practice')}</button>}
        </div>
      </section>
      <div className="level-tabs" role="tablist" aria-label={tr('Level')}>
        {LEVELS.map(L => (
          <button key={L} role="tab" aria-selected={L === level && !q} onClick={() => { setLevel(L); setQ(''); }}>
            <b>{L}</b><span>{knownIn[L] ? `${knownIn[L]}/${idx.data?.[L] ?? ''}` : idx.data?.[L] || tr('soon')}</span>
          </button>
        ))}
      </div>
      {!q && <div className="vw-level">
        <div className="level-name" style={{ margin: 0 }}>{trx('{0} · {1} words', LEVEL_NAME[level], total.toLocaleString(LOCALE))}</div>
        <div className="vw-meter" aria-label={tr('{0}% known', pct)}><i style={{ width: `${pct}%` }} /></div>
      </div>}
      <div className="search-wrap"><Icon name="search" /><input className="search" type="search" placeholder={tr('Search words')} value={q} onChange={e => setQ(e.target.value)} aria-label={tr('Search words')} /></div>
      <div className="chips">
        {([['all', tr('All')], ['learn', tr('To learn')], ['known', tr('Known')]] as [Filter, string][]).map(([f, t]) => <button key={f} className="chip" aria-pressed={f === filter} onClick={() => setFilter(f)}>{t}</button>)}
      </div>
      {(idx.error || cur.error) && <ErrorBox text={idx.error || cur.error || ''} onRetry={() => location.reload()} />}
      {((!q && !cur.data) || (q && !all)) && !cur.error && <Loading lines={4} />}
      {!q && idx.data && !ready && <p className="muted" style={{ padding: '18px 4px' }}>{tr('The words for this level are coming soon.')}</p>}
      {list.length === 0 && (q ? all : cur.data) && (q || ready) && <p className="muted" style={{ padding: '18px 4px' }}>{q ? tr('No words found.') : filter === 'known' ? tr('No words marked as known yet.') : tr('You know every word on this level!')}</p>}
      <div className="stack" style={{ marginTop: 6 }}>
        {list.slice(0, n).map(e => {
          const { k, x } = e, on = !!known[k], learn = k in vset;
          return (
            <article key={k} className={`vw-card${on ? ' known' : learn ? ' learn' : ''}`}>
              <div className="vw-head">
                <div className="vw-word"><h3>{x.w}</h3><Sub e={e} level={!!q} /></div>
                {x.c && <PlayButton clip={x.c} label={tr('Play {0}', x.w)} />}
                {x.c && x.c.length >= 6 && <PlayButton clip={x.c} slow label={tr('Play {0} slowly', x.w)} />}
              </div>
              <Meaning e={e} />
              <Example e={e} />
              <div className="vw-two" role="group" aria-label={tr('Do you know this word?')}>
                <button className="dont" aria-pressed={learn} onClick={() => dont(k)}>{learn ? tr('Learning') : tr('Don’t know')}</button>
                <button className="know" aria-pressed={on} onClick={() => { touch(); setKnown(k, !on); }}>{on && <Icon name="check" />}{tr('Know')}</button>
              </div>
            </article>
          );
        })}
      </div>
      {list.length > n && <button className="btn block" style={{ marginTop: 14 }} onClick={() => setN(n + PAGE * 2)}>{trx('Show more ({0} left)', list.length - n)}</button>}
      {n10 > 0 && <button className="vs-float" onClick={() => go('/words/practice')}><b>{n10}/{SET_MAX}</b>{tr('Practice')}<Icon name="next" /></button>}
      <Sheet open={full} onClose={() => setFull(false)} label={tr('You already have ten words')}>
        <h2 style={{ fontSize: 24 }}>{tr('You already have ten words')}</h2>
        <p className="lead" style={{ margin: '8px 0 16px' }}>{tr('Practice them first. When some are learned or taken out, there will be room for new ones.')}</p>
        <div className="stack"><button className="btn primary block" onClick={() => go('/words/practice')}>{tr('Practice')}</button><button className="btn block" onClick={() => setFull(false)}>{tr('Close')}</button></div>
      </Sheet>
      <p className="small muted" style={{ marginTop: 18, textAlign: 'center' }}>{trx('Word lists: CEFR-J Wordlist v1.5 (Tono Laboratory, TUFS) and Octanove Vocabulary Profile C1/C2 (CC BY-SA 4.0). {0}', <a href={`${import.meta.env.BASE_URL}credits.html#words`}>{tr('Credits')}</a>)}</p>
    </div>
  );
}
