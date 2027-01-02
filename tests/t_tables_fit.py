"""tables wider than the screen, every rule and verb topic"""
import sys,json
from playwright.sync_api import sync_playwright
D='/home/claude/dist-next/data/'; G=[(t['id'],len(t['p'])) for L in 'A1 A2 B1 B2 C1 C2'.split() for t in json.load(open(D+f'grammar/{L}.json'))]
V=[f'{s}/{u["id"]}' for s in('phrasal','irregular') for l in json.load(open(D+s+'/index.json')).values() for u in l]
with sync_playwright() as pw:
    for eng in sys.argv[2].split(','):
        b=pw.webkit.launch() if eng=='wk' else pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for l in sys.argv[1].split(','):
            c=b.new_context(viewport={'width':375,'height':800},service_workers='block'); c.add_init_script(f'sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","{l}")'); p=c.new_page(); p.goto('http://localhost:8099/#/home'); p.wait_for_timeout(800)
            n={w:0 for w in(320,360,375,390,430)}; ex=[]
            for r in [(f'grammar/{g}',k) for g,k in G]+[(v,1) for v in V]:
                p.evaluate(f"location.hash='#/{r[0]}'"); p.wait_for_timeout(110)
                for i in range(r[1]):
                    if r[1]>1: p.evaluate(f"document.querySelectorAll('.g-steps button')[{i}]?.click()"); p.wait_for_timeout(25)
                    if not p.locator('table').count(): continue
                    for w in n:
                        p.set_viewport_size({'width':w,'height':800}); p.wait_for_timeout(15)
                        x=p.evaluate("Math.max(...[...document.querySelectorAll('table')].map(e=>e.offsetWidth-e.parentElement.clientWidth))")
                        if x>1: n[w]+=1; ex.append((w,r[0],i,x)) if w>=360 else 0
            print(eng,l,n,ex[:14],flush=True); c.close()
        b.close()
