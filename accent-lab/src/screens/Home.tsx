import { useMemo } from 'react';
import Icon from '../components/Icon';
import { loadLibrary, loadSounds } from '../data/load';
import { useAsync, useStore } from '../lib/store';
import { go } from '../router';
import { nodeState } from './SoundMap';

// The hub after the welcome screen: six sections on one screen, no scrolling.
// Each tile's picture is set in type: a real piece of what the section teaches.

interface Section { id: string; title: string; glyph: string; text: string; href?: string }

const SECTIONS: Section[] = [
  { id: 'phonetics', title: 'Phonetics', glyph: 'æ', text: 'Every American sound, step by step', href: '/sounds' },
  { id: 'reading', title: 'Reading', glyph: 'Aa', text: 'Read aloud, get feedback', href: '/reading' },
  { id: 'words', title: 'New words', glyph: 'abc', text: 'Meanings and examples', href: '/words' },
  { id: 'grammar', title: 'Grammar', glyph: 'a/an', text: 'Rules, practice and games', href: '/grammar' },
  { id: 'phrasal', title: 'Phrasal verbs', glyph: 'up', text: 'Give up, find out, look after' },
  { id: 'irregular', title: 'Irregular verbs', glyph: 'went', text: 'go, went, gone and the rest' },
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
      if (s) return { label: 'Continue reading', name: s.title, href: `/reading/${s.id}` };
    }
    const i = nodes.findIndex((_, k) => nodeState(nodes, sounds, k) === 'open');
    if (last && i >= 0) return { label: 'Next sound', name: `/${nodes[i].symbol}/ as in ${nodes[i].key}`, href: `/sounds/${nodes[i].id}` };
    return null;
  }, [points, lib, nodes, sounds]);

  return (
    <div className="screen home">
      <div className="topbar">
        <div className="home-brand"><span className="home-dot" aria-hidden="true">æ</span>Foxaloud</div>
        <button className="icon-btn" aria-label="Settings" onClick={() => go('/settings')}><Icon name="gear" /></button>
      </div>
      <h1 className="home-title">What shall we practice today?</h1>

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
              aria-disabled={soon || undefined} aria-label={soon ? `${s.title}, coming soon` : s.title}
              onClick={() => { if (s.href) go(s.href); }}>
              <span className="home-tile-glyph" aria-hidden="true">{s.glyph}</span>
              <span className="home-tile-body">
                <span className="home-tile-title">{s.title}</span>
                <span className="home-tile-text">{soon ? 'Coming soon' : s.text}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
