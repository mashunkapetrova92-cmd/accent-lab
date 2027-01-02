import { useMemo } from 'react';
import Icon from '../components/Icon';
import { SECTIONS, Sign, type SectionId } from '../components/Section';
import { soundDone, useCourse } from '../lib/course';
import { Loading } from '../components/ui';
import { loadLibrary, loadSounds } from '../data/load';
import { PH_NODE } from '../assess/feedback';
import { GRAMMAR_PASS, PHRASAL_PASS, dayStreak, useAsync, useStore } from '../lib/store';
import { loadIrregularIndex } from '../lib/irregular';
import { loadPhrasalIndex } from '../lib/phrasal';
import { loadGrammarIndex } from '../lib/grammar';
import { back, go } from '../router';
import { LEVELS, type SoundNode } from '../data/types';
import { TestHistory, TestRow } from './LevelTest';
import { LOCALE, tr } from '../i18n';

const fmtDur = (s: number) => s < 60 ? tr('{0}s', s) : s < 3600 ? tr('{0} min', Math.round(s / 60)) : tr('{0} h {1} min', Math.floor(s / 3600), Math.round((s % 3600) / 60));
export default function Progress() {
  const { data: sounds } = useAsync(loadSounds, []);
  const { data: lib } = useAsync(loadLibrary, []);
  const { data: gidx } = useAsync(loadGrammarIndex, []);
  const { data: pidx } = useAsync(loadPhrasalIndex, []);
  const { data: iidx } = useAsync(loadIrregularIndex, []);
  const st = useStore(s => s);
  const nodes = sounds?.nodes || [];
  const byId = useMemo(() => Object.fromEntries(nodes.map(n => [n.id, n])), [nodes]);

  const stats = useMemo(() => {
    const time = Object.values(st.activity).reduce((a, b) => a + b, 0);
    const mastered = nodes.filter(n => st.sounds[n.id]?.mastered).length;
    const prod = st.points.filter(p => p.kind !== 'listen');
    const recent = prod.slice(-60);
    const avg = recent.length ? Math.round(recent.reduce((a, p) => a + p.score, 0) / recent.length) : null;
    const full = st.reading.filter(r => r.scope === 'all');
    const readIds = new Set(st.reading.map(r => r.story));
    const texts = readIds.size;
    const readAvg = st.reading.length ? Math.round(st.reading.reduce((a, r) => a + r.overall, 0) / st.reading.length) : null;
    // daily averages, last 30 days with data
    const days: Record<string, number[]> = {};
    for (const p of prod) { const d = new Date(p.t); const k = d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }); (days[k] ||= []).push(p.score); }
    const series = Object.entries(days).slice(-30).map(([k, v]) => ({ k, v: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }));
    return { time, readIds, mastered, avg, full: full.length, texts, readAvg, attempts: st.reading.length, series };
  }, [st, nodes]);

  // weakest sounds: measured phoneme scores when available, otherwise practice scores per lesson
  const weak = useMemo(() => {
    const ph = Object.entries(st.phonemes).filter(([, v]) => v.n >= 5).map(([p, v]) => ({ id: PH_NODE[p], label: `/${p}/`, score: Math.round(v.sum / v.n), n: v.n, src: 'measured' as const }));
    if (ph.length) return ph.filter(x => x.id).sort((a, b) => a.score - b.score).slice(0, 5);
    return nodes.map(n => {
      const p = st.sounds[n.id]; if (!p) return null;
      const vals = [...Object.values(p.words), ...Object.values(p.sentences)];
      if (p.listenLast !== undefined) vals.push(p.listenLast);
      if (!vals.length) return null;
      return { id: n.id, label: `/${n.symbol}/`, score: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), n: vals.length, src: 'practice' as const };
    }).filter((x): x is NonNullable<typeof x> => !!x && x.score < 90).sort((a, b) => a.score - b.score).slice(0, 5);
  }, [st, nodes]);

  const improved = useMemo(() => {
    const per: Record<string, number[]> = {};
    for (const p of st.points) if (p.kind === 'test' || p.kind === 'listen') (per[p.ref] ||= []).push(p.score);
    return Object.entries(per).filter(([, v]) => v.length >= 2).map(([id, v]) => ({ id, gain: Math.max(...v) - v[0] })).filter(x => x.gain > 0 && byId[x.id]).sort((a, b) => b.gain - a.gain).slice(0, 4);
  }, [st.points, byId]);

  const insights = useMemo(() => {
    const out: { text: string; to?: string }[] = [];
    for (const [p, v] of Object.entries(st.phonemes)) {
      const top = Object.entries(v.conf).sort((a, b) => b[1] - a[1])[0];
      if (top && top[1] >= 3 && top[1] / v.n >= 0.15) out.push({ text: tr('You frequently pronounce /{0}/ too close to /{1}/.', p, top[0]), to: PH_NODE[p] });
    }
    const P = st.patterns;
    if ((P['final:n'] || 0) >= 15 && (P['final:weak'] || 0) / P['final:n'] >= 0.25) out.push({ text: tr('You tend to weaken final consonants. Finish every word, especially before a pause.'), to: 'voicing' });
    if ((P['finals:n'] || 0) >= 15 && (P['finals:drop'] || 0) / P['finals:n'] >= 0.12) out.push({ text: tr('You often drop final /s/ and /z/ in connected speech (plurals, verbs ending in -s).'), to: 'z' });
    if ((P['ed:n'] || 0) >= 10 && (P['ed:drop'] || 0) / P['ed:n'] >= 0.15) out.push({ text: tr('Past-tense endings (-ed) are often not heard. Pronounce the final /t/, /d/ or /ɪd/.'), to: 'd' });
    if ((P['words:n'] || 0) >= 80 && (P['words:miss'] || 0) / P['words:n'] >= 0.15) out.push({ text: tr('About {0}% of words were not recognized as intended. Slow down slightly and open vowels fully.', Math.round(P['words:miss'] / P['words:n'] * 100)) });
    return out.slice(0, 6);
  }, [st.phonemes, st.patterns]);

  const attention = nodes.filter(n => { const p = st.sounds[n.id]; return p && !p.mastered && (p.testLast !== undefined || (p.listenBest ?? 100) < 80); });

  const c = useCourse();
  const head = <div className="lesson-head"><button className="icon-btn" onClick={() => back('/home')} aria-label={tr('Back')}><Icon name="back" /></button><div className="grow"><h1>{tr('My progress')}</h1></div></div>;
  if (!sounds) return <div className="screen">{head}<Loading /></div>;
  const known = Object.keys(st.known).length, rules = Object.values(st.grammar).filter(g => (g.best || 0) >= GRAMMAR_PASS).length;
  const topics = Object.values(st.phrasal).filter(p => (p.best || 0) >= PHRASAL_PASS).length;
  const groups = Object.values(st.irr).filter(p => (p.best || 0) >= PHRASAL_PASS).length;
  const empty = !st.ltest.length && !topics && !groups && !st.points.length && !known && !rules && !c.finished?.();
  const maxY = 100, W = 320, H = 130;
  if (empty) return <div className="screen">{head}<div className="card stack center" style={{ padding: 28 }}><h2 style={{ fontSize: 24 }}>{tr('Your results will appear here')}</h2><p className="lead">{tr('Finish the first lesson, and you’ll see how you grow.')}</p><button className="btn primary block" onClick={() => go('/home')}>{tr('Go to the lesson')}</button></div></div>;
  const rows: Record<SectionId, [number, number]> = { sounds: [nodes.filter(n => soundDone(st.sounds[n.id])).length, nodes.length], words: [known, 9658], phrasal: [topics, pidx ? Object.values(pidx).flat().length : 32], irregular: [groups, iidx ? Object.values(iidx).flat().length : 23], grammar: [rules, gidx ? Object.values(gidx).flat().length : 161], reading: [stats.texts, lib?.length ?? 500] };
  const work = insights.length > 0 || weak.length > 0 || attention.length > 0;

  return (
    <div className="screen">
      {head}
      <div className="pr-top">
        <div><b>{dayStreak(st.activity)}</b><span>{tr('days in a row')}</span></div>
        <div><b>{c.finished?.() ?? 0}</b><span>{tr('lessons')}</span></div>
        <div><b>{fmtDur(stats.time)}</b><span>{tr('of practice')}</span></div>
      </div>
      <h2 className="section-title">{tr('By section')}</h2>
      <div className="g-list">
        {SECTIONS.map(x => <button key={x.id} className={`g-row sec c-${x.id}`} onClick={() => go(`/${x.id}`)}><Sign id={x.id} /><span className="grow"><b>{x.name}</b><span className="pr-bar"><i style={{ width: `${rows[x.id][0] / rows[x.id][1] * 100}%` }} /></span></span><span className="pr-n">{rows[x.id][0].toLocaleString(LOCALE)} <small>/ {rows[x.id][1].toLocaleString(LOCALE)}</small></span></button>)}
      </div>

      <h2 className="section-title">{tr('Level test')}</h2>
      <div className="g-list"><TestHistory /><TestRow /></div>

      {work && <><h2 className="section-title">{tr('What to work on')}</h2>
      <div className="card">
        {insights.map((x, i) => <div key={i} className="list-row"><span className="grow">{x.text}</span>{x.to && byId[x.to] && <button className="btn small" onClick={() => go(`/sounds/${x.to}`)}>{tr('Practice')}</button>}</div>)}
        {weak.length ? weak.map(w => byId[w.id] && <SoundRow key={w.id} n={byId[w.id]} right={<span className={`pill ${w.score >= 80 ? 'warn' : 'bad'}`}>{w.score}</span>} sub={w.src === 'measured' ? tr('Measured in {0} sounds', w.n) : tr('Average of your practice scores')} />)
          : attention.map(n => <SoundRow key={n.id} n={n} sub={tr('Test not passed yet')} right={<Icon name="next" size={18} />} />)}
      </div></>}

      {improved.length > 0 && <>
        <h2 className="section-title">{tr('Most improved')}</h2>
        <div className="card">{improved.map(x => <SoundRow key={x.id} n={byId[x.id]} sub={tr('Listening and test scores')} right={<span className="pill good">+{x.gain}</span>} />)}</div>
      </>}

      <details className="fold" style={{ marginTop: 18 }}><summary>{tr('Detailed statistics')}</summary>
      <div className="stat-grid">
        <div className="stat"><div className="k">{tr('Average score')}</div><div className="v">{stats.avg ?? '–'}{stats.avg !== null && <small> /100</small>}</div></div>
        <div className="stat"><div className="k">{tr('Sounds mastered')}</div><div className="v">{stats.mastered} <small>/ {nodes.length}</small></div></div>
      </div>
      {lib && stats.texts > 0 && (
        <div className="level-progress" aria-label={tr('Texts read by level')}>
          {LEVELS.map(L => {
            const ids = lib.filter(x => (x.level || 'C1') === L).map(x => x.id);
            const read = ids.filter(id => stats.readIds.has(id)).length;
            return <div key={L}><b>{L}</b><div className="bar"><i style={{ width: `${ids.length ? read / ids.length * 100 : 0}%` }} /></div><span>{read}/{ids.length}</span></div>;
          })}
        </div>
      )}
      <h2 className="section-title">{tr('Score history')}</h2>
      <div className="card chart">
        {stats.series.length < 2 ? <p className="muted small">{tr('Practice on at least two days to see your trend.')}</p> : (
          <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={tr('Average daily pronunciation score')}>
            {[50, 70, 90].map(v => <g key={v}><line x1="26" x2={W} y1={H - v / maxY * (H - 10)} y2={H - v / maxY * (H - 10)} stroke="#E9EDF3" /><text x="0" y={H - v / maxY * (H - 10) + 4} fontSize="10" fill="#9AA4B8">{v}</text></g>)}
            <path d={`M ${stats.series.map((p, i) => `${26 + i / (stats.series.length - 1) * (W - 32)} ${H - p.v / maxY * (H - 10)}`).join(' L ')} L ${W - 6} ${H} L 26 ${H} Z`} fill="var(--accent)" opacity=".08" />
            <polyline fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" points={stats.series.map((p, i) => `${26 + i / (stats.series.length - 1) * (W - 32)},${H - p.v / maxY * (H - 10)}`).join(' ')} />
            {stats.series.map((p, i) => <circle key={i} cx={26 + i / (stats.series.length - 1) * (W - 32)} cy={H - p.v / maxY * (H - 10)} r={i === stats.series.length - 1 ? 4.5 : 2.5} fill="var(--accent)" />)}
            <text x="26" y={H + 14} fontSize="10" fill="#9AA4B8">{stats.series[0].k}</text>
            <text x={W - 6} y={H + 14} fontSize="10" fill="#9AA4B8" textAnchor="end">{stats.series[stats.series.length - 1].k}</text>
          </svg>
        )}
      </div>

      <h2 className="section-title">{tr('Reading practice')}</h2>
      <div className="stat-grid">
        <div className="stat"><div className="k">{tr('Recordings')}</div><div className="v">{stats.attempts}</div></div>
        <div className="stat"><div className="k">{tr('Average reading score')}</div><div className="v">{stats.readAvg ?? '–'}</div></div>
      </div>

      </details>
    </div>
  );
}

function SoundRow({ n, sub, right }: { n: SoundNode; sub: string; right: React.ReactNode }) {
  return (
    <button className="list-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => go(`/sounds/${n.id}`)}>
      <span className="sym-sm ipa" style={{ background: n.color }}>{n.symbol}</span>
      <span className="grow"><b>{n.key}</b><br /><span className="small muted">{sub}</span></span>
      {right}
    </button>
  );
}
