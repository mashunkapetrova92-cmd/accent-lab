import { useMemo } from 'react';
import Icon from '../components/Icon';
import { loadLibrary, loadSounds } from '../data/load';
import { useAsync, useStore } from '../lib/store';
import { go } from '../router';
import { nodeState } from './SoundMap';
import { tr, trx } from '../i18n';

// The hub after the welcome screen: six sections on one screen, no scrolling.
// Each tile's picture is set in type: a real piece of what the section teaches.

interface Section { id: string; title: string; glyph: string; text: string; href?: string }

const SECTIONS: Section[] = [
  { id: 'phonetics', title: tr('Phonetics'), glyph: 'æ', text: tr('Every American sound, step by step'), href: '/sounds' },
  { id: 'reading', title: tr('Reading'), glyph: 'Aa', text: tr('Read aloud, get feedback'), href: '/reading' },
  { id: 'words', title: tr('New words'), glyph: 'abc', text: tr('Meanings and examples'), href: '/words' },
  { id: 'grammar', title: tr('Grammar'), glyph: 'a/an', text: tr('Rules, practice and games'), href: '/grammar' },
  { id: 'phrasal', title: tr('Phrasal verbs'), glyph: 'up', text: tr('Give up, find out, look after') },
  { id: 'irregular', title: tr('Irregular verbs'), glyph: 'went', text: tr('go, went, gone and the rest') },
];

export default function Home() {
  const sounds = useStore(s => s.sounds);
  const points = useStore(s => s.points);
  const sd = useAsync(loadSounds, []).data;
  const lib = useAsync(loadLibrary, []).data;
  const nodes = useMemo(() => sd?.nodes || [], [sd]);

  // "pick up where you left off": the most recent thing practiced
  const resume = useMemo(() => {
    const last = points[points.length - 1];
    if (last?.kind === 'reading' && lib) {
      const s = lib.find(x => x.id === last.ref);
      if (s) return { label: tr('Continue reading'), name: s.title, href: `/reading/${s.id}` };
    }
    const i = nodes.findIndex((_, k) => nodeState(nodes, sounds, k) === 'open');
    if (last && i >= 0) return { label: tr('Next sound'), name: tr('/{0}/ as in {1}', nodes[i].symbol, nodes[i].key), href: `/sounds/${nodes[i].id}` };
    return null;
  }, [points, lib, nodes, sounds]);

  return (
    <div className="screen home">
      <div className="topbar">
        <div className="home-brand">{trx('{0}Foxaloud', <span className="home-dot" aria-hidden="true">æ</span>)}</div>
        <button className="icon-btn" aria-label={tr('Settings')} onClick={() => go('/settings')}><Icon name="gear" /></button>
      </div>
      <h1 className="home-title">{tr('What shall we practice today?')}</h1>

      {resume && (
        <button className="home-resume" onClick={() => go(resume.href)}>
          <span className="home-resume-go" aria-hidden="true"><Icon name="play" /></span>
          <span className="home-resume-label">{resume.label}</span>
          <span className="home-resume-name">{resume.name}</span>
        </button>
      )}

      <div className="home-grid">
        {SECTIONS.map(s => {
          const soon = !s.href;
          return (
            <button key={s.id} className={`home-tile t-${s.id}${soon ? ' soon' : ''}`}
              aria-disabled={soon || undefined} aria-label={soon ? tr('{0}, coming soon', s.title) : s.title}
              onClick={() => { if (s.href) go(s.href); }}>
              <span className="home-tile-glyph" aria-hidden="true">{s.glyph}</span>
              <span className="home-tile-body">
                <span className="home-tile-title">{s.title}</span>
                <span className="home-tile-text">{soon ? tr('Coming soon') : s.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
