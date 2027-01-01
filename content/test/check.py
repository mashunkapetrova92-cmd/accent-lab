"""Read the question files and check their form. Used by build_test.py and blind.py."""
import re,os,collections
HERE=os.path.dirname(os.path.abspath(__file__))
LEVELS=['A1','A2','B1','B2','C1','C2']
def opts(s):
    o=[x.strip() for x in s.split(' | ')]
    assert len(o)==5 and len(set(o[1:]))==4,s
    return o[0],o[1:]
def load():
    """{level: {variant: [question]}}; a question is a dict with k, q, o (right answer first) and g / t / l"""
    out={}
    for L in LEVELS:
        v=None; d={}; pend=None
        for n,line in enumerate(open(f'{HERE}/{L}.txt',encoding='utf8'),1):
            line=line.rstrip('\n'); where=f'{L}.txt:{n}'
            if not line.strip(): continue
            if line.startswith('== '): v=int(line[3:]); d[v]=[]; continue
            c,body=line.split(' ',1)
            if c=='G':
                g,rest=body.split(' | ',1); q,o=opts(rest); assert g.startswith(L.lower()+'-'),where; assert q.count('___')==1,where
                d[v].append(dict(k='g',g=g,q=q,o=o))
            elif c=='V':
                q,o=opts(re.sub(r'^\| ','',body)); assert q.count('___')==1,where; d[v].append(dict(k='v',q=q,o=o))
            elif c=='R': pend=dict(k='r',t=body)
            elif c=='L':
                turns=[]
                for t in body.split(' / '):
                    m=re.match(r'([MW]): (.+)$',t); assert m,where+' '+t; turns.append([m[1],m[2]])
                pend=dict(k='l',l=turns)
            elif c=='?':
                q,o=opts(body); d[v].append(dict(pend,q=q,o=o)); pend=None
            else: raise SystemExit(where)
        assert sorted(d)==list(range(1,11)),L
        for v in d: assert [q['k'] for q in d[v]]==list('ggvrl'),(L,v)
        out[L]=d
    return out
if __name__=='__main__':
    T=load(); ids=set()
    import glob,json
    for p in glob.glob(f'{HERE}/../../accent-lab/public/data/**/*.json',recursive=True):
        if 'grammar' in p: ids|=set(re.findall(r'"id": ?"([abc][12]-[a-z0-9-]+)"',open(p,encoding='utf8').read()))
    for L in LEVELS:
        g=[q['g'] for v in T[L] for q in T[L][v] if q['k']=='g']
        bad=[x for x in g if x not in ids]
        rep=[x for x,c in collections.Counter(g).items() if c>1]
        rl=[len(q['t'].split()) for v in T[L] for q in T[L][v] if q['k']=='r']
        ll=[len(' '.join(t for _,t in q['l']).split()) for v in T[L] for q in T[L][v] if q['k']=='l']
        longest=sum(len(q['o'][0])>max(map(len,q['o'][1:])) for v in T[L] for q in T[L][v] if q['k'] in 'rl')
        print(L,'unknown',bad,'repeated',rep,'read',min(rl),max(rl),'listen',min(ll),max(ll),'right is longest',longest,'/20')
