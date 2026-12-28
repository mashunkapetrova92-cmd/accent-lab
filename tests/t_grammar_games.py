import json,re
from playwright.sync_api import sync_playwright
D='/home/claude/dist-next/data/grammar/'
LV={L:json.load(open(D+L+'.json')) for L in ['A1','A2','B1','B2','C1','C2']}
QS={}
for L in LV.values():
    for t in L:
        for x in [p['q'] for p in t['p']]+[x for x in t['x'] if x['k']=='c']: QS.setdefault(re.sub(r'\s+',' ',x['q'].replace('___',' ')).strip(),x['o'])
good=set()
fill=lambda q,o:q
U='http://localhost:8099/'
S='/home/claude/shots/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block')
    c.add_init_script('try{sessionStorage.setItem("accentlab.started","1")}catch(e){}')
    p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    # ladder to the top, then fall after the first safe step
    def ladder(n_right):
        p.goto(U+'#/grammar'); p.goto(U+'#/grammar/game/ladder/C1'); p.wait_for_selector('.g-ladder-q')
        for k in range(12):
            q=re.sub(r'\s+',' ',p.inner_text('.g-ladder-q .g-q').replace('\xa0',' ')).strip()
            o=QS[q]; w=o[0] if k<n_right else o[1]
            p.locator('.g-opt').get_by_text('nothing' if w=='–' else w,exact=True).click(); p.wait_for_timeout(60)
            p.click('.g-feedback .btn.dark')
            if p.query_selector('.g-title'): break
        p.wait_for_timeout(600); return p.inner_text('.g-title').replace('\n',' | ')
    print(ladder(12)); p.screenshot(path=S+'g1.png'); print(ladder(6)); print(ladder(1))
    # bet: always say Right, all in
    p.goto(U+'#/grammar/game/bet/B1'); p.wait_for_selector('.g-stakes')
    for k in range(10):
        p.click('.g-stakes button >> nth=0'); p.click('.g-judge .yes'); p.click('.g-feedback .btn.dark'); p.wait_for_timeout(50)
        if p.query_selector('.g-title'): break
    p.wait_for_timeout(500); p.screenshot(path=S+'g2.png'); print(p.inner_text('.g-title').replace('\n',' | '))
    # rush until the clock runs out
    p.goto(U+'#/grammar/game/rush/B2'); p.wait_for_selector('.g-title'); p.click('.g-title .btn')
    import time; t0=time.time(); n=0
    while not p.query_selector('.g-title') and time.time()-t0<110:
        if p.query_selector('.g-feedback'): p.click('.g-feedback .btn.dark'); continue
        if n<25: 
            try: p.click('.g-judge .yes' if n%2 else '.g-judge .no',timeout=1500); n+=1
            except Exception: pass
        else: p.wait_for_timeout(500)
    p.wait_for_timeout(500); p.screenshot(path=S+'g3.png'); print(round(time.time()-t0),p.inner_text('.g-title').replace('\n',' | '))
    p.goto(U+'#/grammar'); p.wait_for_selector('.g-review'); print(p.inner_text('.g-review').replace('\n',' '))
    p.reload(); p.wait_for_selector('.g-review'); print('after reload',p.inner_text('.g-review').replace('\n',' '))
    p.click('.g-review'); p.wait_for_selector('.g-exercise'); p.wait_for_timeout(300); p.screenshot(path=S+'g4.png')
    p.goto(U+'#/grammar/b1-ing-to'); p.wait_for_selector('.seg')
    # a tall sorting exercise and desktop width
    c2=b.new_context(viewport={'width':1280,'height':800},service_workers='block'); c2.add_init_script('try{sessionStorage.setItem("accentlab.started","1")}catch(e){}')
    d=c2.new_page(); d.goto(U+'#/grammar/c2-hedging'); d.wait_for_selector('.g-point'); d.wait_for_timeout(500); d.screenshot(path=S+'g5.png')
    print(errs); b.close()
from PIL import Image
W=Image.new('RGB',(5*400,854),'#888')
for i,f in enumerate(['g1','g2','g3','g4','r1']):
    m=Image.open(S+f+'.png').convert('RGB'); m.thumbnail((390,844)); W.paste(m,(i*400,0))
W.save('/home/claude/sheetg.png')
