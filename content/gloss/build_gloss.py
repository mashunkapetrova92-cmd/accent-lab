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
        ws = v[0].split(',')
        for w in ws: own[w].append([ws[0], *v[1:]])
def pick(w, pos): xs = own.get(w); return xs and next((x for x in xs if x[1] == {'propn': 'n'}.get(pos, pos)), xs[0])

ctx = lambda t, a, b, n=60: t[max(0, a - n):a] + '[' + t[a:b] + ']' + t[b:b + n]
def meaning(tok, text, a, b, words, level):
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
    return pick(low, pos) or pick(lem, pos)

def main():
    import spacy
    nlp = spacy.load('en_core_web_sm'); RU, stat, rest, uses = {}, collections.Counter(), collections.Counter(), collections.defaultdict(list)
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
                m = meaning(k, t, a, b, ws, s['level'])
                if not m:
                    if not find(*ws[0]): rest[k['d'].lower()] += 1
                    continue
                w, p, r, d, e = m; key = f'{w}|{d}'
                g = G.setdefault(key, {'i': [], 'w': w, 'p': p, 'd': d, 'e': e}); g['i'].append(k['i']); RU[key] = r; stat[s['level']] += 1; uses[w, p, r, d].append((s['id'], ctx(t, a, b, 40)))
                if not r: print('no Russian', key)
        s['gloss'] = list(G.values())
        json.dump(s, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(dict(sorted(RU.items())), open(D + 'ru/gloss.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    p = D + 'files.json'; fl = json.load(open(p)); size = lambda f: os.path.getsize(D + f[5:])
    fl['files'] = [[f, size(f) if f.startswith('data/stories/') else n] for f, n in fl['files']]; json.dump(fl, open(p, 'w'))
    print(len(RU), 'meanings', dict(stat)); return rest, uses
if __name__ == '__main__':
    rest, uses = main()
    if '--list' in sys.argv: json.dump([rest, [[*k, v] for k, v in uses.items()]], open('/tmp/gloss.json', 'w'), ensure_ascii=False)
