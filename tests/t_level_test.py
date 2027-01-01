"""Level test from the start page to the result. lt1.py <lang> <W> <H> <mode: key|dunno|LEVEL>"""
import sys, json, random
from playwright.sync_api import sync_playwright
lang, W, H, mode = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
LV='A1 A2 B1 B2 C1 C2'.split(); U='http://localhost:8099/'; errs=[]; tag=f'lt-{lang}-{W}-{mode}'; random.seed(3)
def shot(p,n): p.screenshot(path=f'/home/claude/shots/{tag}-{n}.png')
def over(p,w):
    d=p.evaluate("document.documentElement.scrollWidth-innerWidth")
    if d>0: errs.append(f'wider by {d}: {w}')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    c=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,locale='ru-RU' if lang=='ru' else 'en-US')
    c.add_init_script(f'localStorage.setItem("accentlab.lang","{lang}")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append('page '+str(e))); p.on('console',lambda m:m.type=='error' and errs.append('console '+m.text))
    p.goto(U); p.wait_for_timeout(1200); shot(p,'welcome')
    p.evaluate("""()=>{const b=[...document.querySelectorAll('#welcome button,#welcome a')].find(x=>/старт|start/i.test(x.textContent));b.click()}"""); p.wait_for_timeout(1200)
    shot(p,'first'); over(p,'first')
    p.locator('.lt-main').click(); p.wait_for_timeout(700)
    def run(): return p.evaluate("""()=>new Promise(r=>{const q=Promise.resolve().then(()=>{const o=indexedDB.open('accent-lab');o.onsuccess=()=>{const db=o.result,s='kv',g=db.transaction(s).objectStore(s).get('lrun');g.onsuccess=()=>{r(g.result);db.close()}}})})""")
    st=run(); v=st['v']; data=json.load(open(f'/home/claude/dist-next/data/test/{v}.json')); print('variant',v)
    cut=LV.index(mode) if mode in LV else None
    i=0
    while i<30:
        if p.locator('.lt-stop').count():
            shot(p,'stop'); over(p,'stop')
            if mode=='dunno': p.locator('.lt-stop .primary').click(); break
            p.locator('.lt-stop .btn:not(.primary)').click(); p.wait_for_timeout(100)
        q=data[i]
        if q['q'].split('___')[0].strip()[:25] not in p.locator('.lt-q').inner_text(): errs.append(f'question {i} not shown')
        n=p.locator('.lt-n').inner_text(); assert n==f'{i+1}/30',n
        over(p,f'q{i}')
        if i in (0,3,4,28,29): shot(p,f'q{i+1}')
        if q['k']=='l' and i==4:
            p.locator('.lt-listen .play').click(); p.wait_for_timeout(700)
            if not p.locator('.lt-listen .play.playing').count(): errs.append('no sound')
        if q['k']=='l' and i==9 and mode=='key': p.locator('.lt-listen button:not(.play)').click(); p.wait_for_timeout(100); shot(p,'text')
        good= mode=='key' or (cut is not None and LV.index(q['l'])<=cut)
        if mode=='dunno' or (not good and random.random()<.4): p.locator('.lt-foot .btn').first.click()
        else:
            o=q['o'][0] if good else random.choice(q['o'])
            p.locator('.g-opt').filter(has_text=o).filter(has=p.locator(f'xpath=self::*[normalize-space(.)={json.dumps(o)}]')).first.click() if False else p.evaluate("o=>[...document.querySelectorAll('.g-opt')].find(x=>x.textContent===o).click()",o)
            p.wait_for_timeout(40)
            if i in (0,28): shot(p,f'q{i+1}s')
            # the last option must not be hidden behind the buttons when scrolled to the end
            p.evaluate("scrollTo(0,1e6)"); p.wait_for_timeout(30)
            a,bx=p.evaluate("[[...document.querySelectorAll('.g-opt')].pop().getBoundingClientRect().bottom,document.querySelector('.lt-foot .btn').getBoundingClientRect().top]")
            if a>bx: errs.append(f'option behind buttons q{i+1} {a}>{bx}')
            p.locator('.lt-foot .primary').click()
        p.wait_for_timeout(60); i+=1
        if i==12:  # interrupted: closed, page reloaded, continued from the first screen
            p.reload(); p.wait_for_timeout(900)
            if p.locator('.lt-n').inner_text()!='13/30' and not p.locator('.lt-stop').count(): errs.append('lost after reload')
            p.goto(U+'#/home'); p.wait_for_timeout(500); shot(p,'cont'); p.locator('.lt-main').click(); p.wait_for_timeout(400)
    p.wait_for_timeout(900); shot(p,'result'); over(p,'result'); p.screenshot(path=f'/home/claude/shots/{tag}-resultfull.png',full_page=True)
    lv=p.locator('.lt-big').inner_text(); print('result',lv, p.locator('.lt-scale i').get_attribute('style'))
    if p.locator('.fold summary').count(): p.locator('.fold summary').click(); p.wait_for_timeout(200); p.locator('.fold').scroll_into_view_if_needed(); over(p,'mistakes'); shot(p,'mistakes')
    if p.locator('.g-row .lv-code').count():
        p.evaluate("scrollTo(0,0)"); r=p.locator('.g-row').filter(has=p.locator('.lv-code')).first; r.click(); p.wait_for_timeout(700)
        if '/grammar/' not in p.url or not p.locator('h1').count(): errs.append('rule link '+p.url)
        p.go_back(); p.wait_for_timeout(600)
    p.locator('.lt-main').click(); p.wait_for_timeout(900); shot(p,'home'); over(p,'home')
    if lv not in p.locator('.lv-chip').inner_text(): errs.append('level not set')
    for s,sel in (('words','.lv-tabs'),('grammar','.lv-tabs'),('reading','.lv-tabs'),('phrasal','.lv-tabs'),('irregular','.lv-tabs')):
        p.goto(U+f'#/{s}'); p.wait_for_timeout(600); t=p.locator(sel+' [aria-selected=true]').first
        if s=='irregular' : print('irregular at',t.inner_text() if t.count() else '-'); continue
        if t.inner_text()!=lv: errs.append(f'{s} opens at {t.inner_text()}')
    p.goto(U+'#/home'); p.wait_for_timeout(500); p.evaluate("scrollTo(0,1e6)"); p.wait_for_timeout(200); shot(p,'row')
    p.locator('.g-row.sec').last.click(); p.wait_for_timeout(500); shot(p,'again'); over(p,'again')
    p.locator('.lt-main').click(); p.wait_for_timeout(500); v2=run()['v']
    if v2==v: errs.append('same variant again')
    p.goto(U+'#/progress'); p.wait_for_timeout(900); over(p,'progress'); p.locator('.lt-sign').scroll_into_view_if_needed(); shot(p,'progress')
    b.close()
print('errors',errs)
