"""Builds the course: accent-lab/public/data/course.json.
One lesson = a text, ten words taken from that text, and one grammar rule. The sound of a lesson is chosen in the app.
Levels have as many lessons as grammar topics. Needs: pip install spacy + en_core_web_sm."""
import collections, json, os, re
import spacy
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(H, '../../accent-lab/public/data/')
J = lambda *p: json.load(open(os.path.join(D, *p), encoding='utf-8'))
LV = 'A1 A2 B1 B2 C1 C2'.split()
POS = {'NOUN': 'n', 'VERB': 'v', 'ADJ': 'adj', 'ADV': 'adv', 'NUM': 'num'}
# too small or too odd to be learned as a word of a lesson
SKIP = set('be have do am is are was were not no yes more most very too so then now here there just also even only still one a.m. p.m.'.split())
# checked by hand: the parser was wrong or the word has another meaning in this text. (word, tagged as) -> right tag or None
FIX = {('stress', 'v'): ('stressed', 'adj'), ('graduate', 'n'): ('graduate', 'v'), ('release', 'n'): None, ('bear', 'v'): None, ('sense', 'v'): ('sense', 'n')}
FIX_IN = {('b1', 'drive', 'v'): None, ('a2', 'sound', 'v'): ('sound', 'n')}
nlp = spacy.load('en_core_web_sm')
vocab = {l: {(x['w'].lower(), x['p']): x for x in J('vocab', l + '.json')} for l in LV}
stories, grammar = J('stories', 'index.json'), J('grammar', 'index.json')
low = {l: set().union(*[{w for w, _ in vocab[m]} for m in LV[:i]]) if i else set() for i, l in enumerate(LV)}
used, out = set(), {}
for li, l in enumerate(LV):
    ss, gs = [s for s in stories if s.get('level') == l], grammar[l]
    out[l] = []
    for s, g in zip(ss, gs):
        st = J('stories', s['id'] + '.json')
        text = ' '.join((t.get('pre') or '') + t['d'] + (t.get('post') or '') for p in st['paragraphs'] for x in p['sents'] for t in x['toks'])
        seen = collections.OrderedDict()
        for t in nlp(text):
            p = POS.get(t.pos_)
            if not p or t.lemma_.lower() in SKIP or t.ent_type_ in ('PERSON', 'GPE'): continue
            k = (t.lemma_.lower(), p); k = FIX.get(k, k); k = k and FIX_IN.get((l.lower(), *k), k)
            if k: seen[k] = seen.get(k, 0) + 1
        pick = []
        # words of this level first, then of the neighbor levels
        for m in [l] + [LV[i] for i in (li + 1, li - 1, li + 2, li - 2) if 0 <= i < 6]:
            c = [k for k in seen if k in vocab[m] and k[0] not in used and (m != l or k[0] not in low[l])]
            c.sort(key=lambda k: (k[1] == 'num', k[1] == 'adv', 'c' not in vocab[m][k], -seen[k]))
            for k in c:
                if len(pick) < 10 and k[0] not in [q[1][0] for q in pick]: pick.append((m, k))
            if len(pick) >= 10: break
        order = list(seen); pick.sort(key=lambda q: order.index(q[1]))
        used |= {q[1][0] for q in pick}
        out[l].append({'r': s['id'], 't': s['title'], 'g': g['id'], 'w': [f"{m}|{vocab[m][k]['w']}|{k[1]}" for m, k in pick]})
json.dump(out, open(os.path.join(D, 'course.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for l in LV:
    print(l, len(out[l]), 'lessons; words', collections.Counter(len(x['w']) for x in out[l]), 'own level %.0f%%' % (100 * sum(w.startswith(l) for x in out[l] for w in x['w']) / sum(len(x['w']) for x in out[l])))
