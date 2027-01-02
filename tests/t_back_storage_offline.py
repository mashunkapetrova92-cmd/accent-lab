"""checks of the fixes of 2 Jan: back, streak, storage, offline texts, slow network, failed saving"""
import os,shutil,subprocess,time,json,re,threading,http.server,socketserver
from playwright.sync_api import sync_playwright
import wkfix
U='http://localhost:8097/'; ROOT='/home/claude/dist-next'
class S: slow=0; fail=''; 
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a): super().__init__(*a,directory=ROOT)
    def log_message(s,*a): pass
    def do_GET(s):
        if S.slow and s.path.split('?')[0] in('/','/index.html'): time.sleep(S.slow)
        if S.fail and S.fail in s.path: s.send_error(503); return
        super().do_GET()
socketserver.ThreadingTCPServer.allow_reuse_address=True; srv=socketserver.ThreadingTCPServer(('',8097),H); srv.daemon_threads=True; threading.Thread(target=srv.serve_forever,daemon=True).start()
errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m)
PUT="""([k,v])=>new Promise(r=>{const q=indexedDB.open('accent-lab');q.onsuccess=()=>{const d=q.result,t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>{d.close();r(1)}}})"""
GET="""k=>new Promise(r=>{const q=indexedDB.open('accent-lab');q.onsuccess=()=>{const d=q.result,g=d.transaction('kv').objectStore('kv').get(k);g.onsuccess=()=>{d.close();r(g.result)}}})"""
with sync_playwright() as pw:
    wk=os.environ.get('E')=='wk'; b=pw.webkit.launch() if wk else pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def ctx(lang='ru',sw='allow'):
        c=b.new_context(viewport={'width':375,'height':740},service_workers=sw); c.add_init_script(f'sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","{lang}")'); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); return c,p
    h=lambda p:p.evaluate('location.hash')
    c,p=ctx(sw='block'); p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.locator('.lt-other .btn').last.click(); p.wait_for_selector('.home')
    # back
    p.locator('.home-link').first.click(); p.wait_for_timeout(300); p.locator('.g-row').nth(2).click(); p.wait_for_timeout(300); a=h(p); p.locator('.ls-step').nth(1).click(); p.wait_for_timeout(400)
    p.go_back(); p.wait_for_timeout(400); ok(h(p)==a,'browser back '+h(p)); p.locator('.icon-btn').first.click(); p.wait_for_timeout(400); ok(h(p)=='#/course','button back '+h(p)); p.locator('.icon-btn').first.click(); p.wait_for_timeout(400); ok(h(p) in('#/home',''),'home '+h(p))
    p.locator('.nav a').nth(3).click(); p.wait_for_timeout(300); p.locator('.g-row').first.click(); p.wait_for_timeout(500); p.reload(); p.wait_for_timeout(900); p.locator('.icon-btn').first.click(); p.wait_for_timeout(400); ok(h(p)=='#/grammar','back after reload '+h(p))
    q=c.new_page(); q.goto(U+'#/grammar/a1-be'); q.wait_for_timeout(900); q.locator('.icon-btn').first.click(); q.wait_for_timeout(400); ok(h(q)=='#/grammar','direct link back '+h(q)); q.locator('.g-row').first.click(); q.wait_for_timeout(500); q.go_back(); q.wait_for_timeout(300); q.locator('.g-row').first.click(); q.wait_for_timeout(400); q.locator('.icon-btn').first.click(); q.wait_for_timeout(300); ok(h(q)=='#/grammar','again '+h(q)); q.close()
    # streak: yesterday and the day before studied, today only half a minute
    d=p.evaluate("()=>[0,1,2].map(n=>{const d=new Date();d.setDate(d.getDate()-n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})")
    p.evaluate(PUT,['activity',{d[0]:30,d[1]:300,d[2]:300}]); p.goto(U+'#/home'); p.reload(); p.wait_for_selector('.home'); p.wait_for_timeout(700); t=p.inner_text('.home'); ok('2' in re.search(r'(подряд[^\n]*)',t).group(1),'streak '+re.search(r'([^\n]*подряд[^\n]*)',t).group(1))
    # the connection to the storage is closed by the system
    p.add_init_script("const o=IDBFactory.prototype.open;window.__dbs=[];IDBFactory.prototype.open=function(...a){const r=o.apply(this,a);r.addEventListener('success',()=>window.__dbs.push(r.result));return r}")
    p.goto(U+'#/words/sort/A1'); p.reload(); p.wait_for_selector('.g-judge'); p.evaluate('window.__dbs.forEach(d=>d.close())'); w=p.inner_text('.vs-card h2'); p.locator('.g-judge .yes').click(); p.wait_for_timeout(500); k=p.evaluate(GET,'known'); ok(any('|'+w+'|' in x for x in k or {}),'saved after the connection was lost')
    c.close()
    if not wk:
        # offline texts: saved, a new version with other texts, still there
        c,p=ctx(); p.goto(U+'#/settings'); p.wait_for_timeout(4000); S.fail='.slow-'; 
        p.goto(U+'#/home'); p.wait_for_timeout(300); p.locator('.lt-other .btn').last.click(); p.goto(U+'#/settings'); p.wait_for_timeout(800)
        p.evaluate("""()=>navigator.serviceWorker.ready.then(r=>r.active.postMessage({type:'cache-all',urls:['data/stories/a1-my-family.json','data/stories/nosuch.json','audio/nosuch.mp3'].map(x=>new URL(x,location.href).href)}))"""); p.wait_for_timeout(200); S.fail=''
        st=p.evaluate("""()=>new Promise(async r=>{navigator.serviceWorker.addEventListener('message',e=>{if(e.data.type==='cache-progress'&&e.data.done===3)r(e.data)});(await navigator.serviceWorker.ready).active.postMessage({type:'cache-all',urls:['data/stories/index.json','data/stories/nosuch.json','audio/nosuch.mp3'].map(x=>new URL(x,location.href).href)})})"""); ok(st['failed']==2,'failures counted '+str(st))
        ids=[s['id'] for s in json.load(open(ROOT+'/data/stories/index.json'))][:3]
        p.evaluate("""async ids=>{const c=await caches.open('data-oldversion');for(const i of ids)await c.put(new URL('data/stories/'+i+'.json',location.href).href,new Response('{}'))}""",ids)
        # a "new version": the worker file changes
        sw=open(ROOT+'/sw.js').read(); open(ROOT+'/sw.js','w').write(sw.replace("const VERSION = '","const VERSION = 'x"))
        try:
            p.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update())"); p.wait_for_timeout(9000)
            k=p.evaluate("async()=>{const o={};for(const n of await caches.keys())o[n]=(await(await caches.open(n)).keys()).length;return o}"); print(k); dn=[n for n in k if n.startswith('data-')]; ok(len(dn)==1 and k[dn[0]]>=3,'texts saved again for the new version')
        finally: open(ROOT+'/sw.js','w').write(sw)
        S.slow=12; t0=time.time(); p.goto(U+'#/home',wait_until='commit'); p.reload(wait_until='domcontentloaded'); p.wait_for_selector('.home',timeout=20000); ok(time.time()-t0<11,f'slow server: open in {time.time()-t0:.1f} s'); S.slow=0
        c.close()
        # Spanish: the finished sentence has no instruction in it
        c,p=ctx('es','block'); G=[(L,t) for L in('A1','A2','B1') for t in json.load(open(f'{ROOT}/data/grammar/{L}.json')) if any(x['k']=='t' and re.search(r' (Use|Choose|Add) [^.]*\.',x['q']) for x in t['x'])]; print('topics with instructions',[t['id'] for _,t in G][:9])
        t=G[0][1]; p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.evaluate(PUT,['grammar',{t['id']:{'read':True}}]); p.goto(U+'#/grammar/'+t['id']); p.reload(); p.wait_for_selector('.g-exercise')
        for _ in range(60):
            if p.locator('.g-type').count():
                q=p.inner_text('.g-q'); p.fill('.g-type input','x'); p.locator('.g-type button').click(); p.wait_for_selector('.g-answer'); a=p.inner_text('.g-answer')
                if re.search(r'Usa|Elige|Agrega',q): ok(not re.search(r'Usa|Elige|Agrega',a),'es answer: '+a+'  <- '+q.replace('\n',' ')); break
            elif p.locator('.g-opt').count(): p.locator('.g-opt').first.click()
            elif p.locator('.g-tap').count(): p.locator('.g-tap button').first.click()
            elif p.locator('.g-basket').count():
                while p.locator('.g-basket:not([disabled])').count(): p.locator('.g-basket').first.click(); p.wait_for_timeout(20)
            elif p.locator('.g-tiles').count():
                while p.locator('.g-tiles .g-tile:not([disabled])').count(): p.locator('.g-tiles .g-tile:not([disabled])').first.click()
                p.locator('.g-exercise > .btn.dark').click()
            p.wait_for_selector('.g-feedback'); p.click('.g-feedback .btn.dark'); p.wait_for_timeout(40)
    b.close()
print('errors',errs)
