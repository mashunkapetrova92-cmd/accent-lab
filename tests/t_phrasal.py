import sys,json,re
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/';D='/home/claude/dist-next/data/phrasal/'
LANG=sys.argv[1];W=int(sys.argv[2]);LEVELS=sys.argv[3].split(',');errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m)
def brief(v):
    if LANG=='ru': return v['ru']
    d=v['d']; return re.sub(r'(?:;|, usually) .*$','',d) if len(d)>46 else d
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':740},locale='ru-RU' if LANG=='ru' else 'en-US',service_workers='block'); c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    def over(n):
        o=p.evaluate("()=>[...document.querySelectorAll('#root *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.chips')}).slice(0,3).map(e=>e.className+':'+e.textContent.slice(0,40))")
        t=p.inner_text('#root'); x=re.findall(r'\{\d.*?\}|undefined|NaN',t)
        if o or x: print('PROBLEM',n,o,x)
        if LANG=='en' and re.search('[а-яё]',t,re.I): print('CYR',n)
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').filter(has_text=LEVELS[0]).first.click(); p.wait_for_selector('.g-row.sec'); ok(p.locator('.g-row.sec').count()==7,'six sections'); over('home'); p.screenshot(path=S+f'p-{LANG}-home.png',full_page=True)
    first=True
    for L in LEVELS:
        us=json.load(open(D+L+'.json'))
        for u in us:
            p.goto(U+f"#/phrasal/{u['id']}"); p.wait_for_selector('.pv-card'); over(u['id'])
            if first or L in('B2','C2') and u is us[0]: p.screenshot(path=S+f'p-{LANG}-{L}-verbs.png',full_page=True)
            p.locator('.stage-next').click(); by={v['w']:v for v in u['v']}; n=0; seen=set(); wrong=0
            while p.locator('.g-exercise').count() and n<70:
                n+=1; h=p.locator('.vs-hint').inner_text() if p.locator('.vs-hint').count() else None; opts=p.locator('.g-opt').all_inner_texts()
                if len(set(opts))!=len(opts) or len(opts) not in(2,4): print('OPTS',u['id'],opts)
                mean=lambda v:v['ru'] if LANG=='ru' else v['d']
                if p.locator('.vs-word').count(): k='mean'; g=brief(by[p.inner_text('.vs-word h2')])
                elif p.locator('.vs-ear').count(): k='listen'; g=[o for o in opts if any(brief(v)==o for v in u['v'])][0]
                else:
                    v=[v for v in u['v'] if mean(v)==h]; 
                    if len(v)!=1: print('HINT',u['id'],h,len(v))
                    v=v[0]
                    if len(opts)==2: k='order'; g=v['o'][0]
                    elif p.locator('.pv-big').count(): k='part'; g=v['w'].split(' ',1)[1]
                    else: k='gap'; g=v['w']
                if g not in opts: print('NO RIGHT',u['id'],k,g,opts)
                if n==3: g=[o for o in opts if o!=g][0]
                if first and k not in seen: seen.add(k); over(k); p.screenshot(path=S+f'p-{LANG}-q{k}.png')
                p.locator('.g-opt').nth(opts.index(g)).click(); p.wait_for_selector('.g-feedback')
                if first and k+'f' not in seen: seen.add(k+'f'); p.wait_for_timeout(350); p.screenshot(path=S+f'p-{LANG}-f{k}.png')
                p.click('.g-feedback .btn.dark'); p.wait_for_timeout(15)
            p.wait_for_timeout(100); r=re.sub(r'\s+',' ',p.locator('.card.stack').first.inner_text())[:60]
            if p.locator('.celebrate, [class*=celeb]').count(): p.locator('.celebrate button, [class*=celeb] button').first.click() if p.locator('.celebrate button, [class*=celeb] button').count() else None
            if first: p.screenshot(path=S+f'p-{LANG}-res.png')
            p.reload(); p.goto(U+f"#/phrasal/{u['id']}"); p.wait_for_selector('.seg'); p.locator('.seg button').nth(2).click(); 
            if first: p.wait_for_timeout(200); p.screenshot(path=S+f'p-{LANG}-games.png')
            p.locator('.vs-train').click(); p.wait_for_selector('.pv-bank'); ans=re.findall(r'\{([^}]+)\}',u['s']['x']); low=lambda s:s[0].lower()+s[1:]
            if first: p.screenshot(path=S+f'p-{LANG}-story.png')
            over('story'); p.locator('.pv-bank button').nth(0 if p.locator('.pv-bank button').nth(0).inner_text()!=low(ans[0]) else 1).click()
            for a in ans: p.locator('.pv-bank button:not([disabled])',has_text=re.compile('^'+re.escape(low(a))+'$')).first.click(); p.wait_for_timeout(10)
            p.wait_for_timeout(100); s=p.locator('.pv-story + .card').inner_text().replace('\n',' ')
            if first: p.wait_for_timeout(500); p.screenshot(path=S+f'p-{LANG}-storyend.png',full_page=True)
            print(u['id'],n,'|',r,'|',s[:45]); first=False
    p.goto(U+'#/phrasal'); p.wait_for_selector('.hero'); p.wait_for_timeout(500); over('list'); p.screenshot(path=S+f'p-{LANG}-list.png',full_page=True); print(p.inner_text('.hero').replace('\n',' | '))
    p.locator('.seg.two button').nth(1).click(); p.wait_for_timeout(200); over('games'); p.screenshot(path=S+f'p-{LANG}-lgames.png'); ok(p.locator('.g-review').count()==1,'mistakes collected '+(p.inner_text('.g-review') if p.locator('.g-review').count() else '').replace('\n',' '))
    for g in ['particle/'+LEVELS[0],'pairs/'+LEVELS[-1],'speed/'+LEVELS[-1],'rain/'+LEVELS[-1],'mistakes/all']:
        p.goto(U+'#/phrasal/game/'+g); p.wait_for_timeout(900); over(g); p.screenshot(path=S+f"p-{LANG}-g{g.split('/')[0]}.png"); print(g,p.locator('.g-exercise,.g-arena').count())
    p.goto(U+'#/progress'); p.wait_for_timeout(700); over('progress'); p.screenshot(path=S+f'p-{LANG}-prog.png',full_page=True)
    p.goto(U+'#/words'); p.wait_for_timeout(500); p.locator('.home-link').first.click(); p.wait_for_timeout(300); ok(p.url.endswith('/phrasal'),'link from Words')
    p.goto(U+'#/settings'); p.wait_for_timeout(700); over('settings'); print('errors',errs); b.close()
