"""Translating the app into a new language, file by file.
  work.py <lang> list                     what there is to translate and how much is ready
  work.py <lang> dump <name> <from> <to>  source lines (words also show the Russian translation: it says which meaning is meant)
  work.py <lang> put <name> < text        translations in the order of the dump; a line '#25' says that the next line is number 25
Translations are kept in content/<lang>/<name>.json as {English key: translation}."""
import json, os, re, sys
H = os.path.dirname(os.path.abspath(__file__)); C = os.path.join(H, '..'); D = os.path.join(C, '../accent-lab/public/data')
J = lambda *p: json.load(open(os.path.join(*p), encoding='utf-8'))
LV = 'A1 A2 B1 B2 C1 C2'.split()
def ui():
    import subprocess
    js = "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/^[\\s\\S]*?= \\{/,'{').replace(/;\\nexport[\\s\\S]*$/,'');console.log(JSON.stringify(eval('('+s+')')))"
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(C, '../accent-lab/src/i18n/ru.ts')], capture_output=True, text=True, check=True).stdout)
def pairs(folder):
    m = {}
    def two(t):
        if t[0] != t[1] or re.search('[a-z]', t[0]): m.setdefault(t[0], t[1])
    for L in LV:
        for u in J(D, folder, L + '.json'):
            for k in 'tih': two(u[k])
            for r in u['k']: [two(c) for c in r]
            two(u['s']['t'])
            for v in u['v']:
                m[f"{u['id']}|{v['w']}"] = v['ru']
                if v.get('n'): two(v['n'])
    return m
NAMES = ['ui', 'sounds', 'grammar-index'] + ['grammar-' + l for l in LV] + ['phrasal', 'irregular'] + ['vocab-' + l for l in LV] + ['gloss']
def source(n):
    if n == 'ui': return ui()
    if n in ('phrasal', 'irregular'): return pairs(n)
    return J(D, 'ru', n + '.json')
def done(lang, n):
    p = os.path.join(C, lang, n + '.json'); return J(p) if os.path.exists(p) else {}
if __name__ == '__main__':
    lang, cmd = sys.argv[1:3]
    if cmd == 'list':
        for n in NAMES: s, d = source(n), done(lang, n); print(n, len([k for k in s if k in d]), 'of', len(s))
    if cmd == 'dump':
        n, a, b = sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); s = source(n); ru = n.startswith('vocab') or n == 'gloss' or n in ('phrasal', 'irregular')
        for i, (k, v) in enumerate(list(s.items())[a:b], a):
            if i % 25 == 0: print(f'#{i}')
            if n == 'gloss': k, d = k.split('|', 1); print(f'{k} = {v}' + (f' ({d})' if len(sys.argv) > 6 else ''))
            elif n.startswith('vocab') or (ru and re.match(r'[abc][12]-\w+\|', k)): print(k.replace('|', ' ') + '=' + v)
            else: print(k)
    if cmd == 'put':
        n = sys.argv[3]; s = source(n); ks = list(s); d = done(lang, n); i = None; got = 0; start = None; bad = []
        for line in sys.stdin.read().split('\n'):
            m = re.fullmatch(r'#(\d+)', line.strip())
            if m:
                if i is not None and i != int(m[1]): bad.append(f'block #{start}: {i - start} lines instead of {int(m[1]) - start}')
                i = start = int(m[1]); continue
            if not line.strip(): continue
            k, v = ks[i], line.strip(); i += 1; got += 1; d[k] = v
            if sorted(set(re.findall(r'\{\d', k))) != sorted(set(re.findall(r'\{\d', v))): bad.append(f'{i - 1} arguments: {k[:50]} -> {v[:50]}')
            if n.startswith('grammar') or n in ('sounds', 'phrasal', 'irregular'):
                if k.count('*') % 2 != v.count('*') % 2: bad.append(f'{i - 1} stars: {k[:60]} -> {v[:60]}')
                if re.findall(r'\d+', k) != re.findall(r'\d+', v) and not re.match(r'[abc][12]-', k): bad.append(f'{i - 1} numbers: {k[:60]} -> {v[:60]}')
        os.makedirs(os.path.join(C, lang), exist_ok=True)
        json.dump({k: d[k] for k in ks if k in d}, open(os.path.join(C, lang, n + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        print(n, got, 'lines, up to', i, '| ready', len([k for k in ks if k in d]), 'of', len(ks)); print('\n'.join(bad))
