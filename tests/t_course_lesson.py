import sys,json,re
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/';D='/home/claude/dist-next/data/';LANG=sys.argv[1];W=int(sys.argv[2]);LV=sys.argv[3]
course=json.load(open(D+'course.json')); course=course.get('levels',course); L=course[LV][0]; print(L)
voc={l:json.load(open(D+f'vocab/{l}.json')) for l in {k.split('|')[0] for k in L['w']}}; ru={l:json.load(open(D+f'ru/vocab-{l}.json')) for l in voc}
set_=[]
for k in L['w']:
    l,w,pp=k.split('|'); x=[x for x in voc[l] if x['w']==w and x['p']==pp][0]; x['ru']=ru[l][w+'|'+pp]; set_.append(x)
full=lambda x:x['ru'] if LANG=='ru' else x['d']
def brief(x):
    if LANG=='ru': return full(x)
    d=x['d']; return re.sub(r'(?:;|, usually) .*$','',d) if len(d)>46 else d
byw={x['w']:x for x in set_}; errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m)
PUT="""([k,f])=>new Promise(r=>{const q=indexedDB.open(DBN);q.onsuccess=()=>{const d=q.result,s=d.transaction('kv','readwrite').objectStore('kv');const g=s.get(k);g.onsuccess=()=>{const v=(new Function('v',f))(g.result);const w=s.put(v,k);w.onsuccess=()=>r(1)}}})"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':740},locale='ru-RU' if LANG=='ru' else 'en-US',service_workers='block')
    c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.wait_for_timeout(300); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').filter(has_text=LV).first.click(); p.wait_for_selector('.ls-go')
    dbn=p.evaluate('indexedDB.databases().then(d=>d.map(x=>x.name))'); print(dbn); put=lambda k,f:p.evaluate(PUT.replace('DBN',json.dumps(dbn[0])),[k,f])
    p.locator('.ls-go').click(); p.wait_for_selector('.stage-next'); p.wait_for_timeout(500)
    # sound finished: write the test result as the test does
    put('sounds','v=v||{};v.i={stages:{learn:true,words:true,listen:true,say:true,sentences:true,test:true},testLast:62,testBest:62,words:{},sentences:{}};return v'); p.reload(); p.wait_for_timeout(1500)
    ok(p.locator('.step-ok').count()==1,'banner after sound: '+(p.inner_text('.step-ok') if p.locator('.step-ok').count() else '').replace('\n',' | ')); p.screenshot(path=S+f'v-{LANG}-ban1.png')
    p.locator('.step-ok button').click(); p.wait_for_selector('.vs-line'); ok('/words/lesson/' in p.url,'banner leads to words'); ok(p.locator('.vs-line').count()==len(set_),'ten words'); ok(p.locator('.step-ok').count()==0,'no banner in words yet')
    p.locator('.stage-next').click(); n=0; wrong=None
    while not p.locator('.g-title.words').count() and n<90:
        n+=1
        if p.locator('.vs-card').count(): p.click('.g-exercise > .btn'); p.wait_for_timeout(30); continue
        if p.locator('.vs-letters').count():
            m=p.inner_text('.vs-ask'); x=[x for x in set_ if full(x)==m][0]
            for ch in re.sub('[^a-z]','',x['w'].lower()): p.locator('.vs-letters .g-tile:not([disabled])',has_text=re.compile(f'^{ch}$')).first.click()
        else:
            opts=p.locator('.g-opt').all_inner_texts()
            if p.locator('.vs-word').count(): x=byw[p.inner_text('.vs-word h2')]; good=brief(x)
            elif p.locator('.vs-ear').count(): good=[o for o in opts if any(brief(x)==o for x in set_)][0]; x={'w':'?'}
            else: m=p.inner_text('.vs-ask' if p.locator('.vs-ask').count() else '.vs-hint'); x=[x for x in set_ if full(x)==m][0]; good=x['w']
            if good not in opts: print('NO RIGHT',good,opts)
            pick=good
            if wrong is None and x['w']!='?': wrong=x['w']; pick=[o for o in opts if o!=good][0]
            p.locator('.g-opt').nth(opts.index(pick)).click()
        p.wait_for_selector('.g-feedback'); p.click('.g-feedback .btn.dark'); p.wait_for_timeout(30)
    p.wait_for_timeout(500); p.evaluate('scrollTo(0,0)'); p.wait_for_timeout(200); p.screenshot(path=S+f'v-{LANG}-ban2.png',full_page=True)
    print('steps',n,'wrong',wrong,'| lines',p.locator('.vs-line').count(),'checks',p.locator('.vs-okmark').count()); ok(p.locator('.step-ok').count()==1,'banner after words')
    p.locator('.step-ok button').click(); p.wait_for_timeout(900); ok('/grammar/'+L['g'] in p.url,'rule '+p.url)
    put('grammar',f"v=v||{{}};v['{L['g']}']={{read:true,best:90,t:1}};return v"); p.reload(); p.wait_for_timeout(1300); ok(p.locator('.step-ok').count()==1,'banner after rule'); p.screenshot(path=S+f'v-{LANG}-ban3.png')
    p.locator('.step-ok button').click(); p.wait_for_timeout(1500); ok('/reading/'+L['r'] in p.url,'text '+p.url); ok(p.locator('.step-ok').count()==0,'no banner in text yet'); p.screenshot(path=S+f'v-{LANG}-read.png')
    put('reading',"v=v||[];for(let i=0;i<9;i++)v.push({story:'%s',t:Date.now(),scope:'p'+i,engine:'browser',overall:80,metrics:{},durationSec:9,words:20,problems:[]});return v"%L['r']); p.reload(); p.wait_for_timeout(1500); print('   ',p.inner_text('.step-ok').replace('\n',' | ')); p.screenshot(path=S+f'v-{LANG}-ban4.png')
    p.locator('.step-ok button').click(); p.wait_for_selector('.ls'); p.wait_for_timeout(500); print('   home:',p.inner_text('.ls').replace('\n',' | ')); ok(' 2 ' in p.inner_text('.ls-top'),'lesson 2 is next'); p.screenshot(path=S+f'v-{LANG}-home2.png',full_page=True)
    p.goto(U+'#/words'); p.wait_for_timeout(700); print('   words:',p.inner_text('.hero').replace('\n',' | '),'| panel',p.locator('.vs-count').inner_text() if p.locator('.vs-count').count() else '-'); p.screenshot(path=S+f'v-{LANG}-words.png',full_page=True)
    p.goto(U+'#/sounds/i'); p.wait_for_timeout(800); ok(p.locator('.step-ok').count()==0,'no banner outside a lesson')
    p.goto(U+'#/sounds'); p.wait_for_timeout(700); p.screenshot(path=S+f'v-{LANG}-sounds.png')
    p.goto(U+'#/progress'); p.wait_for_timeout(1200); p.screenshot(path=S+f'v-{LANG}-prog.png',full_page=True); p.locator('.fold summary').click(); p.wait_for_timeout(300); p.screenshot(path=S+f'v-{LANG}-prog2.png',full_page=True)
    p.goto(U+'#/course'); p.wait_for_timeout(700); p.screenshot(path=S+f'v-{LANG}-course.png'); p.locator('.g-row').nth(4).click(); p.wait_for_selector('.ls'); p.wait_for_timeout(300); p.screenshot(path=S+f'v-{LANG}-l5.png',full_page=True); p.locator('.icon-btn').first.click(); p.wait_for_timeout(500); ok(p.url.endswith('/course'),'back to all lessons '+p.url)
    p.goto(U+'#/settings'); p.wait_for_timeout(500); p.locator('.lv-chip').click(); p.wait_for_timeout(400); p.screenshot(path=S+f'v-{LANG}-lvl.png'); p.locator('.sheet .lv-list button').nth(2).click(); p.wait_for_timeout(400); print('   chip',p.inner_text('.lv-chip'))
    for d in p.locator('.fold summary').all(): d.click()
    p.wait_for_timeout(500); p.screenshot(path=S+f'v-{LANG}-set.png',full_page=True)
    p.goto(U+'#/grammar'); p.wait_for_timeout(700); print('   grammar tab',p.locator('.lv-tabs [aria-selected=true]').inner_text())
    p.goto(U+'#/reading'); p.wait_for_timeout(900); print('   reading tab',p.locator('.lv-tabs [aria-selected=true]').inner_text())
    print('errors',errs); b.close()
