import re # words with two readings in examples and stories: read the printed phonemes
src=open('tests/check_irregular_audio.py').read(); exec(src[:src.index('out=[]')])
W=re.compile(r"\b(read|lead|leads|wound|wind|winds|unwound|tear|tears|live|lives|dove|bow|sow|sown|sowed|close|shone|use|used|minute|row|sewed|sewer|led|bass|desert|present|object|record|content|refuse|slew|trod|bore|hewn|hewed|mown|shorn|strewn|separate|excuse|house|does)\b")
for l in 'A1 A2 B1 B2 C1 C2'.split():
    for u in json.load(open(P+f'data/irregular/{l}.json')):
        for v in u['v']:
            for c,e in zip(v['ec'],v['e']):
                if W.search(e.replace('*','')) and v['w'] not in('read','lead','wind','unwind','dive','sow','tear','shine','hew','shear','tread','bear','wear','slay','mow'):
                    x=dec(P+'audio/'+c[0]); print(e,'|',ph(x[int(c[1]*16000):int(c[2]*16000)]))
        t=u['s']['x'] if 'x' in u['s'] else ''; t=re.sub(r'[{}]','',t); c=u['s']['c']
        if W.search(t): x=dec(P+'audio/'+c[0]); print('\n##',u['id'],[t[max(0,m.start()-22):m.end()+14] for m in W.finditer(t)],'\n',ph(x[int(c[1]*16000):int(c[2]*16000)]))
