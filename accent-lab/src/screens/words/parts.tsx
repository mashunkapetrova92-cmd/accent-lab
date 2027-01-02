import { PlayButton } from '../../components/ui';
import { SET_GOAL } from '../../lib/store';
import { meaning, POS_NAME, split, type Entry } from '../../lib/vocab';
import { LANG, tr } from '../../i18n';

/** the example sentence with the word (or its form: run, runs, ran...) in bold */
export function Example({ e }: { e: Entry }) {
  const s = split(e);
  return <p className="vw-ex">{s ? <>{s[0]}<b>{s[1]}</b>{s[2]}</> : e.x.e}</p>;
}
/** how well a word is learned */
export function Dots({ n }: { n: number }) {
  return <span className="vs-dots" role="img" aria-label={tr('{0} of {1}', n, SET_GOAL)}>{Array.from({ length: SET_GOAL }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>;
}
export function Sub({ e, level }: { e: Entry; level?: boolean }) {
  return <div className="vw-sub"><span className="ipa">{e.x.i}</span><span className="vw-pos">{tr(POS_NAME[e.x.p] || e.x.p)}</span>{level && <span className="pill">{e.l}</span>}</div>;
}
/** translation first in every interface but English, with the English explanation under it */
export function Meaning({ e }: { e: Entry }) {
  if (LANG === 'en' || !e.ru) return <p className="vw-def">{e.x.d}</p>;
  return <><p className="vw-def ru">{e.ru}</p><p className="vw-def en" lang="en">{e.x.d}</p></>;
}
/** the word as it is shown after an answer */
export function Answer({ e }: { e: Entry }) {
  return (
    <div className="vs-answer">
      <div className="row" style={{ gap: 10 }}>
        <div className="grow"><b>{e.x.w}</b> <span className="ipa">{e.x.i}</span></div>
        {e.x.c && <PlayButton clip={e.x.c} label={tr('Play {0}', e.x.w)} />}
      </div>
      <p>{meaning(e)}</p>
      <Example e={e} />
    </div>
  );
}
