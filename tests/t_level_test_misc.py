# an old user with a level and older data; the level test offline after the app has been opened once; the sheet button; the 30-day reminder
from playwright.sync_api import sync_playwright
U='http://localhost:8099/'; errs=[]
SET="""([k,v])=>new Promise(r=>{const o=indexedDB.open('accent-lab');o.onsuccess=()=>{const t=o.result.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>{o.result.close();r()}}})"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':375,'height':720},device_scale_factor=2,locale='ru-RU'); c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'#/home'); p.wait_for_timeout(1500); p.evaluate(SET,['plan',{'level':'A2','sounds':{},'done':{}}]); p.reload(); p.wait_for_timeout(1500)
    print('home:',p.locator('.lv-chip').inner_text(),'| row:',p.locator('.g-row.sec').last.inner_text().replace('\n',' / '))
    p.locator('.lv-chip').click(); p.wait_for_timeout(300); p.screenshot(path='shots/lt2-sheet.png'); p.locator('.sheet .btn').click(); p.wait_for_timeout(400); print('sheet ->',p.url[-6:])
    p.wait_for_timeout(4000); c.set_offline(True); p.reload(); p.wait_for_timeout(1500)
    p.locator('.lt-main').click(); p.wait_for_timeout(900); print('offline first question:',p.locator('.lt-n').count() and p.locator('.lt-q').count(), p.locator('.notice').all_inner_texts())
    for _ in range(4): p.locator('.g-opt').first.click(); p.locator('.lt-foot .primary').click(); p.wait_for_timeout(60)
    p.locator('.lt-listen .play').click(); p.wait_for_timeout(1500); print('offline listening:',[t for t in p.locator('.toast').all_inner_texts()]); c.set_offline(False)
    p.evaluate(SET,['ltest',[{'t':1790000000000,'v':3,'seed':5,'a':[0]*12+[1]*3,'th':2.3,'level':'B1'}]]); p.evaluate(SET,['lrun',None]); p.goto(U+'#/home'); p.reload(); p.wait_for_timeout(1500)
    print('reminder:',p.locator('.g-row.sec').last.inner_text().replace('\n',' / '))
    p.goto(U+'#/test'); p.wait_for_timeout(600); p.screenshot(path='shots/lt2-hist.png')
    b.close()
print('errors',errs)
