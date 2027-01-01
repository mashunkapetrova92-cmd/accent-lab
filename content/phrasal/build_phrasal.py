"""Builds the Phrasal verbs section: public/data/phrasal/<LEVEL>.json + index.json, and with --audio the recordings.
Format of <LEVEL>.txt is described in README.md. Run from anywhere: python3 content/phrasal/build_phrasal.py [--audio]
Recordings: the same Microsoft neural voices as the rest of the app (needs: pip install edge-tts cmudict numpy, ffmpeg)."""
import asyncio, hashlib, json, os, re, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(H, '../..'); PUB = os.path.join(ROOT, 'accent-lab/public')
LV = 'A1 A2 B1 B2 C1 C2'.split()
IRR = {k: v.split() for k, v in dict(wake='woke woken', get='got gotten', stand='stood', sit='sat', lie='lay lain lying', go='went gone goes', come='came', put='put putting', take='took taken', grow='grew grown',
  find='found', give='gave given', bring='brought', write='wrote written', throw='threw thrown', break_='broke broken', cut='cut cutting', fall='fell fallen', hang='hung', make='made', hold='held', speak='spoke spoken', set='set setting',
  deal='dealt', catch='caught', keep='kept', run='ran running', leave='left', eat='ate eaten', blow='blew blown', wear='wore worn', pay='paid', let='let letting', burst='burst', think='thought', see='saw seen', stick='stuck', do='did done does',
  draw='drew drawn', lay='laid', shake='shook shaken', read='read', rush='', tear='tore torn', bear='bore borne', wind='wound', tide='', dwell='dwelt', spell='').items()}
IRR['break'] = IRR.pop('break_')
def forms(v):
    f = {v, v + 's', v + 'es', v + 'ed', v + 'ing', v + 'd', v + v[-1] + 'ed', v + v[-1] + 'ing'} | set(IRR.get(v, []))
    if v.endswith('e'): f |= {v[:-1] + 'ing'}
    if v.endswith('ie'): f |= {v[:-2] + 'ying'}
    if v.endswith('y'): f |= {v[:-1] + 'ies', v[:-1] + 'ied'}
    return f
def is_form(w, text):
    """the phrasal verb w inside text: its verb in any form first, its small words in order, an object may stand between"""
    a, t = w.split(), re.findall(r"[a-z']+", text.lower())
    if not t or t[0] not in forms(a[0]): return False
    i = 1
    for p in a[1:]:
        while i < len(t) and t[i] != p and not (p == 'carried' and t[i] == 'carried'): i += 1
        if i >= len(t): return False
        i += 1
    return i == len(t)
two = lambda s: [x.strip() for x in s.split(' ~~ ')] if ' ~~ ' in s else [s.strip()] * 2
OPT = {'calm down', 'cheer up', 'call back', 'find out', 'wind down', 'hold back'}  # also without an object
PAT = {'talk into': 'talk sb into sth'}
def pattern(w, t, o):
    a = w.split(); v, rest = a[0], ' '.join(a[1:])
    if w in PAT: return PAT[w]
    if t == 'i': return ''
    if t == 'n': return f'{w} {o}'
    if t == 'm' : return f'{v} {o} {rest}'
    return f'{v} ({o}) {rest}' if w in OPT else f'{v} {o} {rest} = {w} {o}'
# verbs that never split and are asked about it: only where the wrong order is no English at all ("see him through" is)
NEVER = set('look at,look for,look after,belong to,laugh at,go out with,deal with,depend on,look forward to,run out of,believe in,look up to,look down on,put up with,count on,stand up for,come up with,get down to,follow up on,catch up on,look into,come across,come down with,get away with,cut down on,do without,get around to,live up to,take after,cut back on,account for,boil down to,do away with,get through to,stand up to,brush up on,read up on,fall back on,come up against,dispose of,gloss over,harp on,crack down on,zero in on,toy with,hinge on,revert to'.split(','))
bad = []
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
            if len(f) != 6: bad.append(f'{at} fields {len(f)}'); continue
            w, k, d, ru, a, b = f; k = k.split()
            for e in (a, b):
                m = re.findall(r'\*([^*]+)\*', e)
                if not m or not is_form(w, ' '.join(m)): bad.append(f'{at} example: {e}')
            if len(re.findall(r'\*[^*]+\*', a)) != 1 and k[0] != 'm': bad.append(f'{at} first example must hold the verb in one piece: {a}')
            x = {'w': w, 'f': pattern(w, k[0], k[1] if len(k) > 1 else ''), 'd': d, 'ru': ru, 'e': [a, b]}
            if (k[0] in 'sm' or w in NEVER) and w not in PAT:
                v, rest = w.split(' ', 1); inside, outside = f'{v} {k[2]} {rest}', f'{w} {k[2]}'
                x['o'] = [outside, inside] if k[0] == 'n' else [inside, outside]
            u['v'].append(x)
    for u in units:
        gaps = re.findall(r'\{([^}]+)\}', u['s']['x']); left = [v['w'] for v in u['v']]
        if len(u['v']) != 8: bad.append(f"{u['id']}: {len(u['v'])} verbs")
        for g in gaps:
            m = [w for w in left if is_form(w, g)]
            if len(m) != 1: bad.append(f"{u['id']} gap {g}: {m}")
            else: left.remove(m[0])
        if left: bad.append(f"{u['id']} not in the story: {left}")
        if len({g.lower() for g in gaps}) != len(gaps): bad.append(f"{u['id']} equal gaps")
    return units
DATA = {l: parse(l) for l in LV}
bad += [f'NEVER: {w}' for w in NEVER if not any(v['w'] == w and v['f'] == w + ' ' + v['f'].split()[-1] for us in DATA.values() for u in us for v in u['v'])]

# ---------- transcriptions: the small word is stressed (get UP); one-syllable prepositions are not (LOOK at) ----------
sys.path.insert(0, os.path.join(H, '..'))
_o = open
import builtins
builtins.open = lambda p, *a, **k: _o(p.replace('/home/claude/content/', os.path.join(H, '..') + '/') if isinstance(p, str) else p, *a, **k)
from ipa_lib import word_ipa, bare
builtins.open = _o
def ipa(w, t):
    a = w.split(); p = [bare(word_ipa(x)).replace('ˈ', '').replace('ˌ', '') if x not in ('carried',) else 'kærid' for x in a]
    full = [bare(word_ipa(x)) for x in a]
    if '' in p: bad.append(f'no transcription: {w}')
    st = lambda i, mark: full[i].replace('ˌ', '').replace('ˈ', mark) if 'ˈ' in full[i] else mark + full[i]
    if w == 'wind down': return '/ˌwaɪnd ˈdaʊn/'
    if w == 'get carried away': return '/ɡɛt ˌkærid əˈweɪ/'
    light = {'at', 'for', 'with', 'on', 'to', 'of', 'in', 'from', 'off'}
    if t == 'n' and len(a) == 2 and a[1] in light - {'off'}: out = [st(0, 'ˈ'), p[1]]
    else: out = [st(0, 'ˌ'), st(1, 'ˈ')] + p[2:]
    if t == 'n' and a[-1] == 'to' and len(a) > 2: out[-1] = 'tə'
    out = ' '.join(out)
    return '/' + re.sub(r'(?<=[ɑæʌɔaeɛɪiouʊəɚr])[td] (?=[ˈˌ]?[ɑæʌɔaeɛɪiouʊəɚɝ])', 'ɾ ', out) + '/'
KIND = {(u['id'], v['w']): ('i' if not v['f'] else 'n' if v['f'].startswith(v['w'] + ' ') else 's') for l in LV for u in DATA[l] for v in u['v']}
for l in LV:
    for u in DATA[l]:
        for v in u['v']: v['i'] = ipa(v['w'], KIND[u['id'], v['w']])

# ---------- recordings ----------
CACHE = os.environ.get('PV_CACHE', '/home/claude/audio-phrasal'); SR = 24000
WORD, MAIN = 'en-US-AvaNeural', 'en-US-AvaMultilingualNeural'
plain = lambda s: re.sub(r'[*{}]', '', s)
path = lambda text, voice, rate: os.path.join(CACHE, hashlib.sha1(f'{text}|{voice}|{rate}'.encode()).hexdigest()[:16] + '.mp3')
def jobs():
    for l in LV:
        for u in DATA[l]:
            for v in u['v']:
                yield v['w'], WORD, '+0%'; yield v['w'], WORD, '-30%'
                for e in v['e']: yield plain(e), MAIN, '+0%'
            yield plain(u['s']['x']), MAIN, '-8%' if l[0] == 'A' else '+0%'
async def record():
    import certifi
    ca = '/root/.ccr/ca-bundle.crt'
    if os.path.exists(ca): certifi.where = lambda: ca
    import edge_tts
    os.makedirs(CACHE, exist_ok=True); sem = asyncio.Semaphore(int(os.environ.get('CONC', '8'))); fail = []
    async def one(j):
        p = path(*j)
        if os.path.exists(p) and os.path.getsize(p) > 500: return
        async with sem:
            for k in range(40):
                # the service often accepts the connection and then stays silent: give up quickly and ask again
                try: await asyncio.wait_for(edge_tts.Communicate(j[0], j[1], rate=j[2]).save(p + '.part'), 7 if len(j[0]) < 80 else 20 if len(j[0]) < 200 else 120); os.replace(p + '.part', p); return
                except Exception: await asyncio.sleep(.5)
            fail.append(j[0])
    todo = list(jobs()); await asyncio.gather(*(one(j) for j in todo)); print('recordings', len(todo), 'failed', fail)
    if fail: sys.exit(1)
def sprites():
    import numpy as np
    def dec(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout, dtype=np.int16).astype(np.float32)
    def trim(x, lead=.07, tail=.14):
        w = SR // 100; n = len(x) // w; r = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(axis=1) + 1e-9); i = np.where(r > 32768 * 10 ** -2.5)[0]
        a, b = max(0, i[0] * w - int(lead * SR)), min(len(x), (i[-1] + 1) * w + int(tail * SR)); y = x[a:b].copy(); f = SR // 250
        y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return y
    out = os.path.join(PUB, 'audio/v'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
    dur = json.load(open(os.path.join(PUB, 'data/audio.json'))); dur = {k: v for k, v in dur.items() if not k.startswith('v/')}
    def write(name, x):
        tmp = os.path.join(out, 'tmp.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '48k', tmp], input=np.clip(x, -32768, 32767).astype(np.int16).tobytes(), check=True)
        rel = f"v/{name}-{hashlib.sha1(open(tmp, 'rb').read()).hexdigest()[:8]}.mp3"; os.replace(tmp, os.path.join(PUB, 'audio', rel)); dur[rel] = round(len(x) / SR, 4); return rel
    for l in LV:
        for u in DATA[l]:
            parts, pos, refs = [np.zeros(int(.3 * SR), np.float32)], .3, []
            def add(j):
                nonlocal pos
                x = trim(dec(path(*j))); a = pos; parts.extend([x, np.zeros(int(.35 * SR), np.float32)]); pos += len(x) / SR + .35
                return [None, round(a, 3), round(a + len(x) / SR, 3)]
            for v in u['v']:
                v['c'] = add((v['w'], WORD, '+0%')) + add((v['w'], WORD, '-30%')); v['ec'] = [add((plain(e), MAIN, '+0%')) for e in v['e']]; refs += [v['c'], *v['ec']]
            f = write(u['id'], np.concatenate(parts))
            for r in refs:
                for k in range(0, len(r), 3): r[k] = f
            x = trim(dec(path(plain(u['s']['x']), MAIN, '-8%' if l[0] == 'A' else '+0%')))
            u['s']['c'] = [write(u['id'] + '.story', np.concatenate([np.zeros(int(.3 * SR), np.float32), x, np.zeros(int(.2 * SR), np.float32)])), .3, round(.3 + len(x) / SR, 3)]
    json.dump(dur, open(os.path.join(PUB, 'data/audio.json'), 'w'), separators=(',', ':'))
    # the list of files for offline use
    p = os.path.join(PUB, 'data/files.json'); fl = json.load(open(p)); keep = [x for x in fl['files'] if not x[0].startswith('audio/v/')]
    fl['files'] = sorted(keep + [['audio/v/' + f, os.path.getsize(os.path.join(out, f))] for f in os.listdir(out)]); json.dump(fl, open(p, 'w'))
    print('MB', round(sum(os.path.getsize(os.path.join(out, f)) for f in os.listdir(out)) / 1e6, 1))

if __name__ == '__main__':
    print('\n'.join(bad)); print({l: (len(DATA[l]), sum(len(u['v']) for u in DATA[l])) for l in LV}, len(bad), 'problems')
    if bad: sys.exit(1)
    if '--audio' in sys.argv: asyncio.run(record()); sprites()
    else:
        for l in LV:  # keep the clips of the last run
            p = os.path.join(PUB, 'data/phrasal', l + '.json')
            if not os.path.exists(p): continue
            old = {u['id']: u for u in json.load(open(p))}
            for u in DATA[l]:
                o = old.get(u['id'], {}); c = {v['w']: v for v in o.get('v', [])}
                if 'c' in o.get('s', {}): u['s']['c'] = o['s']['c']
                for v in u['v']: v.update({k: c[v['w']][k] for k in ('c', 'ec') if k in c.get(v['w'], {})})
    O = os.path.join(PUB, 'data/phrasal'); os.makedirs(O, exist_ok=True)
    dump = lambda n, x: json.dump(x, open(os.path.join(O, n + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for l in LV: dump(l, DATA[l])
    dump('index', {l: [{'id': u['id'], 't': u['t'], 'w': [v['w'] for v in u['v']]} for u in DATA[l]] for l in LV})
