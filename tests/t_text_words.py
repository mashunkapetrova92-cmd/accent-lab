import json,re,sys,time,random
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/';D='/home/claude/dist-next/data/'
LANG=sys.argv[1]; LEVEL=sys.argv[2]; W=int(sys.argv[3]) if len(sys.argv)>3 else 375; H=int(sys.argv[4]) if len(sys.argv)>4 else 740; tag=f'{LANG}{W}'
words=json.load(open(D+'vocab/texts.json')); rt=json.load(open(D+'ru/gloss.json')); ru={x['w']+'|'+x['d']:rt.get(x['w']+'|'+x['d'],'') for x in words}
for l in 'A1 A2 B1 B2 C1 C2'.split():
    r=json.load(open(D+f'ru/vocab-{l}.json'))
    for x in json.load(open(D+f'vocab/{l}.json')): words.append(x); ru[x['w']+'|'+x['d']]=r[x['w']+'|'+x['p']]
def full(x): return ru[x['w']+'|'+x['d']] if LANG=='ru' else x['d']
def brief(x):
    if LANG=='ru': return full(x)
    d=x['d']; return re.sub(r'(?:;|, usually) .*$','',d) if len(d)>46 else d
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    c=b.new_context(viewport={'width':W,'height':H},locale='ru-RU' if LANG=='ru' else 'en-US',service_workers='block',has_touch=True); c.add_init_script(f'try{{sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.vlevel","{LEVEL}")}}catch(e){{}}')
    p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    n=[0]
    def shot(name): p.screenshot(path=S+f't-{tag}-{name}.png'); 
    def over(name):
        o=p.evaluate("()=>[document.documentElement.scrollWidth-innerWidth,[...document.querySelectorAll('#root *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.chips')}).slice(0,3).map(e=>e.className+':'+(e.textContent||'').slice(0,30))]")
        if o[0]>0 or o[1]: print('OVERFLOW',name,o)
        t=p.inner_text('#root'); x=re.findall(r'\{\d.*?\}|undefined|NaN',t); 
        if x: print('BROKEN',name,x)
        if LANG=='en' and re.search('[а-яё]',t,re.I): print('CYR',name)
    # learn: words from texts, the first ten go to the set, the others to the queue
    import glob
    ks=[]; txt=[json.load(open(f)) for f in sorted(glob.glob(D+f'stories/*.json'))[int(sys.argv[5]) if len(sys.argv)>5 else 0:]]; txt=[t for t in txt if isinstance(t,dict) and t['level']==LEVEL]
    for t in txt:
        if len(ks)>=13: break
        p.goto(U+'#/reading/'+t['id']); p.wait_for_selector('.passage')
        for k in range(len(t['paragraphs'])):
            p.keyboard.press('Escape'); p.locator('.para-dots button').nth(k).click(); p.wait_for_timeout(40)
            for j in range(p.locator('.tok.gl').count()):
                p.keyboard.press('Escape'); p.locator('.tok.gl').nth(j).click(); q=p.locator('.gl-learn')
                if len(ks)<13 and q.get_attribute('aria-pressed')=='false':
                    q.click(); ks.append(q.inner_text()); p.wait_for_timeout(30)
                    if len(ks) in(1,11): p.wait_for_timeout(300); shot(f'learn{len(ks)}'); over('learn')
        if len(ks)>=13: p.keyboard.press('Escape'); p.locator('.para-dots .sum').click(); p.wait_for_timeout(200); shot('textend'); print('end',p.locator('.btn.dark').all_inner_texts())
    print(ks)
    p.goto(U+'#/words'); p.reload(); p.wait_for_selector('.vs-train'); p.wait_for_timeout(200); shot('7menu'); over('menu')
    p.evaluate("scrollTo(0,9999)"); p.wait_for_timeout(100); shot('8menu2'); q=p.locator('.vs-wait summary'); print('wait',q.inner_text()); q.click(); p.wait_for_timeout(200); over('wait'); p.locator('.vs-wait').screenshot(path=S+f't-{tag}-wait.png')
    p.locator('.vs-line .vs-x').first.click(); p.wait_for_timeout(300); print('after x',p.inner_text('.vs-count'),p.locator('.vs-wait summary').inner_text())
    L10=p.locator('.card.vs-result .vs-line'); mine=L10.locator('b').all_inner_texts(); set_=[x for x in words if x['w'] in mine and (full(x)) in L10.locator('.grow span').all_inner_texts()]
    byw={x['w']:x for x in set_}; print(len(mine),'set',len(set_),mine)
    seen=set()
    def answer(wrong=False):
        task=p.locator('.g-task span').first.inner_text(); kind='spell' if p.locator('.vs-letters').count() else 'mean' if p.locator('.vs-word').count() else 'listen' if p.locator('.vs-ear').count() else 'gap' if p.locator('.g-gap').count() else 'word'
        if kind not in seen: seen.add(kind); shot('q-'+kind)
        over('q-'+kind)
        if kind=='spell':
            m=p.inner_text('.vs-ask'); x=[x for x in set_ if full(x)==m][0]
            for ch in re.sub('[^a-z]','',x['w'].lower()):
                p.locator('.vs-letters .g-tile:not([disabled])',has_text=re.compile(f'^{ch}$')).first.click()
        else:
            opts=p.locator('.g-opt').all_inner_texts()
            if len(opts)!=4: print('OPTS',len(opts),opts)
            if len(set(opts))<len(opts): print('DUP',opts)
            if kind=='mean': good=brief(byw[p.inner_text('.vs-word h2')])
            elif kind=='word': m=p.inner_text('.vs-ask'); good=[x for x in set_ if full(x)==m][0]['w']
            elif kind=='gap': m=p.inner_text('.vs-hint'); good=[x for x in set_ if full(x)==m][0]['w']
            else: good=[o for o in opts if any(brief(x)==o and x.get('c') for x in set_)][0]
            if good not in opts: print('NO RIGHT',kind,good,opts)
            pick=good if not wrong else [o for o in opts if o!=good][0]
            p.locator('.g-opt').nth(opts.index(pick)).click()
        p.wait_for_selector('.g-feedback'); p.wait_for_timeout(60)
        if kind+'fb' not in seen: seen.add(kind+'fb'); p.wait_for_timeout(300); shot('f-'+kind)
        ok='ok' in p.get_attribute('.g-feedback','class'); p.click('.g-feedback .btn.dark'); p.wait_for_timeout(30); return ok,kind
    # training
    p.goto(U+'#/words/practice/training'); p.wait_for_selector('.g-exercise'); steps=0; bad=0
    while not p.locator('.g-title.words').count():
        steps+=1
        if p.locator('.vs-card').count():
            if 'card' not in seen: seen.add('card'); p.wait_for_timeout(300); shot('card')
            over('card'); p.click('.g-exercise > .btn'); p.wait_for_timeout(30); continue
        ok,k=answer(wrong=steps==9)
        if not ok: bad+=1
        if steps>90: print('LOOP'); break
    p.wait_for_timeout(500); shot('trainend'); over('trainend'); print('training steps',steps,'bad',bad,p.inner_text('.g-big'),[l.count('on') for l in p.eval_on_selector_all('.vs-dots','els=>els.map(e=>[...e.children].map(i=>i.className).join(" "))')])
    for kind in ['spell','gap','listen']:
        p.goto(U+'#/words/practice/'+kind); p.wait_for_timeout(500)
        if not p.locator('.g-exercise').count(): print(kind,'not available'); continue
        j=0
        while not p.locator('.g-title.words').count() and j<40: answer(); j+=1
        print(kind,j,p.inner_text('.g-big'))
    p.goto(U+'#/words/practice/pairs'); p.wait_for_selector('.vs-pairs'); p.wait_for_timeout(200); shot('pairs'); over('pairs'); g=0
    while not p.locator('.g-title.words').count() and g<30:
        g+=1; w=p.locator('.vs-pairs .w:not([disabled])')
        if not w.count(): p.wait_for_timeout(200); continue
        t=w.first.inner_text(); w.first.click(); m=p.locator('.vs-pairs .m:not([disabled])'); ms=m.all_inner_texts()
        if g==1: m.nth((ms.index(brief(byw[t]))+1)%len(ms)).click(); p.wait_for_timeout(150); shot('pairsbad'); p.wait_for_timeout(600); continue
        m.nth(ms.index(brief(byw[t]))).click(); p.wait_for_timeout(60)
    p.wait_for_timeout(300); print('pairs',p.inner_text('.g-title.words').replace('\n',' | '))
    p.goto(U+'#/words/practice/speed'); p.wait_for_selector('.g-claim'); shot('speed'); over('speed'); t0=time.time(); r=0
    while time.time()-t0<75 and not p.locator('.g-title.words').count():
        w=p.inner_text('.g-claim b'); m=p.inner_text('.g-claim span'); ok=brief(byw[w])==m
        try:
            p.click('.g-judge .yes' if ok!=(r==3) else '.g-judge .no',timeout=800); r+=1
            if r==4: p.wait_for_selector('.g-feedback',timeout=2000); p.wait_for_timeout(300); shot('speedbad'); p.click('.g-feedback .btn.dark')
        except Exception as ex:
            if p.locator('.g-title.words').count(): break
            if p.locator('.g-feedback').count(): print('UNEXPECTED wrong',w,m); p.click('.g-feedback .btn.dark')
        p.wait_for_timeout(300)
    p.wait_for_timeout(300); print('speed',r,p.inner_text('.g-title.words').replace('\n',' | ')); shot('speedend')
    p.goto(U+'#/words/practice/rain'); p.wait_for_selector('.vs-drop'); p.wait_for_timeout(1500); shot('rain'); over('rain'); r=0; t0=time.time()
    while time.time()-t0<60 and not p.locator('.g-title.words').count():
        if p.locator('.g-opt:not([disabled])').count()<3: p.wait_for_timeout(100); continue
        w=p.inner_text('.vs-drop'); ms=p.locator('.g-opt').all_inner_texts(); 
        if len(ms)!=3: print('RAIN opts',ms)
        if r<10: p.locator('.g-opt').nth(ms.index(brief(byw[w]))).click(); r+=1; p.wait_for_timeout(500)
        else: p.wait_for_timeout(300)
        if p.locator('.vs-drop.no').count() and 'rainno' not in seen: seen.add('rainno'); shot('rainno'); over('rainno')
    p.wait_for_timeout(400); print('rain',p.inner_text('.g-title.words').replace('\n',' | '))
    p.goto(U+'#/words'); p.wait_for_selector('.vs-line'); p.wait_for_timeout(200); shot('menuend'); print('learned banner',p.locator('.vs-learned').count(), p.locator('.vs-learned').inner_text().replace('\n',' | ') if p.locator('.vs-learned').count() else '')
    if p.locator('.vs-learned').count():
        p.click('.vs-learned .btn'); p.wait_for_timeout(200); print('after move',p.locator('.vs-count').count(),p.locator('.how').count()); p.reload(); p.wait_for_timeout(700); print('after reload',p.locator('.vs-count').count(),p.locator('.hero').inner_text().replace(chr(10),' '),p.locator('.card.vs-result .vs-line b').all_inner_texts())
    print('errors',errs); b.close()
