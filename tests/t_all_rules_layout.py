import wkfix
import sys,json,re,glob
from playwright.sync_api import sync_playwright
U='http://localhost:8099/'; lang,W=sys.argv[1],int(sys.argv[2]); D='/home/claude/dist-next/data/'; errs=[]; bad=0
T=[t['id'] for L in 'A1 A2 B1 B2 C1 C2'.split() for t in json.load(open(D+f'grammar/{L}.json'))]; S=[n['id'] for n in json.load(open(D+'sounds.json'))['nodes']]
with sync_playwright() as pw:
    b=(pw.webkit.launch() if __import__('os').environ.get('E')=='wk' else pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])); c=b.new_context(viewport={'width':W,'height':740},service_workers='block'); c.add_init_script(f'sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","{lang}")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    for r in ['grammar/'+t for t in T]+['sounds/'+s for s in S]+['teacher','admin','account','school','login']:
        p.goto(U+'#/'+r); p.wait_for_timeout(160)
        for step in range(8):
            x=p.evaluate("()=>{const w=innerWidth;return [[...document.querySelectorAll('#root *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>w+1||r.left<-1)&&!e.closest('svg,.chips')}).slice(0,2).map(e=>e.className+':'+e.textContent.slice(0,40)),[...document.querySelectorAll('button,h1,h2,h3,td,th')].filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth>0).slice(0,3).map(e=>'CUT '+e.textContent.slice(0,40)),document.querySelector('#root').innerText]}")
            z=re.findall(r'\{\d.*?\}|undefined|NaN',x[2])
            if x[0] or x[1] or z or (lang!='ru' and re.search('[а-яё]',x[2].replace('Русский',''),re.I)): bad+=1; print(r,step,x[0],x[1],z)
            if not r.startswith('grammar') : break
            n=p.locator('.stage-next:not([disabled])')
            if step>3 or not n.count(): break
            n.first.click(); p.wait_for_timeout(60)
    print(lang,W,len(T),'rules',len(S),'sounds, bad',bad,'errors',errs); b.close()
