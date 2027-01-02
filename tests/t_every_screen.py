import wkfix
"""every screen in a language: page errors, console errors, failed requests, missing keys, a11y basics"""
import sys,json,re,collections
from playwright.sync_api import sync_playwright
U='http://localhost:8099/'; lang,W=sys.argv[1],int(sys.argv[2]); D='/home/claude/dist-next/data/'
J=lambda f:json.load(open(D+f))
S=[n['id'] for n in J('sounds.json')['nodes']]; G=[t['id'] for L in 'A1 A2 B1 B2 C1 C2'.split() for t in J(f'grammar/{L}.json')]
P=[u['id'] for l in J('phrasal/index.json').values() for u in l]; I=[u['id'] for l in J('irregular/index.json').values() for u in l]; T=[s['id'] for s in J('stories/index.json')]
R=['home','course','sounds','words','grammar','phrasal','irregular','reading','progress','settings','test','course/B1/3','words/sort/A1','words/lesson/C2/5','nosuch','sounds/zzz','grammar/zzz','reading/zzz','phrasal/zzz','irregular/zzz','test/result/1','words/practice/training','words/practice/pairs']
R+=['sounds/'+x for x in S]+['grammar/'+x for x in G]+['phrasal/'+x for x in P]+['irregular/'+x for x in I]+['reading/'+x for x in T[::int(sys.argv[3]) if len(sys.argv)>3 else 10]]
R+=[f'grammar/game/{g}/{l}' for g in('rush','bet','ladder','mistakes') for l in('A1','C2')]+[f'phrasal/game/{g}/B1' for g in('pairs','speed','rain','particle','mistakes')]+[f'irregular/game/{g}/B1' for g in('pairs','speed','rain','mistakes','form')]
errs=collections.Counter(); bad=[]
with sync_playwright() as pw:
    b=(pw.webkit.launch() if __import__('os').environ.get('E')=='wk' else pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])); c=b.new_context(viewport={'width':W,'height':740},service_workers='block'); c.add_init_script(f'sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","{lang}")')
    p=c.new_page(); cur=['']
    p.on('pageerror',lambda e:errs.update([f'{cur[0]} page {str(e)[:150]}'])); p.on('console',lambda m:errs.update([f'{cur[0]} console {m.text[:150]}']) if m.type in('error','warning') else None)
    p.on('response',lambda r:errs.update([f'{cur[0]} http {r.status} {r.url}']) if r.status>=400 else None)
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.locator('.lt-other .btn').last.click(); p.wait_for_timeout(500)
    for r in R:
        cur[0]=r; p.goto(U+'#/'+r); p.wait_for_timeout(230)
        x=p.evaluate("""()=>{const w=innerWidth,q=s=>[...document.querySelectorAll(s)];return {t:document.querySelector('#root').innerText,
          hid:q('#root *').filter(e=>{const s=getComputedStyle(e);return s.overflowX!=='visible'&&e.scrollWidth>e.clientWidth+1&&e.clientWidth>0&&s.textOverflow!=='ellipsis'&&!e.matches('.chips')}).slice(0,3).map(e=>e.className+' '+e.scrollWidth+'>'+e.clientWidth),over:document.documentElement.scrollWidth>w+1?[...document.querySelectorAll('#root *')].filter(e=>e.getBoundingClientRect().right>w+1).slice(0,2).map(e=>e.className+':'+e.textContent.slice(0,30)):[],
          cut:q('button,h1,h2,h3,td,th,.pill').filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth>0&&getComputedStyle(e).display!='inline').slice(0,3).map(e=>e.className+':'+e.textContent.slice(0,40)),
          noname:q('button,a,input,select').filter(e=>!(e.innerText||'').trim()&&!e.getAttribute('aria-label')&&!e.labels?.length&&!e.placeholder).slice(0,3).map(e=>e.outerHTML.slice(0,90)),
          dis:q('.play:disabled').length, skel:q('.skeleton').length, err:q('.notice.bad').map(e=>e.innerText.slice(0,80))}}""")
        z=re.findall(r'\{\d.*?\}|undefined|NaN|\[object|null',x['t'])
        cy=lang!='ru' and re.findall('[а-яё]{3,}',x['t'].replace('Русский',''),re.I)
        if x['over'] or x['hid'] or x['cut'] or x['noname'] or z or cy or x['dis'] or x['skel'] or x['err'] or len(x['t'])<60: bad.append(r); print(r,{k:v for k,v in x.items() if k!='t' and v},z,cy and cy[:3],len(x['t']))
    print(lang,W,len(R),'screens, flagged',len(bad)); print('errors',dict(errs)); b.close()
