# hard words of the texts: python3 gl1.py <ru|en> <width> <texts per level>; every underlined word is opened, its card must be complete and inside the screen
import sys,json,re,glob,os
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/';D='/home/claude/dist-next/data/stories/'
LANG=sys.argv[1];W=int(sys.argv[2]);NT=int(sys.argv[3]);errs=[];bad=0;n=0;hs=[]
by={}
for f in sorted(glob.glob(D+'*.json')):
    if f.endswith('index.json'): continue
    s=json.load(open(f)); by.setdefault(s['level'],[]).append(s)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':740},device_scale_factor=2,has_touch=True,locale='ru-RU' if LANG=='ru' else 'en-US',service_workers='block'); c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    for L in by:
        step=max(1,len(by[L])//NT)
        for s in by[L][::step][:NT]:
            p.goto(U+'#/reading/'+s['id']); p.wait_for_selector('.passage'); p.wait_for_timeout(120)
            if n==0: print('hint:',p.locator('.gl-hint').all_inner_texts()); p.screenshot(path=S+f'gl-{LANG}-first.png')
            seen=0
            for k in range(len(s['paragraphs'])):
                p.keyboard.press('Escape'); p.locator('.para-dots button').nth(k).click(); p.wait_for_timeout(40)
                q=p.locator('.tok.gl'); m=q.count(); seen+=m
                for j in range(m):
                    p.keyboard.press('Escape'); q.nth(j).click(); x=p.evaluate("()=>{const c=document.querySelectorAll('.gl-card');if(c.length!==1)return null;const r=c[0].getBoundingClientRect(),d=document.querySelector('.read-dock').getBoundingClientRect();return {t:c[0].innerText,l:r.left,r:r.right,top:r.top,b:r.bottom,h:r.height,dock:d.top,ov:c[0].scrollWidth>c[0].clientWidth}}"); n+=1
                    if not x: print('NO CARD',s['id'],k,j); bad+=1; continue
                    hs.append(x['h'])
                    t=x['t']; cy=bool(re.search('[а-яё]',t,re.I))
                    if x['l']<-1 or x['r']>W+1 or x['ov'] or len(t.split('\n'))<4 or 'undefined' in t or cy!=(LANG=='ru'): print('BAD',s['id'],k,x); bad+=1
                    if x['b']>x['dock'] and x['top']>60: print('UNDER DOCK',s['id'],k,j,round(x['b']-x['dock']))
                    if j==min(2,m-1) and k==0: (p.wait_for_timeout(300),p.screenshot(path=S+f'gl-{LANG}-{L}.png'))
            want=sum(len(g['i']) for g in s['gloss'])
            if seen!=want: print('COUNT',s['id'],seen,want); bad+=1
    p.locator('.gl-more').first.click() if p.locator('.gl-more').count() else None; p.wait_for_timeout(500); print('sheet',p.locator('[role=dialog]').count(),p.locator('.gl-card').count()); p.screenshot(path=S+f'gl-{LANG}-sheet.png'); p.keyboard.press('Escape'); p.wait_for_timeout(400)
    p.goto(U+'#/reading/a1-a-busy-mom'); p.wait_for_selector('.tok.gl'); p.locator('.tok.gl').first.click(); assert p.locator('.gl-card').count()==1; p.locator('.gl-card .play').click(); p.wait_for_timeout(400); print('playing',p.locator('.gl-card .playing').count()); p.locator('.title-sm').click(); print('closed',p.locator('.gl-card').count()==0,'hint gone',p.locator('.gl-hint').count()==0)
    p.locator('.tok:not(.gl)').nth(1).click(); p.wait_for_timeout(300); print('plain word -> sheet',p.locator('.gl-card').count(),p.locator('[role=dialog]').count())
    print(n,'cards, bad',bad,'height',min(hs),max(hs),'errors',errs); b.close()
