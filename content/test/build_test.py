"""Builds the level test: public/data/test/<variant>.json, and with --audio the recordings of the listening questions (public/audio/q).
The questions are in <LEVEL>.txt, see README.md. Run from anywhere: python3 content/test/build_test.py [--audio]"""
import asyncio, hashlib, json, os, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [H, os.path.join(H, '../phrasal')]
from check import LEVELS, load
PUB = os.path.join(H, '../../accent-lab/public'); CLIPS = os.path.join(H, 'clips.json')
VOICE = {'M': 'en-US-AndrewMultilingualNeural', 'W': 'en-US-EmmaMultilingualNeural'}
RATE = dict(A1='-14%', A2='-9%', B1='-5%', B2='+0%', C1='+0%', C2='+0%'); PAUSE = .5
T = load(); key = lambda q: ' / '.join(f'{w}: {t}' for w, t in q['l'])
items = [(l, v, q) for l in LEVELS for v in T[l] for q in T[l][v] if q['k'] == 'l']
def record():
    import numpy as np, build_phrasal as B
    jobs = [(t, VOICE[w], RATE[l]) for l, _, q in items for w, t in q['l']]; B.jobs = lambda: jobs; asyncio.run(B.record()); SR = B.SR
    def dec(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout, dtype=np.int16).astype(np.float32)
    def trim(x):
        w = SR // 100; n = len(x) // w; r = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(axis=1) + 1e-9); i = np.where(r > 32768 * 10 ** -2.5)[0]
        y = x[max(0, i[0] * w - int(.07 * SR)):min(len(x), (i[-1] + 1) * w + int(.16 * SR))].copy(); f = SR // 250; y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f); return y
    out = os.path.join(PUB, 'audio/q'); os.makedirs(out, exist_ok=True); [os.remove(os.path.join(out, f)) for f in os.listdir(out)]
    gap = lambda s: np.zeros(int(s * SR), np.float32); clips = {}; ap = os.path.join(PUB, 'data/audio.json')
    dur = {k: v for k, v in json.load(open(ap)).items() if not k.startswith('q/')}
    for l, v, q in items:
        parts = [gap(.25)]
        for w, t in q['l']: parts += [trim(dec(B.path(t, VOICE[w], RATE[l]))), gap(PAUSE)]
        a = np.concatenate(parts); tmp = os.path.join(out, 'tmp.mp3')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '48k', tmp], input=np.clip(a, -32767, 32767).astype(np.int16).tobytes(), check=True)
        rel = f"q/{v}-{l.lower()}-{hashlib.sha1(open(tmp, 'rb').read()).hexdigest()[:8]}.mp3"; os.replace(tmp, os.path.join(PUB, 'audio', rel))
        dur[rel] = round(len(a) / SR, 4); clips[key(q)] = [rel, 0, round(len(a) / SR - .05, 2)]
    json.dump(clips, open(CLIPS, 'w'), ensure_ascii=False, indent=0); json.dump(dur, open(ap, 'w'), separators=(',', ':'))
    p = os.path.join(PUB, 'data/files.json'); fl = json.load(open(p))
    fl['files'] = sorted([x for x in fl['files'] if not x[0].startswith('audio/q/')] + [['audio/q/' + f, os.path.getsize(os.path.join(out, f))] for f in os.listdir(out)]); json.dump(fl, open(p, 'w'))
if '--audio' in sys.argv: record()
clips = json.load(open(CLIPS)); os.makedirs(os.path.join(PUB, 'data/test'), exist_ok=True)
for v in range(1, 11):
    qs = [dict({'l': l}, **{('s' if a == 'l' else a): b for a, b in q.items()}, **({'c': clips[key(q)]} if q['k'] == 'l' else {})) for l in LEVELS for q in T[l][v]]
    json.dump(qs, open(os.path.join(PUB, f'data/test/{v}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('10 variants,', len(items), 'recordings,', sum(len(T[l][v]) for l in LEVELS for v in T[l]), 'questions')
