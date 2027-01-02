"""Puts a finished translation into the app: content/<lang>/*.json -> accent-lab/public/data/<lang>/ and accent-lab/src/i18n/<lang>.ts
  build.py <lang>     stops if something is missing or has Russian letters in it"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from work import NAMES, source, done, C, D, LV
lang = sys.argv[1]; bad = []; warn = []; out = {}
idx = done(lang, 'grammar-index')
for n in NAMES:
    s, d = source(n), done(lang, n)
    miss = [k for k in s if not d.get(k)]
    if miss: bad.append(f'{n}: {len(miss)} missing, first: {miss[0][:60]}')
    for k, v in d.items():
        if re.search('[а-яё]', v, re.I) and not re.search('[а-яё]', k, re.I) and v not in ('Русский',): bad.append(f'{n}: Russian letters: {k[:50]} -> {v[:50]}')
        if v != v.strip() or '  ' in v: bad.append(f'{n}: spaces: {k[:50]}')
        if n.startswith(('vocab', 'gloss')) and (v.count('(') != v.count(')') or v.endswith((',', '.'))): warn.append(f'{n}: {k[:40]} -> {v}')
    out[n] = {k: (idx.get(k, d[k]) if n.startswith('grammar-') else d[k]) for k in s if k in d}
print('\n'.join(warn + bad))
if bad: sys.exit(f'{len(bad)} problems, nothing written')
to = os.path.join(D, lang); os.makedirs(to, exist_ok=True)
for n, d in out.items():
    if n != 'ui': json.dump(d, open(os.path.join(to, n + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
q = lambda s: json.dumps(s, ensure_ascii=False)
with open(os.path.join(C, '../accent-lab/src/i18n', lang + '.ts'), 'w', encoding='utf-8') as f:
    f.write(f'// Made by content/i18n/build.py from content/{lang}/ui.json: change the texts there.\n// Phrases of the interface: English -> {lang}. How keys and plurals work: index.ts.\nconst T: Record<string, string> = {{\n')
    f.writelines(f'  {q(k)}: {q(v)},\n' for k, v in out['ui'].items()); f.write('};\nexport default T;\n')
print(lang, sum(map(len, out.values())), 'texts written')
