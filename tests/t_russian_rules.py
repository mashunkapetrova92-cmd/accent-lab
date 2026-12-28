import json,re,sys
from playwright.sync_api import sync_playwright
from PIL import Image
U='http://localhost:8099/';S='/home/claude/shots/'
D='/home/claude/dist-next/data/grammar/'
exec(re.search(r"OV='''.*?'''",open('/home/claude/ru1.py').read(),re.S)[0])
LAT='''()=>[...document.querySelectorAll('.g-intro,.g-point h2,.g-text,.g-feedback-b p:last-child,.g-scene-set,.g-why')].map(e=>e.textContent).filter(t=>!/[а-яё]/i.test(t)&&/[a-z]{3}/i.test(t))'''
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':360,'height':740},service_workers='block',locale='ru-RU')
    c.add_init_script('try{sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","ru")}catch(e){}')
    p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e))); bad=[];eng=[];n=0
    for L in ['A1','A2','B1','B2','C1','C2']:
        for t in json.load(open(D+L+'.json')):
            p.goto(U+'#/grammar/'+t['id']); p.wait_for_selector('.g-point')
            for k in range(3):
                if k: p.locator('.g-steps button').nth(k).click()
                p.wait_for_selector('.g-point h2')
                o=[x for x in p.evaluate(OV) if not x.startswith('sr ')]; n+=1
                if o: bad.append((t['id'],k,o))
                eng+= [(t['id'],x[:80]) for x in p.evaluate(LAT)]
    print(n,'pages; layout problems:',bad[:20]); print('no Russian:',eng); print(errs); b.close()
