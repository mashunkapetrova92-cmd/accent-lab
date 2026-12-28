import json,re
from playwright.sync_api import sync_playwright
from PIL import Image
U='http://localhost:8099/';S='/home/claude/shots/'
D='/home/claude/dist-next/data/grammar/'
exec(re.search(r"OV='''.*?'''",open('/home/claude/ru1.py').read(),re.S)[0]); exec(re.search(r"JS='''.*?'''",open('/home/claude/ru1.py').read(),re.S)[0])
T={t['id']:t for L in ['A1','A2','B1','B2','C1','C2'] for t in json.load(open(D+L+'.json'))}
ims=[]
def shot(p,n,full=False):
    f=S+'r3-'+n+'.png'; p.wait_for_timeout(250); p.screenshot(path=f,full_page=full); ims.append(f); o=[x for x in p.evaluate(OV) if not x.startswith('sr ')]; print(n,o)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    c=b.new_context(viewport={'width':375,'height':812},service_workers='block',locale='en-US')
    p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    # welcome page: English phone, choose Russian, press Start
    p.goto(U); p.wait_for_selector('#welcome'); p.wait_for_timeout(500); p.click('[data-lang=ru]'); p.click('#w-start'); p.wait_for_timeout(1500)
    print('after start:',p.inner_text('.home-title'),'| welcome gone:',p.query_selector('#welcome') is None, p.evaluate('document.documentElement.lang'))
    # settings: English and back
    p.goto(U+'#/settings'); p.click('text=English'); p.wait_for_timeout(1200); print('settings EN:',p.inner_text('.title-sm'),p.url); p.click('text=Русский'); p.wait_for_timeout(1200); print('settings RU:',p.inner_text('.title-sm'))
    # whole practice of a topic with every kind of exercise, some answers wrong
    seen=set()
    for id in ['b1-state','c1-inversion']:
        t=T[id]; p.goto(U+'#/grammar/'+id); p.wait_for_selector('.seg'); p.locator('.seg button').nth(1).click(); p.wait_for_selector('.g-exercise')
        nx=lambda s:re.sub(r'\s+',' ',s.replace('\xa0',' ')).strip()
        for step in range(40):
            if not p.query_selector('.g-exercise'): break
            if p.query_selector('.g-type'):
                k='t'; p.fill('.g-type input','zzz' if k not in seen else 'x'); p.click('.g-type button')
            elif p.query_selector('.g-tap'):
                k='f'; p.locator('.g-tap button').first.click()
            elif p.query_selector('.g-baskets'):
                k='s'
                while not p.query_selector('.g-feedback'): p.locator('.g-basket').first.click(); p.wait_for_timeout(40)
            elif p.query_selector('.g-tiles'):
                k='o'
                if 'o' not in seen: shot(p,'o0')
                while p.locator('.g-tiles button:not([disabled])').count(): p.locator('.g-tiles button:not([disabled])').first.click()
                p.locator('.g-exercise .btn.block').click()
            else:
                k='c'; p.locator('.g-opt').first.click()
            p.wait_for_selector('.g-feedback')
            if k not in seen: seen.add(k); shot(p,'ex-'+k)
            if step>13: break
            p.click('.g-feedback .btn.dark'); p.wait_for_timeout(50)
    # play menu, scene, games
    p.goto(U+'#/grammar/b1-past'); p.wait_for_selector('.seg'); p.locator('.seg button').nth(2).click(); shot(p,'menu')
    p.click('.g-game.scene'); p.wait_for_selector('.g-replies',timeout=5000)
    p.get_by_role('button',name=T['b1-past']['d']['l'][0]['o'][1],exact=True).click(); shot(p,'scene')
    p.goto(U+'#/grammar/game/ladder/B2'); p.wait_for_selector('.g-ladder-q'); shot(p,'ladder'); p.locator('.g-opt').first.click(); shot(p,'ladder2')
    p.goto(U+'#/grammar/game/bet/B2'); p.wait_for_selector('.g-stakes'); p.click('.g-stakes button >> nth=0'); shot(p,'bet'); p.click('.g-judge .yes'); shot(p,'bet2')
    p.goto(U+'#/grammar/game/rush/B2'); p.wait_for_selector('.g-title'); shot(p,'rush')
    # sound lesson, every stage
    p.goto(U+'#/sounds/i'); p.wait_for_selector('.stages')
    p.evaluate('scrollTo(0,620)'); shot(p,'learn')
    for k in range(1,6): p.locator('.stage-tab').nth(k).click(); p.wait_for_timeout(500); shot(p,'st%d'%k); print([x for x in p.evaluate(JS) if len(x)>14 or ' ' in x][:14])
    print(errs); b.close()
for k in range(0,len(ims),7):
    W=Image.new('RGB',(7*285,617),'#888')
    for i,f in enumerate(ims[k:k+7]):
        m=Image.open(f).convert('RGB').resize((285,617)); W.paste(m,(i*285,0))
    W.save(f'/home/claude/rr{k//7}.png')
print(len(ims))
