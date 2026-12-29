"""Builds the Irregular verbs section: public/data/irregular/<LEVEL>.json + index.json, and with --audio the recordings (audio/i).
Format of <LEVEL>.txt: see README.md. Uses the voice, cache and helpers of ../phrasal/build_phrasal.py."""
import asyncio, hashlib, json, os, re, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(H, '../phrasal'))
import build_phrasal as B
from build_phrasal import two, plain, word_ipa, bare, PUB, SR, WORD, MAIN, LV
bad = []
lst = lambda s: [x.strip() for x in s.split(' / ')]
def parse(l):
    units, u = [], None
    for n, s in enumerate(open(os.path.join(H, l + '.txt'), encoding='utf-8'), 1):
        s = s.rstrip('\n'); at = f'{l}:{n}'
        if not s.strip(): continue
        if s.startswith('=== '): i, t = s[4:].split(' | '); u = {'id': i, 't': two(t), 'v': []}; units.append(u)
        elif s.startswith('> '): u['i'] = two(s[2:])
        elif s.startswith('# '): u['h'] = two(s[2:]); u['k'] = []
        elif s.startswith('|'): u['k'].append([two(c) for c in s.strip('| ').split(' | ')])
        elif s.startswith('~ '): u['s'] = {'t': two(s[2:])}
        elif 's' in u: u['s']['x'] = s
        else:
            f = [x.strip() for x in s.split(' | ')]
            if len(f) not in (8, 9): bad.append(f'{at} fields {len(f)}'); continue
            v = {'w': f[0], 'p': f[1], 'pp': f[2], 'd': f[4], 'ru': f[5], 'e': f[6:8]}
            if f[3] != '-': v['x'] = [x.strip() for x in f[3].split(',')]  # also correct: never offered as a mistake
            if len(f) == 9: v['n'] = two(f[8])
            for e, ok in ((f[6], lst(f[1])), (f[7], [f[2]])):
                m = re.findall(r'\*([^*]+)\*', e)
                if len(m) != 1 or m[0] not in ok: bad.append(f'{at} example: {e}')
            u['v'].append(v)
    for u in units:
        left = {v['w']: v for v in u['v']}; u['s']['a'] = []
        if len(left) != 8: bad.append(f"{u['id']}: {len(left)} verbs")
        for g in re.findall(r'\{([^}]+)\}', u['s']['x']):
            m = [w for w, v in left.items() if g.lower() in lst(v['p']) + [v['pp']]]
            if len(m) != 1: bad.append(f"{u['id']} gap {g}: {m}")
            else: u['s']['a'].append(m[0]); del left[m[0]]
        if left: bad.append(f"{u['id']} not in the story: {list(left)}")
        if {len(r) for r in u['k']} != {len(u['k'][0])}: bad.append(f"{u['id']} uneven table")
    return units
DATA = {l: parse(l) for l in LV}
allv = [v['w'] for l in LV for u in DATA[l] for v in u['v']]
bad += [f'twice: {w}' for w in set(allv) if allv.count(w) > 1]

# ---------- transcriptions; words that the dictionary lacks or reads the other way ----------
P = {'wind': 'waɪnd', 'wound': 'waʊnd', 'unwind': 'ʌnˈwaɪnd', 'unwound': 'ʌnˈwaʊnd', 'tear': 'tɛr', 'dove': 'doʊv', 'shone': 'ʃoʊn', 'sow': 'soʊ', 'lead': 'lid', 'smote': 'smoʊt', 'smite': 'smaɪt', 'smitten': 'ˈsmɪtən',
  'shorn': 'ʃɔrn', 'strewn': 'strun', 'strew': 'stru', 'strewed': 'strud', 'hew': 'hju', 'hewed': 'hjud', 'hewn': 'hjun', 'besought': 'bɪˈsɔt', 'beseech': 'bɪˈsitʃ', 'forwent': 'fɔrˈwɛnt', 'forgone': 'fɔrˈɡɔn', 'forgo': 'fɔrˈɡoʊ', 'mown': 'moʊn', 'sown': 'soʊn', 'sowed': 'soʊd',
  'trod': 'trɑd', 'trodden': 'ˈtrɑdən', 'tread': 'trɛd', 'stridden': 'ˈstrɪdən', 'striven': 'ˈstrɪvən', 'strove': 'stroʊv', 'slew': 'slu', 'slain': 'sleɪn', 'begot': 'bɪˈɡɑt', 'begotten': 'bɪˈɡɑtən', 'beget': 'bɪˈɡɛt', 'forsook': 'fɔrˈsʊk', 'forsaken': 'fɔrˈseɪkən', 'partook': 'pɑrˈtʊk', 'partaken': 'pɑrˈteɪkən',
  'befell': 'bɪˈfɛl', 'befallen': 'bɪˈfɔlən', 'befall': 'bɪˈfɔl', 'slunk': 'slʌŋk', 'slink': 'slɪŋk', 'overhung': 'ˌoʊvərˈhʌŋ', 'overhang': 'ˌoʊvərˈhæŋ', 'overrode': 'ˌoʊvərˈroʊd', 'overridden': 'ˌoʊvərˈrɪdən', 'offset': 'ˌɔfˈsɛt', 'dwelt': 'dwɛlt', 'use': 'juz', 'wrung': 'rʌŋ', 'swum': 'swʌm', 'beheld': 'bɪˈhɛld', 'behold': 'bɪˈhoʊld', 'was': 'wʌz', 'were': 'wɝ', 'live': 'lɪv', 'outgrew': 'ˌaʊtˈɡru', 'outgrown': 'ˌaʊtˈɡroʊn', 'outgrow': 'ˌaʊtˈɡroʊ', 'withheld': 'wɪθˈhɛld', 'overtook': 'ˌoʊvərˈtʊk', 'overtaken': 'ˌoʊvərˈteɪkən', 'overtake': 'ˌoʊvərˈteɪk', 'reset': 'ˌriˈsɛt',
  'cost': 'kɔst', 'fallen': 'ˈfɔlən', 'written': 'ˈrɪtən', 'undertake': 'ˌʌndərˈteɪk', 'undertaken': 'ˌʌndərˈteɪkən', 'withdraw': 'wɪθˈdrɔ', 'overcome': 'ˌoʊvərˈkʌm', 'overcame': 'ˌoʊvərˈkeɪm', 'undo': 'ʌnˈdu', 'undid': 'ʌnˈdɪd', 'undone': 'ʌnˈdʌn', 'forbidden': 'fərˈbɪdən',
  'misunderstand': 'ˌmɪsʌndərˈstænd', 'misunderstood': 'ˌmɪsʌndərˈstʊd', 'uphold': 'ʌpˈhoʊld', 'upheld': 'ʌpˈhɛld', 'oversee': 'ˌoʊvərˈsi', 'oversaw': 'ˌoʊvərˈsɔ', 'overseen': 'ˌoʊvərˈsin', 'override': 'ˌoʊvərˈraɪd', 'sublet': 'ˌsʌbˈlɛt', 'undercut': 'ˌʌndərˈkʌt'}
P = {k: re.sub(r'ər', 'ɚ', v) for k, v in P.items()}
def ipa(w):
    x = P.get(w) or bare(word_ipa(w))
    if not x: bad.append(f'no transcription: {w}')
    return x
for l in LV:
    for u in DATA[l]:
        for v in u['v']:
            v['i'] = [ipa(v['w']), ' / '.join(ipa(x) for x in lst(v['p'])), ipa(v['pp'])]
            if v['w'] == 'read': v['i'] = ['rid', 'rɛd', 'rɛd']

# ---------- recordings ----------
# spelled so that the voice reads the right word
SAY = {'hew': 'hue, hewed, hewn', 'shear': 'sheer, sheared, shorn', 'read': 'reed, red, red', 'lead': 'leed, led, led', 'wind': 'wined, wownd, wownd', 'unwind': 'un-wined, un-wownd, un-wownd', 'dive': 'dive, dohve, dived', 'sow': 'sew, sewed, sewn', 'shine': 'shine, shown, shown', 'tear': 'tare, tore, torn', 'sew': 'sew, sewed, sewn'}
AS = [('Have you read his', 'Have you red his'), ('wound a scarf', 'wownd a scarf'), ('wound the clock', 'wownd the clock'), ('and dove in', 'and dohve in'), ('Jonas read it', 'Jonas red it')]
def said(t):
    t = plain(t)
    for a, b in AS: t = t.replace(a, b)
    return t
three = lambda v: SAY.get(v['w']) or ', '.join([v['w'], *lst(v['p']), v['pp']]) + '.'
rate = lambda l: '-8%' if l[0] == 'A' else '+0%'
def jobs():
    for l in LV:
        for u in DATA[l]:
            for v in u['v']:
                yield three(v), WORD, '-5%'; yield three(v), WORD, '-35%'
                for e in v['e']: yield said(e), MAIN, '+0%'
            yield said(u['s']['x']), MAIN, rate(l)
def sprites():
    import numpy as np
    def dec(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout, dtype=np.int16).astype(np.float32)
    def trim(x, lead=.07, tail=.14):
        w = SR // 100; n = len(x) // w; r = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(axis=1) + 1e-9); i = np.where(r > 32768 * 10 ** -2.5)[0]
        a, b = max(0, i[0] * w - int(lead * SR)), min(len(x), (i[-1] + 1) * w + int(tail * SR)); y = x[a:b].copy(); f = SR // 250
        y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return y
    out = os.path.join(PUB, 'audio/i'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
    dur = {k: v for k, v in json.load(open(os.path.join(PUB, 'data/audio.json'))).items() if not k.startswith('i/')}
    def write(name, x):
        tmp = os.path.join(out, 'tmp.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', tmp], input=np.clip(x, -32768, 32767).astype(np.int16).tobytes(), check=True)
        rel = f"i/{name}-{hashlib.sha1(open(tmp, 'rb').read()).hexdigest()[:8]}.mp3"; os.replace(tmp, os.path.join(PUB, 'audio', rel)); dur[rel] = round(len(x) / SR, 4); return rel
    gap = lambda s: np.zeros(int(s * SR), np.float32)
    for l in LV:
        for u in DATA[l]:
            parts, pos, refs = [gap(.3)], .3, []
            def add(j):
                nonlocal pos
                x = trim(dec(B.path(*j))); a = pos; parts.extend([x, gap(.35)]); pos += len(x) / SR + .35
                return [None, round(a, 3), round(a + len(x) / SR, 3)]
            for v in u['v']:
                v['c'] = add((three(v), WORD, '-5%')) + add((three(v), WORD, '-35%')); v['ec'] = [add((said(e), MAIN, '+0%')) for e in v['e']]; refs += [v['c'], *v['ec']]
            f = write(u['id'], np.concatenate(parts))
            for r in refs:
                for k in range(0, len(r), 3): r[k] = f
            x = trim(dec(B.path(said(u['s']['x']), MAIN, rate(l)))); u['s']['c'] = [write(u['id'] + '.story', np.concatenate([gap(.3), x, gap(.2)])), .3, round(.3 + len(x) / SR, 3)]
    json.dump(dur, open(os.path.join(PUB, 'data/audio.json'), 'w'), separators=(',', ':'))
    p = os.path.join(PUB, 'data/files.json'); fl = json.load(open(p)); keep = [x for x in fl['files'] if not x[0].startswith('audio/i/')]
    fl['files'] = sorted(keep + [['audio/i/' + f, os.path.getsize(os.path.join(out, f))] for f in os.listdir(out)]); json.dump(fl, open(p, 'w'))
    print('MB', round(sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) / 1e6, 1))

if __name__ == '__main__':
    print('\n'.join(bad)); print({l: (len(DATA[l]), sum(len(u['v']) for u in DATA[l])) for l in LV}, len(bad), 'problems')
    if bad: sys.exit(1)
    O = os.path.join(PUB, 'data/irregular')
    if '--audio' in sys.argv: B.jobs = jobs; asyncio.run(B.record()); sprites()
    else:
        for l in LV:  # keep the clips of the last run
            p = os.path.join(O, l + '.json')
            if not os.path.exists(p): continue
            old = {u['id']: u for u in json.load(open(p))}
            for u in DATA[l]:
                o = old.get(u['id'], {}); c = {v['w']: v for v in o.get('v', [])}
                if 'c' in o.get('s', {}): u['s']['c'] = o['s']['c']
                for v in u['v']: v.update({k: c[v['w']][k] for k in ('c', 'ec') if k in c.get(v['w'], {})})
    os.makedirs(O, exist_ok=True)
    # endings such as -ed must not be broken after the hyphen: word joiner
    dump = lambda n, x: open(os.path.join(O, n + '.json'), 'w', encoding='utf-8').write(re.sub(r'(?<=[ ("])-(?=[A-Za-z])', '-\u2060', json.dumps(x, ensure_ascii=False, separators=(',', ':'))))
    for l in LV: dump(l, DATA[l])
    dump('index', {l: [{'id': u['id'], 't': u['t'], 'w': [v['w'] for v in u['v']]} for u in DATA[l]] for l in LV})
