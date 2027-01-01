import sys,json,re
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/';D='/home/claude/dist-next/data/irregular/'
LANG=sys.argv[1];W=int(sys.argv[2]);LEVELS=sys.argv[3].split(',');errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':740},locale='ru-RU' if LANG=='ru' else 'en-US',service_workers='block'); c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    def over(n):
        o=p.evaluate("()=>{const a=[...document.querySelectorAll('#root *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.chips')}).slice(0,3).map(e=>e.className+':'+e.textContent.slice(0,40));const c=[...document.querySelectorAll('.iv-three b,.iv-three .ipa,.iv-table b,.g-opt,.nav a')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>'CUT '+e.textContent);const w=[...document.querySelectorAll('.iv-three b')].filter(e=>e.getBoundingClientRect().height>42).map(e=>'WRAP '+e.textContent);return [...a,...c,...w]}")
        t=p.inner_text('#root'); x=re.findall(r'\{\d.*?\}|undefined|NaN',t)
        if o or x: print('PROBLEM',n,o,x)
        if LANG=='en' and re.search('[а-яё]',t,re.I) and n!='settings': print('CYR',n)
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').filter(has_text=LEVELS[0]).first.click(); p.wait_for_selector('.g-row.sec'); ok(p.locator('.g-row.sec').count()==7,'six sections'); over('home'); p.wait_for_timeout(500); p.screenshot(path=S+f'i-{LANG}-home.png',full_page=True)
    first=True; seen=set()
    for L in LEVELS:
        for u in json.load(open(D+L+'.json')):
            by={v['w']:v for v in u['v']}; mean=lambda v:v['ru'] if LANG=='ru' else v['d']
            p.goto(U+f"#/irregular/{u['id']}"); p.wait_for_selector('.pv-card'); p.wait_for_timeout(350 if first else 30); over(u['id'])
            if first: p.screenshot(path=S+f'i-{LANG}-verbs.png',full_page=True)
            p.locator('.stage-next').click(); n=0
            while p.locator('.g-exercise').count() and n<80:
                n+=1; opts=p.locator('.g-opt').all_inner_texts()
                if p.locator('.vs-letters').count():
                    k='spell'; h=p.locator('.vs-ask').inner_text(); v=by[h.split(',')[0]]; f='p' if ('second' in h or 'вторая' in h) else 'pp'
                    if k not in seen: p.wait_for_timeout(300); p.screenshot(path=S+f'i-{LANG}-qspell.png')
                    for ch in v[f]: p.locator('.vs-letters .g-tile:not([disabled])',has_text=re.compile('^'+ch+'$')).first.click()
                else:
                    three=p.locator('.iv-three b').all_inner_texts()
                    if three and '?' not in three: k='verb'; g=mean(by[three[0]])
                    elif three: k='form'; g=by[three[0]][['w','p','pp'][three.index('?')]]
                    else:
                        k='gap'; h=p.locator('.vs-hint').inner_text(); v=by[h.split(',')[0]]; f=0 if ('second' in h or 'вторая' in h) else 1; g=v['e'][f].split('*')[1]
                    if g not in opts or len(set(opts))!=len(opts) or len(opts)<3: print('OPTS',u['id'],k,g,opts)
                    over(k)
                    if k not in seen: p.wait_for_timeout(300); p.screenshot(path=S+f'i-{LANG}-q{k}.png')
                    if n==2: g=[o for o in opts if o!=g][0]
                    p.locator('.g-opt').nth(opts.index(g)).click()
                p.wait_for_selector('.g-feedback')
                if k not in seen: seen.add(k); p.wait_for_timeout(350); p.screenshot(path=S+f'i-{LANG}-f{k}.png')
                p.click('.g-feedback .btn.dark'); p.wait_for_timeout(15)
            p.wait_for_timeout(80); r=re.sub(r'\s+',' ',p.locator('.card.stack').first.inner_text())[:70]
            p.reload(); p.goto(U+f"#/irregular/{u['id']}"); p.wait_for_selector('.seg'); p.locator('.seg button').nth(2).click(); 
            if first: p.wait_for_timeout(300); p.screenshot(path=S+f'i-{LANG}-games.png')
            p.locator('.vs-train').click(); p.wait_for_selector('.pv-bank'); ans=re.findall(r'\{([^}]+)\}',u['s']['x'])
            if first: p.wait_for_timeout(300); p.screenshot(path=S+f'i-{LANG}-story.png')
            over('story'); t=p.locator('.pv-bank button').all_inner_texts(); p.locator('.pv-bank button').nth([i for i,x in enumerate(t) if x!=ans[0]][0]).click()
            for a in ans:
                t=p.locator('.pv-bank button').all_inner_texts()
                if a not in t: print('STORY',u['id'],a,t); break
                p.locator('.pv-bank button').nth(t.index(a)).click(); p.wait_for_timeout(15)
            p.wait_for_timeout(80); print(u['id'],n,'|',r,'|',p.locator('.pv-story + .card').inner_text().replace('\n',' ')[:42])
            if first: p.wait_for_timeout(500); p.screenshot(path=S+f'i-{LANG}-storyend.png',full_page=True)
            first=False
    p.goto(U+'#/irregular'); p.wait_for_selector('.hero'); p.wait_for_timeout(400); over('list'); p.screenshot(path=S+f'i-{LANG}-list.png',full_page=True); print(p.inner_text('.hero').replace('\n',' | '))
    seg=p.locator('.seg button'); seg.nth(1).click(); p.wait_for_timeout(200); over('games'); p.screenshot(path=S+f'i-{LANG}-lgames.png'); ok(p.locator('.g-review').count()==1,'mistakes collected')
    seg.nth(2).click(); p.wait_for_selector('.iv-table'); p.wait_for_timeout(500); over('table'); p.screenshot(path=S+f'i-{LANG}-table.png'); print('table',p.locator('.iv-table > div').count())
    for q in (['брос','went','xx'] if LANG=='ru' else ['bro','went','xx']): p.fill('.search',q); p.wait_for_timeout(200); print('search',q,p.locator('.iv-table').inner_text().replace('\n',' ')[:110])
    for g in ['forms/'+LEVELS[0],'pairs/'+LEVELS[-1],'speed/'+LEVELS[-1],'rain/'+LEVELS[-1],'mistakes/all']:
        p.goto(U+'#/irregular/game/'+g); p.wait_for_timeout(900); over(g); p.screenshot(path=S+f"i-{LANG}-g{g.split('/')[0]}.png"); print(g,p.locator('.g-exercise,.g-arena').count())
    p.goto(U+f'#/irregular/game/speed/{LEVELS[0]}'); p.wait_for_timeout(600); allv={v['w']:v for u in json.load(open(D+LEVELS[0]+'.json')) for v in u['v']}
    for i in range(12):
        w,m=p.locator('.g-claim b').inner_text(),p.locator('.g-claim span').inner_text(); t=m==f"{allv[w]['p']}, {allv[w]['pp']}"; p.locator('.g-judge .yes' if t else '.g-judge .no').click(); p.wait_for_timeout(40)
        if p.locator('.g-feedback').count(): print('JUDGE',w,m); break
    print('speed score',p.inner_text('.g-score'))
    p.goto(U+'#/progress'); p.wait_for_timeout(700); over('progress'); p.screenshot(path=S+f'i-{LANG}-prog.png',full_page=True)
    p.goto(U+'#/words'); p.wait_for_timeout(500); p.locator('.home-link').nth(1).click(); p.wait_for_timeout(300); ok(p.url.endswith('/irregular'),'link from Words')
    p.goto(U+'#/settings'); p.wait_for_timeout(700); over('settings'); print('errors',errs); b.close()
