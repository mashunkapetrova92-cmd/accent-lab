import type { ReactNode } from 'react';
import Icon from './Icon';
import { tr } from '../i18n';

// The sections in the order they are learned. The same name, color and sign everywhere: menu, home, section page, progress.
export type SectionId = 'sounds' | 'words' | 'phrasal' | 'irregular' | 'grammar' | 'reading';
export const SECTIONS: { id: SectionId; name: string; sign: string; text: string }[] = [
  { id: 'sounds', name: tr('Sounds'), sign: 'æ', text: tr('How to say every American sound') },
  { id: 'words', name: tr('[step]Words'), sign: 'abc', text: tr('Ten new words at a time, with games') },
  { id: 'phrasal', name: tr('Phrasal verbs'), sign: 'up', text: tr('Give up, find out, look after') },
  { id: 'irregular', name: tr('Irregular verbs'), sign: 'ate', text: tr('Go, went, gone: three forms, group by group') },
  { id: 'grammar', name: tr('Grammar'), sign: 'a/an', text: tr('One short rule, then practice') },
  { id: 'reading', name: tr('Reading'), sign: 'Aa', text: tr('Listen, read aloud, see your mistakes') },
];
/** the bottom menu has room for four of them; the two verb sections open from the home screen and from Words */
export const NAV = SECTIONS.filter(s => s.id !== 'phrasal' && s.id !== 'irregular');
export const Sign = ({ id }: { id: SectionId }) => <span className={`sign c-${id}`} aria-hidden="true">{SECTIONS.find(s => s.id === id)!.sign}</span>;

/** the top of every section: what it is, how far you are, what to do next */
export function SectionHero({ id, meter, next }: { id: SectionId; meter?: { n: number; of: number; label: string }; next?: { label: string; name: ReactNode; onClick: () => void } | null }) {
  const s = SECTIONS.find(x => x.id === id)!;
  return (
    <header className={`hero c-${id}`}>
      <span className="hero-sign" aria-hidden="true">{s.sign}</span>
      <h1>{s.name}</h1>
      <p>{s.text}</p>
      {meter && meter.n > 0 && <div className="hero-meter"><div><i style={{ width: `${Math.min(100, meter.n / meter.of * 100)}%` }} /></div><span>{meter.label}</span></div>}
      {next && <button className="hero-next" onClick={next.onClick}><span><small>{next.label}</small><b>{next.name}</b></span><Icon name="play" /></button>}
    </header>
  );
}
