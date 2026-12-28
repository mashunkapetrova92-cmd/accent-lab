import json,re,random
from playwright.sync_api import sync_playwright
D='/home/claude/dist-next/data/grammar/'
LV={L:json.load(open(D+L+'.json')) for L in ['A1','A2','B1','B2','C1','C2']}; T={t['id']:t for L in LV.values() for t in L}
U='http://localhost:8099/'
def ctx(b,w,h):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block')
    c.add_init_script('try{sessionStorage.setItem("accentlab.started","1")}catch(e){}'); return c
def solve(p,t,wrong=False):
    """answer the exercise on screen; returns its kind"""
    task=p.inner_text('.g-task span >> nth=0'); q=p.query_selector('.g-q'); qt=(q.inner_text() if q else '').replace('\xa0',' '); qn=re.sub(r'\s+',' ',qt)
    fits=lambda s: all(re.sub(r'\s+',' ',x).strip() in qn for x in s.split('___'))
    ex=lambda w: p.locator('.g-opt').get_by_text(w,exact=True)
    for x in t['x']:
        if task.startswith('Choose') and x['k']=='c' and fits(x['q']):
            o=x['o'][1 if wrong else 0]; ex('nothing' if o=='–' else o).click(); return 'c'
        if task.startswith('Type') and x['k']=='t' and fits(x['q']):
            p.fill('.g-type input','zzz' if wrong else random.choice(x['a'])); p.click('.g-type .btn'); return 't'
        if task.startswith('Tap') and x['k']=='f' and re.sub(r'\s+',' ',(x['a']+x['b']+x['z'])).strip()==qn.strip():
            s=x['a']+x['b']+x['z']; k=[(m.start(),m.end()) for m in re.finditer(r'\S+',s)]
            i=[n for n,(a,b) in enumerate(k) if (a<len(x['a'])+len(x['b']) and b>len(x['a']))!=wrong][0]; p.locator('.g-tap button').nth(i).click(); return 'f'
        if task.startswith('Build') and x['k']=='o':
            ws=re.sub(r'[.,?!]','',x['a'][0]).split()
            if sorted(ws)==sorted(e.inner_text() for e in p.query_selector_all('.g-tiles .g-tile')):
                for w in (ws[::-1] if wrong else ws): p.locator('.g-tiles .g-tile:not([disabled])').get_by_text(w,exact=True).first.click()
                p.get_by_text('Check',exact=True).click(); return 'o'
        if task.startswith('Sort') and x['k']=='s':
            for _ in range(sum(len(b['i']) for b in x['b'])):
                card=p.inner_text('.g-sortcard'); bi=[i for i,b in enumerate(x['b']) if card in b['i']][0]; p.locator('.g-basket').nth((bi+(1 if wrong else 0))%len(x['b'])).click()
            return 's'
    raise Exception('no match: '+task+' | '+qn)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=ctx(b,360,640); p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'#/grammar'); p.wait_for_selector('.g-row')
    over=[]; bad=[]; kinds={}
    ids=list(T)
    for n,i in enumerate(ids):
        t=T[i]
        p.goto(U+'#/grammar/'+i); p.wait_for_selector('.g-point')
        for k in range(len(t['p'])):
            o=p.evaluate('''()=>{const W=innerWidth;const r=[];if(document.documentElement.scrollWidth>W+1)r.push("page");document.querySelectorAll(".g-table-wrap").forEach(e=>{if(e.scrollWidth>e.clientWidth+1)r.push("table "+e.innerText.slice(0,40))});return r}''')
            if o: over.append((i,k,o))
            a=t['p'][k]['q']['o'][0]; p.locator('.g-opt').get_by_text('nothing' if a=='–' else a,exact=True).click()
            if not p.query_selector('.g-feedback.ok'): bad.append((i,'p',k))
            p.click('.g-feedback .btn.dark')
        for _ in range(len(t['x'])):
            p.wait_for_selector('.g-exercise .g-task')
            try: kd=solve(p,t)
            except Exception as e: bad.append((i,str(e)[:200])); break
            kinds[kd]=kinds.get(kd,0)+1
            if not p.query_selector('.g-feedback.ok'): bad.append((i,kd,p.inner_text('.g-feedback')[:120]))
            p.click('.g-feedback .btn.dark')
        if not p.query_selector('.score-ring'): bad.append((i,'no result screen'))
        if n==0: p.wait_for_timeout(3200); p.screenshot(path='/home/claude/shots/r1.png')
    print('topics',len(ids),kinds,'overflow',over,'bad',bad,'errors',errs)
    p.goto(U+'#/grammar'); p.wait_for_timeout(600); p.screenshot(path='/home/claude/shots/r2.png'); print(p.inner_text('.g-levels').replace('\n',' '))
    b.close()
