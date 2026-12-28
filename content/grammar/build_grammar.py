import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../accent-lab/public/data/grammar')
err = []
RU = {}   # A1 and A2 keep both languages in one file: English ~~ Русский
def two(s, ctx=''):
    if ' ~~ ' not in s: return s
    a, b = [x.strip() for x in s.split(' ~~ ')]
    if a.count('*') != b.count('*') and (b.count('*') % 2): err.append(f'{ctx}: odd stars in Russian: {b[:80]}')
    if RU.setdefault(a, b) != b: err.append(f'{ctx}: two translations of "{a[:60]}": {RU[a][:60]} / {b[:60]}')
    return a
def split_why(s, ctx):
    if ' :: ' not in s: err.append(f'{ctx}: no explanation: {s[:70]}'); return s, ''
    a, b = s.rsplit(' :: ', 1); return a.strip(), two(b, ctx).strip().replace('*', '')
def opts(parts, ctx):
    right = [p[1:].strip() for p in parts if p.startswith('*')]; wrong = [p.strip() for p in parts if not p.startswith('*')]
    if len(right) != 1: err.append(f'{ctx}: {len(right)} right answers: {parts}')
    if len(set(right + wrong)) != len(parts) or len(wrong) < 2: err.append(f'{ctx}: options repeat or are too few: {parts}')
    return (right + wrong)   # the first one is right; the app shuffles them
def choose(line, ctx):
    body, why = split_why(line, ctx); p = [x.strip() for x in body.split(' | ')]
    q, o = re.sub(r'___ ([.,?!])', r'___\1', p[0]), opts(p[1:], ctx)
    gaps = q.count('___')
    if gaps < 1: err.append(f'{ctx}: no gap: {q}')
    if gaps > 1 and any(x.count(' … ') != gaps - 1 for x in o): err.append(f'{ctx}: options do not fill {gaps} gaps: {q}')
    return dict(q=q, o=o, w=why)
def stars(s, ctx):
    if s.count('*') % 2: err.append(f'{ctx}: odd number of stars: {s[:90]}')
    return s
index = {}; total = 0; ids = set()
os.makedirs(OUT, exist_ok=True)
for L in ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']:
    RU.clear(); topics = []; T = None; P = None; mode = ''
    for n, raw in enumerate(open(os.path.join(HERE, L + '.txt'), encoding='utf-8'), 1):
        s = raw.strip(); ctx = f'{L}:{n}'
        if not s: continue
        if s.startswith('==='):
            i, t, k, g = [two(x.strip(), ctx) for x in s[3:].split('|')]
            if i in ids: err.append(f'{ctx}: id repeats {i}')
            if t in RU: RU[t[0].upper() + t[1:]] = RU.pop(t)[0].upper() + (raw.split('|')[1].split(' ~~ ')[1].strip()[1:])
            ids.add(i); T = dict(id=i, t=t[0].upper() + t[1:], k=k, g=g, i='', p=[], x=[], d=None); topics.append(T); mode = 'rule'; continue
        if mode == 'rule':
            if s.startswith('> '): T['i'] = two(s[2:], ctx)
            elif s.startswith('# '): P = dict(h=two(s[2:], ctx), b=[], q=None); T['p'].append(P)
            elif s == '%': mode = 'x'
            elif s.startswith('|'):
                row = [stars(two(c.strip(), ctx), ctx) for c in s[1:].removesuffix('|').split('|')]
                if P['b'] and P['b'][-1]['k'] == 't':
                    if len(row) != len(P['b'][-1]['r'][0]): err.append(f'{ctx}: table row has {len(row)} cells: {s}')
                    P['b'][-1]['r'].append(row)
                else: P['b'].append(dict(k='t', r=[row]))
            elif s.startswith('+ '):
                e = stars(two(s[2:], ctx), ctx)
                if P['b'] and P['b'][-1]['k'] == 'e': P['b'][-1]['e'].append(e)
                else: P['b'].append(dict(k='e', e=[e]))
            elif s.startswith('! '):
                a, b = s[2:].split(' >> '); P['b'].append(dict(k='x', a=a.strip(), z=b.strip()))
            elif s.startswith('? ') or s.startswith('?- '):
                P['q'] = choose(s.split(' ', 1)[1], ctx)
                if s.startswith('?-'): P['q']['n'] = 1
            else: P['b'].append(dict(k='p', t=stars(two(s, ctx), ctx)))
            continue
        kind, rest = s.split(' ', 1)
        if kind in ('c', 'c-'):
            x = choose(rest, ctx); x['k'] = 'c'
            if kind == 'c-': x['n'] = 1
        elif kind == 't':
            body, why = split_why(rest, ctx); q, a = body.rsplit(' = ', 1)
            if q.count('___') != 1: err.append(f'{ctx}: type item needs one gap: {q}')
            x = dict(k='t', q=re.sub(r'___ ([.,?!])', r'___\1', q.strip()), a=[y.strip() for y in a.split(' ; ')], w=why)
        elif kind == 'f':
            body, why = split_why(rest, ctx); m = re.findall(r'\{([^{}>]+)>([^{}]*)\}', body)
            if len(m) != 1 or m[0][0] == m[0][1]: err.append(f'{ctx}: needs exactly one mistake: {body}'); continue
            a, z = re.split(r'\{[^{}]+\}', body); x = dict(k='f', a=a, b=m[0][0], c=m[0][1], z=z, w=why)
        elif kind == 'o':
            body, why = split_why(rest, ctx); alts = [y.strip() for y in body.split(' = ')]
            key = lambda y: sorted(re.sub(r'[.,?!]', '', y).lower().split())
            for y in alts[1:]:
                if key(y) != key(alts[0]): err.append(f'{ctx}: alternative uses other words: {y}')
            if not (4 if L[0] == 'A' else 5) <= len(alts[0].split()) <= 13: err.append(f'{ctx}: {len(alts[0].split())} tiles: {alts[0]}')
            x = dict(k='o', a=alts, w=why)
        elif kind == 's':
            bs = []
            for part in rest.split(' || '):
                h, its = part.split(': ', 1); bs.append(dict(h=two(h.strip(), ctx), i=[y.strip() for y in its.split(';')]))
            x = dict(k='s', b=bs)
        elif kind == 'd':
            en, _, ru = rest.partition(' ~~ '); t, sit = re.split(r'(?<=[.?!]) ', en, maxsplit=1)
            if ru: rt, rs = re.split(r'(?<=[.?!]) ', ru, maxsplit=1); two(f"{t.rstrip('.')} ~~ {rt.rstrip('.')}", ctx); two(f'{sit} ~~ {rs}', ctx)
            T['d'] = dict(t=t.rstrip('.'), s=sit, l=[]); continue
        elif kind == '-':
            body, why = split_why(rest, ctx); p = [y.strip() for y in body.split(' | ')]
            T['d']['l'].append(dict(a=p[0], o=opts(p[1:], ctx), w=why)); continue
        else: err.append(f'{ctx}: unknown line {s[:60]}'); continue
        T['x'].append(x)
    for T in topics:
        if len(T['p']) < 3 or any(not p['q'] for p in T['p']): err.append(f"{T['id']}: points {[bool(p['q']) for p in T['p']]}")
        if len(T['x']) < 10: err.append(f"{T['id']}: only {len(T['x'])} exercises")
        if not T['d'] or len(T['d']['l']) < 3: err.append(f"{T['id']}: scene")
    json.dump(topics, open(os.path.join(OUT, L + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if RU: json.dump(RU, open(os.path.join(HERE, '../ru', f'grammar-{L}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    index[L] = [dict(id=T['id'], t=T['t'], k=T['k'], g=T['g']) for T in topics]
    c = sum(len(T['x']) + len(T['p']) + len(T['d']['l'] if T['d'] else []) for T in topics); total += c
    print(L, len(topics), 'topics,', c, 'questions')
json.dump(index, open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('total questions', total); print(len(err), 'problems'); print('\n'.join(err))
sys.exit(1 if err else 0)
