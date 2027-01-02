"""Languages: choice on the start page and in the settings, offline, moving from the published version. Port 8098 serves old, then new build."""
import os,shutil,subprocess,time,re
from playwright.sync_api import sync_playwright
R='/home/claude/swroot'; U='http://localhost:8098/accent-lab/'
shutil.rmtree(R,ignore_errors=True); os.makedirs(R)
def use(src):
    l=R+'/accent-lab'
    if os.path.islink(l): os.unlink(l)
    os.symlink(src,l)
OLD='/home/claude/accent-lab'; NEW='/home/claude/dist-next'
srv=None
def up():
    global srv; srv=subprocess.Popen(['python3','-m','http.server','8098'],cwd=R,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
def down(): srv.kill(); srv.wait(); time.sleep(.3)
errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m)
cy=lambda t:bool(re.search('[а-яё]',t,re.I))
caches_="async()=>{const o={};for(const n of await caches.keys()){const k=await(await caches.open(n)).keys();o[n]=[k.length,k.map(x=>x.url).filter(u=>/data\\/(ru|es)\\/|assets\\/(ru|es)-/.test(u)).length]}return o}"
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def page(loc,store=None):
        c=b.new_context(viewport={'width':375,'height':740},device_scale_factor=2,locale=loc); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); return c,p
    def start(p): p.locator('#welcome button, #welcome a').filter(has_text=re.compile('^(Start|Старт|Empezar|Начать)',re.I)).first.click(); p.wait_for_timeout(1500)
    use(NEW); up()
    for loc,l in (('es-AR','es'),('de-DE','en'),('ru-RU','ru')):
        c,p=page(loc); p.goto(U); p.wait_for_timeout(1500); ok(p.input_value('#w-lang')==l,f'start page {loc} -> {l}'); p.screenshot(path=f'shots/st-{l}.png')
        if l=='es':
            start(p); t=p.inner_text('#root'); ok('Vamos a ver tu nivel' in t,'Spanish after start'); p.wait_for_timeout(5000); print(p.evaluate(caches_))
            p.goto(U+'#/settings'); p.wait_for_timeout(800); p.select_option('.lang-pick select','ru'); p.wait_for_timeout(2500); t=p.inner_text('#root'); ok('Настройки' in t and '/settings' in p.url,'settings -> Russian'); ok(p.evaluate('document.documentElement.lang')=='ru','html lang'); p.wait_for_timeout(5000); print(p.evaluate(caches_))
            p.select_option('.lang-pick select','es'); p.wait_for_timeout(6000); ok('Ajustes' in p.inner_text('#root'),'settings -> Spanish'); print(p.evaluate(caches_))
            down(); p.reload(); p.wait_for_timeout(2500)
            if p.locator('#welcome').count() and p.locator('#welcome').is_visible(): start(p)
            for r,w in (('grammar','Gramática'),('grammar/b2-wish','B2'),('sounds','Vocales simples'),('phrasal','Phrasal'),('irregular','irregulares'),('words','Palabras')):
                p.goto(U+'#/'+r); p.wait_for_timeout(900); t=p.inner_text('#root'); ok(w in t and not cy(t),'offline '+r)
            up()
        if l=='en':
            p.select_option('#w-lang','es'); p.wait_for_timeout(1500); ok('Inglés americano' in p.inner_text('#welcome'),'start page -> Spanish'); start(p); p.wait_for_timeout(1500); ok('Vamos a ver' in p.inner_text('#root'),'app is Spanish')
        c.close()
    # from the published version: Russian user with progress
    use(OLD)
    c,p=page('ru-RU'); p.goto(U); p.wait_for_timeout(6000); start(p); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').filter(has_text='B1').first.click(); p.wait_for_timeout(2500); print('old',p.evaluate(caches_))
    use(NEW); p.reload(); p.wait_for_timeout(9000); p.reload(); p.wait_for_timeout(6000); t=p.inner_text('#root'); ok('B1' in t and cy(t),'update: Russian and level kept'); print('new',p.evaluate(caches_))
    down(); p.reload(); p.wait_for_timeout(2500); p.goto(U+'#/grammar'); p.wait_for_timeout(1200); t=p.inner_text('#root'); ok(cy(t) and 'Грамматика' in t,'offline after update'); p.goto(U+'#/sounds/i'); p.wait_for_timeout(1000); ok(cy(p.inner_text('#root')),'offline sound'); up()
    # the same, offline right after the new worker took over
    c.close(); b.close()
down(); print('errors',errs)
