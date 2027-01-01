import sys
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/'
lang=sys.argv[1]; W=int(sys.argv[2]); LV=sys.argv[3]
R=[('home','home'),('course','course'),('sounds','sounds'),('sound','sounds/i'),('words','words'),('lw',f'words/lesson/{LV}/1'),('sort',f'words/sort/{LV}'),('grammar','grammar'),('topic','grammar/a1-be'),('reading','reading'),('progress','progress'),('settings','settings')]
errs=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':740},locale='ru-RU' if lang=='ru' else 'en-US',service_workers='block')
    c.add_init_script('sessionStorage.setItem("accentlab.started","1")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    p.goto(U+'#/home'); p.wait_for_timeout(1500)
    p.screenshot(path=S+f'u-{lang}-first.png')
    p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').filter(has_text=LV).first.click(); p.wait_for_timeout(900)
    for n,r in R:
        p.goto(U+'#/'+r); p.wait_for_timeout(1100)
        o=p.evaluate("""()=>{const w=innerWidth;const o=[...document.querySelectorAll('#root *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>w+1&&!e.closest('.no-check')}).slice(0,3).map(e=>e.className+':'+e.textContent.slice(0,30));const cut=[...document.querySelectorAll('button,a,b')].filter(e=>e.scrollWidth>e.clientWidth+2&&e.clientWidth>0&&getComputedStyle(e).display!='inline').slice(0,4).map(e=>e.className+'~'+e.textContent.slice(0,30));return [o,cut]}""")
        H=p.evaluate('document.documentElement.scrollHeight'); print(n,p.evaluate('location.hash'),H,o)
        p.set_viewport_size({'width':W,'height':max(740,min(1500,H))}); p.wait_for_timeout(250); p.screenshot(path=S+f'u-{lang}-{n}.png'); p.set_viewport_size({'width':W,'height':740})
    b.close()
print('errors',errs)
