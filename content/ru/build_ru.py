"""Russian explanations: checks that nothing is missing and writes accent-lab/public/data/ru/*.json."""
import json, os, re, sys
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(H, '../../accent-lab/public/data/'); O = os.path.join(D, 'ru')
J = lambda *p: json.load(open(os.path.join(*p), encoding='utf-8'))
os.makedirs(O, exist_ok=True); bad = []
def save(name, m): json.dump(m, open(os.path.join(O, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(name, len(m))
cyr = lambda s: re.search('[а-яё]', s, re.I)
# sounds
ru = J(H, 'sounds.json'); m = {}
def put(m, ru, s, ctx, need=True):
    if s in ru:
        if ru[s] != s: m[s] = ru[s]
    elif need and re.search('[A-Za-z]{2}', s) and not re.fullmatch('[a-z]+', s): bad.append(f'{ctx}: {s[:90]}')
s = J(D, 'sounds.json')
for x in s['sections']: put(m, ru, x['title'], x['id']); put(m, ru, x['blurb'], x['id'])
for n in s['nodes']:
    for k in 'name category tongue lips jaw voicing airflow feel note contrast'.split(): put(m, ru, n[k], n['id'])
save('sounds', m)
# grammar
ru = {}
for f in 'hints B1 B2 C1 C2'.split(): ru.update({k.replace('\u2028', ''): v for k, v in J(H, f'grammar-{f}.json').items()})
ru.update({k.replace('*', ''): v.replace('*', '') for k, v in list(ru.items()) if k.replace('*', '') not in ru})
# words with another meaning on some level
LV = {'C1|Direct': 'Прямо', 'C2|Direct': 'Прямо'}
for L in 'B1 B2 C1 C2'.split():
    m = {}; ru.update({k.split('|', 1)[1]: v for k, v in LV.items() if k.startswith(L + '|')})
    for t in J(D, 'grammar', L + '.json'):
        p = lambda s, need=True: put(m, ru, s, t['id'], need)
        p(t['t']); p(t['g']); p(t['i']); p(t['k'], False)
        for q in t['p']:
            p(q['h']); p(q['q']['w'])
            for b in q['b']:
                if b['k'] == 'p': p(b['t'])
                if b['k'] == 't': [p(c, False) for r in b['r'] for c in r]
                if b['k'] == 'e': [p(c, False) for c in b['e']]
        for x in t['x']:
            if x['k'] == 's': [p(b['h']) for b in x['b']]
            else: p(x['w'])
            if x['k'] == 't':
                for h in re.findall(r'\([^)]*\)', x['q']): p(h, False)
                for h in re.findall(r' ((?:Use|Choose|Add) [^.]*\.)(?= |$)', x['q']): p(h)
        p(t['d']['t']); p(t['d']['s']); [p(l['w']) for l in t['d']['l']]
    save('grammar-' + L, m)
m = {}
for L, ts in J(D, 'grammar', 'index.json').items():
    for t in ts: [put(m, ru, t[k], t['id'], k != 'k') for k in 'tkg']
save('grammar-index', m)
print(len(bad), 'missing'); print('\n'.join(bad)); sys.exit(1 if bad else 0)
