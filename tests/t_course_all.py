# welcome page -> first lesson; every lesson of every level opens; old progress without a level
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':390,'height':844},locale='ru-RU',service_workers='block'); p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U); p.wait_for_timeout(1200); p.get_by_text('Старт',exact=True).click(); p.wait_for_selector('.lv-first'); p.wait_for_timeout(500); p.screenshot(path=S+'x-first.png'); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').first.click(); p.wait_for_selector('.ls-go'); p.wait_for_timeout(400); p.screenshot(path=S+'x-home.png'); print('welcome ok')
    bad=0;n=0
    for l,k in dict(A1=30,A2=40,B1=31,B2=25,C1=21,C2=14).items():
        for i in range(1,k+1):
            p.goto(U+f'#/course/{l}/{i}'); p.wait_for_timeout(60)
            t=p.locator('.ls-step').count(); o=p.evaluate("[...document.querySelectorAll('.ls *')].filter(e=>e.getBoundingClientRect().right>innerWidth-15).length"); n+=1
            if t!=4 or o: bad+=1; print('BAD',l,i,t,o)
            p.goto(U+f'#/words/lesson/{l}/{i}'); p.wait_for_selector('.vs-line',timeout=8000); m=p.locator('.vs-line').count()
            if m<(4 if l=='C2' else 10): print('few words',l,i,m)
    print('lessons',n,'bad',bad,errs)
    # someone who used the old version: progress is there, level is not
    PUT="""([k,v])=>new Promise(r=>{const q=indexedDB.open('accent-lab');q.onsuccess=()=>{const s=q.result.transaction('kv','readwrite').objectStore('kv');const w=v===null?s.delete(k):s.put(v,k);w.onsuccess=()=>r(1)}})"""
    p.evaluate(PUT,['plan',None]); p.evaluate(PUT,['sounds',{'i':{'stages':{'learn':True},'words':{},'sentences':{},'mastered':5,'testLast':90}}]); p.evaluate(PUT,['known',{'A1|get|v':1}]); p.goto(U+'#/words'); p.reload(); p.wait_for_selector('.hero'); p.wait_for_timeout(600); print('old user words:',p.inner_text('.hero-meter'))
    p.goto(U+'#/home'); p.wait_for_selector('.lv-first'); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').nth(2).click(); p.wait_for_selector('.ls-step'); print('old user first sound:',p.locator('.ls-step').first.inner_text().replace('\n',' '))
    p.goto(U+'#/words/practice'); p.wait_for_timeout(500); print('old address',p.locator('.hero').count()); print(errs); b.close()
