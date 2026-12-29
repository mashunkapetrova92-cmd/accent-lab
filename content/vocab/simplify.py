"""Puts the simpler definitions of simpler.txt into accent-lab/public/data/vocab/*.json. Run after build_vocab.py."""
import json, os
H = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(H, '../../accent-lab/public/data/vocab/')
new = {}
for l in open(os.path.join(H, 'simpler.txt'), encoding='utf-8'):
    if l.strip() and not l.startswith('#'):
        k, d = l.rstrip('\n').split(' = ', 1); new[k] = d
used = set()
for L in 'A1 A2 B1 B2 C1 C2'.split():
    f = os.path.join(D, L + '.json'); d = json.load(open(f, encoding='utf-8'))
    for x in d:
        k = x['w'] + '|' + x['p']
        if k in new: x['d'] = new[k]; used.add(k)
    json.dump(d, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(used), 'of', len(new), 'definitions replaced', sorted(set(new) - used))
