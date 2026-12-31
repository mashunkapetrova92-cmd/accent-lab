"""Hard and rare words of the reading texts: writes story.gloss (word -> meaning) into public/data/stories/*.json and the translations into public/data/ru/gloss.json.
See README.md. Needs the packages spacy (en_core_web_sm) and wordfreq."""
import json, glob, collections, re, os, sys
from wordfreq import zipf_frequency as z
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(H, '../../accent-lab/public/data/')
LV = 'A1 A2 B1 B2 C1 C2'.split(); N = {l: i for i, l in enumerate(LV)}
POS = {'NOUN': 'n', 'VERB': 'v', 'ADJ': 'adj', 'ADV': 'adv', 'PROPN': 'propn', 'AUX': 'v', 'ADP': 'prep', 'SCONJ': 'conj', 'CCONJ': 'conj', 'PRON': 'pron', 'DET': 'det', 'NUM': 'num', 'INTJ': 'interj', 'PART': 'particle'}

# ---------- the dictionary of the app ----------
voc, ru = collections.defaultdict(dict), {}
for l in LV:
    ru[l] = json.load(open(D + f'ru/vocab-{l}.json'))
    for x in json.load(open(D + f'vocab/{l}.json')): voc[x['w'].lower()].setdefault(x['p'], (l, x))
def forms(w, lem):
    w = w.lower().replace('’', "'"); c = [w] + ([lem] if lem != w else [])
    for a, b in (('ies', 'y'), ('es', ''), ('s', ''), ('ied', 'y'), ('ed', 'e'), ('ed', ''), ('ing', ''), ('ing', 'e'), ('est', ''), ('er', ''), ('ier', 'y'), ('iest', 'y')):
        if w.endswith(a) and len(w) - len(a) > 2: c.append(w[:-len(a)] + b)
    for s in ('ed', 'ing'):
        if w.endswith(s) and len(w) > 6 and w[-len(s) - 1] == w[-len(s) - 2]: c.append(w[:-len(s) - 1])
    return list(dict.fromkeys(c))
def find(w, lem, pos):
    p, first = {'propn': 'n'}.get(pos, pos), None
    for c in forms(w, lem):
        if c in voc:
            if p in voc[c]: return c, p, voc[c][p][0], True
            first = first or c
    if first: q, (l, _) = min(voc[first].items(), key=lambda q: N[q[1][0]]); return first, q, l, False

# ---------- hand-made meanings ----------
skip, senses, own, names = set(), collections.defaultdict(list), collections.defaultdict(list), set()
for f in sorted(glob.glob(os.path.join(H, 'senses-*.txt'))):
    for n, l in enumerate(open(f, encoding='utf-8'), 1):
        l = l.strip()
        if not l or l[0] == '#': continue
        if l.startswith('skip:'): skip |= {x.strip() for x in l[5:].split(',')}; continue
        if l.startswith('names:'): names |= {x.strip() for x in l[6:].split(',')}; continue
        h, t = l.split(' > ', 1); m = re.match(r'^(\S+(?: \S+)*?\|\S+)(?: @(.*))?$', h); v = None if t == '-' else t.split('|')
        assert m and (v is None or len(v) == 5), (f, n, l)
        senses[m[1]].append((re.compile(m[2]) if m[2] else None, v))
for f in sorted(glob.glob(os.path.join(H, 'words-*.txt'))):
    for n, l in enumerate(open(f, encoding='utf-8'), 1):
        v = l.strip().split('|')
        if len(v) != 5: assert not l.strip(), (f, n, l); continue
        ws, _, title = v[0].partition('='); ws = ws.split(',')  # "upside=upside down": the text has "upside", the meaning is of the whole phrase
        for w in ws: own[w].append([title or ws[0], *v[1:]])
def pick(w, pos, nxt=''): xs = own.get(f'{w} {nxt}') or own.get(w); return xs and next((x for x in xs if x[1] == {'propn': 'n'}.get(pos, pos)), xs[0])

ctx = lambda t, a, b, n=60: t[max(0, a - n):a] + '[' + t[a:b] + ']' + t[b:b + n]
def meaning(tok, text, a, b, words, level, nxt=''):
    """[word, part of speech, Russian, English, example] or None when the word needs no explanation"""
    d = tok['d'].replace('’', "'"); low = re.sub(r"'s?$", '', d.lower())
    t, lem, pos = words[0]
    if '-' in d and len(words) > 1:
        x = own.get(low)
        if x: return x[0]
        if low not in voc: return None
        t = lem = low; pos = 'adj' if 'adj' in voc[low] else 'n'
    elif low not in own and not re.search('[a-z]', t.lower()): return None
    if pos == 'propn' and tok['i'] > 0 and d[0].isupper() and low not in names and a > 0 and text[a - 2:a - 1] not in '.!?"': return None
    r = find(t, lem, pos)
    if r:
        w, p, l, same = r; key = f'{w}|{p}'
        if N[l] > N[level] or N[l] == N[level] and z(w, 'en') < (3.3 if N[l] > 2 else 3.0):
            c = ctx(text, a, b)
            for rx, v in senses.get(key, []):
                if rx is None or rx.search(c): return v
            if key in skip: return None
            if not same and pick(low, pos): return pick(low, pos)
            x = voc[w][p][1]; return [x['w'], p, ru[l].get(f"{x['w']}|{p}", ''), x['d'], x['e']]
        return None if same else pick(low, pos)
    return pick(low, pos, nxt) or pick(lem, pos)

def extra(ST, RU, IPA):
    """every meaning gets the key under which the word is learned: LEVEL|word|pos for the dictionary, +|word|pos for the words and senses that only the texts have; those are written to vocab/texts.json"""
    sys.path.insert(0, os.path.join(H, '../phrasal')); from build_phrasal import word_ipa, bare
    wm = json.load(open(D + 'words.json')); X, keys, miss = {}, {}, []
    def ipa1(w):
        x = next((q[1]['i'].strip('/') for q in voc.get(w.lower(), {}).values() if q[1].get('i')), None) or IPA.get(w.lower()) or bare(word_ipa(w.lower()))
        if not x: miss.append(w)
        return reading(x or '', 'adj')
    for _, s in ST:
        for g in s['gloss']:
            l, x = voc.get(g['w'].lower(), {}).get(g['p'], (None, None))
            if x and x['d'] == g['d']: g['k'] = f"{l}|{x['w']}|{g['p']}"; continue
            m = (g['w'], g['d'])
            if m not in keys:
                k = f"+|{g['w']}|{g['p']}"; n = 2
                while k in X: k = f"+|{g['w']}|{g['p']}|{n}"; n += 1
                keys[m] = k; c = None
                same = [q[1] for q in voc.get(g['w'].lower(), {}).values()]; pos = [x] if x else []
                i = IPAS.get(k) or next((q['i'].strip('/') for q in pos + same if q.get('i')), None) or ' '.join(ipa1(w) for w in re.split(r'[ -]', g['w']))
                two = '·' in i and ' ' not in g['w'] and '-' not in g['w'] or k in IPAS and k in ('+|bow|n', '+|excuse me|phrase', '+|coordinate|v'); i = reading(i, g['p'])  # two readings: the recording may be of the other one
                if not two: c = next((q['c'] for q in pos + same if q.get('c')), None) or wm.get(g['w'].lower())
                X[k] = {'k': k, 'l': s['level'], 'w': g['w'], 'p': g['p'], 'i': f'/{i}/', 'd': g['d'], 'e': g['e'], **({'c': c} if c else {})}
            g['k'] = keys[m]
            if N[s['level']] < N[X[g['k']]['l']]: X[g['k']]['l'] = s['level']
    clips(X)
    json.dump(sorted(X.values(), key=lambda x: x['k']), open(D + 'vocab/texts.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(X), 'words only in the texts, without a recording', sum('c' not in x for x in X.values()), 'no transcription', miss)
def clips(X):
    """recordings of the words that have none (audio/t): made with --audio, later runs find them in clips.json"""
    import asyncio, hashlib, subprocess, numpy as np, build_phrasal as B
    need = sorted((x for x in X.values() if 'c' not in x), key=lambda x: x['k']); P = os.path.join(H, 'clips.json'); old = json.load(open(P)) if os.path.exists(P) else {}
    if '--audio' in sys.argv:
        jobs = [(SAY.get(x['k'], x['w']) + '.', B.WORD, r) for x in need for r in ('-5%', '-35%')]; B.jobs = lambda: jobs; asyncio.run(B.record())
        out = os.path.join(D, '../audio/t'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
        SR = B.SR; old = {}; dur = {k: v for k, v in json.load(open(D + 'audio.json')).items() if not k.startswith('t/')}; gap = lambda s: np.zeros(int(s * SR), np.float32)
        def dec(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout, dtype=np.int16).astype(np.float32)
        def trim(x):
            w = SR // 100; n = len(x) // w; r = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(axis=1) + 1e-9); i = np.where(r > 32768 * 10 ** -2.5)[0]
            y = x[max(0, i[0] * w - int(.07 * SR)):min(len(x), (i[-1] + 1) * w + int(.14 * SR))].copy(); f = SR // 250; y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return y
        for n in range(0, len(need), 50):
            t, parts, at = .3, [gap(.3)], {}
            for x in need[n:n + 50]:
                at[x['k']] = []
                for r in ('-5%', '-35%'):
                    y = trim(dec(B.path(SAY.get(x['k'], x['w']) + '.', B.WORD, r))); at[x['k']] += [round(t, 2), round(t + len(y) / SR, 2)]; parts += [y, gap(.35)]; t += len(y) / SR + .35
            a = np.concatenate(parts); tmp = os.path.join(out, 'tmp.mp3')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '64k', tmp], input=np.clip(a, -32767, 32767).astype(np.int16).tobytes(), check=True)
            rel = f"t/{n // 50:02d}-{hashlib.sha1(open(tmp, 'rb').read()).hexdigest()[:8]}.mp3"; os.replace(tmp, os.path.join(D, '../audio', rel)); dur[rel] = round(len(a) / SR, 4)
            for k, (a0, a1, b0, b1) in at.items(): old[k] = [rel, a0, a1, rel, b0, b1]
        json.dump(old, open(P, 'w'), ensure_ascii=False); json.dump(dur, open(D + 'audio.json', 'w'), separators=(',', ':'))
        p = D + 'files.json'; fl = json.load(open(p)); fl['files'] = sorted([x for x in fl['files'] if not x[0].startswith('audio/t/')] + [['audio/t/' + f, os.path.getsize(os.path.join(out, f))] for f in os.listdir(out)]); json.dump(fl, open(p, 'w'))
    for x in need:
        if x['k'] in old: x['c'] = old[x['k']]
SAY = {'+|close-knit|adj': 'cloce knit', '+|bow|n': 'beau', '+|excuse me|phrase': 'excuse me', '+|mise en place|phrase': 'meez on plahss'}
# transcriptions of words with two readings, where the dictionary has the other one
IPAS = {k: v for k, v in (x.split(' = ') for x in '''+|bow|n = boʊ
+|excuse me|phrase = ɪkˈskjuz mi
+|mise en place|phrase = ˌmiz ɑn ˈplɑs
+|coordinate|v = koʊˈɔrdəˌneɪt
+|timekeeper|n = ˈtaɪmˌkipɚ
+|daguerreotype|n = dəˈɡɛrəˌtaɪp
+|watchtower|n = ˈwɑtʃˌtaʊɚ
+|boneshaker|n = ˈboʊnˌʃeɪkɚ
+|streetlight|n = ˈstritˌlaɪt
+|footrest|n = ˈfʊtˌrɛst
+|microplastic|n = ˌmaɪkroʊˈplæstɪk
+|microbead|n = ˈmaɪkroʊˌbid
+|contrail|n = ˈkɑnˌtreɪl
+|decomposer|n = ˌdikəmˈpoʊzɚ
+|cryptocurrency|n = ˈkrɪptoʊˌkɝənsi
+|cartouche|n = kɑrˈtuʃ
+|roboticist|n = roʊˈbɑɾəsɪst
+|multitasker|n = ˈmʌltiˌtæskɚ
+|heatwave|n = ˈhitˌweɪv
+|meringue|n = məˈræŋ
+|frigatebird|n = ˈfrɪɡətˌbɝd
+|compatibilist|n = kəmˈpæɾəbəlɪst
+|lodger|n = ˈlɑdʒɚ
+|neurotransmitter|n = ˌnʊroʊˈtrænzˌmɪɾɚ
+|passkey|n = ˈpæsˌki
+|refold|v = ˌriˈfoʊld
+|router|n = ˈraʊɾɚ
+|single-use|adj = ˌsɪŋɡəl ˈjus
+|close-knit|adj = ˌkloʊs ˈnɪt
+|misuse|v = ˌmɪsˈjuz'''.split('\n'))}
LABEL = {'n': 'noun', 'v': 'verb', 'adj': 'adj'}
def reading(i, p):
    """'/a/ (noun) · /b/ (verb)' -> the one of this part of speech"""
    if '·' not in i: return i
    m = re.search(r'/?([^/]+)/ \(' + LABEL.get(p, '-'), i); return (m or re.search(r'/?([^/]+)/', i))[1]

def main():
    import spacy
    nlp = spacy.load('en_core_web_sm'); RU, stat, rest, uses = {}, collections.Counter(), collections.Counter(), collections.defaultdict(list)
    ST, IPA = [], {}
    for f in sorted(glob.glob(D + 'stories/*.json')):
        if f.endswith('index.json'): continue
        s = json.load(open(f)); G = {}
        for st in (st for p in s['paragraphs'] for st in p['sents']):
            t, sp = '', []
            for k in st['toks']: t += k.get('pre', ''); a = len(t); t += k['d']; sp.append((a, len(t), k)); t += k.get('post', '') + ' '
            doc = nlp(t)
            for a, b, k in sp:
                ws = [(w.text, w.lemma_.lower(), POS.get(w.pos_, w.pos_)) for w in doc if a <= w.idx < b and not w.is_punct]
                if not ws: continue
                m = meaning(k, t, a, b, ws, s['level'], (re.match(r'\s*([a-z]+)', t[b:]) or ['', ''])[1].rstrip('s'))
                if not m:
                    if not find(*ws[0]): rest[k['d'].lower()] += 1
                    continue
                w, p, r, d, e = m; key = f'{w}|{d}'
                g = G.setdefault(key, {'i': [], 'w': w, 'p': p, 'd': d, 'e': e}); g['i'].append(k['i']); RU[key] = r; stat[s['level']] += 1; uses[w, p, r, d].append((s['id'], ctx(t, a, b, 40)))
                if not r: print('no Russian', key)
        s['gloss'] = list(G.values()); ST.append((f, s))
        for w, i in s['ipa'].items(): IPA.setdefault(w, i.strip('/'))
    extra(ST, RU, IPA)
    for f, s in ST: json.dump(s, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(dict(sorted(RU.items())), open(D + 'ru/gloss.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    p = D + 'files.json'; fl = json.load(open(p)); size = lambda f: os.path.getsize(D + f[5:])
    fl['files'] = [[f, size(f) if f.startswith('data/stories/') else n] for f, n in fl['files']]; json.dump(fl, open(p, 'w'))
    print(len(RU), 'meanings', dict(stat)); return rest, uses
if __name__ == '__main__':
    rest, uses = main()
    if '--list' in sys.argv: json.dump([rest, [[*k, v] for k, v in uses.items()]], open('/tmp/gloss.json', 'w'), ensure_ascii=False)
