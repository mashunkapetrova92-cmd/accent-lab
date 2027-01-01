import numpy as np
rng=np.random.default_rng(1)
G=np.arange(-1.5,6.51,.05)
def P(th,b,a,c): return c+(1-c)/(1+np.exp(-a*(th-b)))
def est(r,a,c,stop=None):
    ll=np.zeros(len(G))
    for l in range(6):
        if r[l] is None: continue
        p=P(G,l,a,c); ll+=r[l]*np.log(p)+(5-r[l])*np.log(1-p)
    w=np.exp(ll-ll.max()); return (G*w).sum()/w.sum()
def sim(a,c,cut,atrue,ctrue,sd,stop,N=3000):
    ok=near=0; bias=0; n=0; qs=0; per=[]
    for k in range(6):
        o=0
        for _ in range(N//6):
            th=k+.1+rng.random()*1.0
            r=[None]*6
            for l in range(6):
                bs=l+rng.normal(0,sd,5)
                r[l]=int((rng.random(5)<P(th,bs,atrue,ctrue)).sum()); qs+=5
                if stop and l>=1 and r[l]<=1 and r[l-1]<=2: break
            e=est(r,a,c); g=int(np.clip(np.floor(e-cut),0,5)); n+=1
            ok+=g==k; near+=abs(g-k)<=1; bias+=g-k; o+=g==k
        per.append(round(o/(N//6),2))
    return round(ok/n,3),round(near/n,3),round(bias/n,3),round(qs/n,1),per
for a in (1.7,2.2):
  for ct in (.1,.25):
    for stop in (False,True):
      print(a,ct,stop,sim(a,.18,.1,2.0,ct,.4,stop))
# typical patterns
for r in ([5,5,4,2,1,1],[5,4,2,1,1,1],[3,1,1,1,1,1],[1,1,1,1,1,1],[0]*6,[5,5,5,4,2,1],[5]*6,[5,5,5,5,4,2],[5,5,3,1,1,1],[5,5,5,3,1,1],[4,3,1,1,1,1],[5,5,5,5,5,3],[5,2,1,None,None,None],[1,1,None,None,None,None]):
    e=est(r,2.0,.18); print(r,round(e,2),'A1 A2 B1 B2 C1 C2'.split()[int(np.clip(np.floor(e-.1),0,5))])
