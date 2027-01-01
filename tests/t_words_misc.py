# offline, search in Russian, old saved progress, tile on the home screen, the longest words
from playwright.sync_api import sync_playwright
U='http://localhost:8099/';S='/home/claude/shots/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':360,'height':640},locale='ru-RU'); c.add_init_script('try{sessionStorage.setItem("accentlab.started","1")}catch(e){}')
    p=c.new_page(); errs=[]; p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.locator('.lt-other .btn').first.click(); p.locator('.lv-list button').nth(1).click(); p.wait_for_selector('.ls'); p.wait_for_timeout(500); p.screenshot(path=S+'w-z-home.png')
    p.goto(U+'#/words'); p.locator('.seg.two button').nth(1).click(); p.wait_for_selector('.vw-card'); p.fill('.search','собака'); p.wait_for_timeout(900); print('search',p.locator('.vw-word h3').all_inner_texts()[:5]); p.screenshot(path=S+'w-z-search.png')
    p.fill('.search','environmentally f'); p.wait_for_timeout(500); p.locator('.vw-card .dont').first.click(); p.fill('.search','anthropologically'); p.wait_for_timeout(400); p.locator('.vw-card .dont').first.click()
    p.fill('.search','counterproductively'); p.wait_for_timeout(400); p.locator('.vw-card .dont').first.click(); p.fill('.search','self-aggr'); p.wait_for_timeout(400); p.locator('.vw-card .dont').first.click()
    p.wait_for_timeout(6000); c.set_offline(True)
    p.goto(U+'#/home'); p.reload(); p.wait_for_selector('.ls',timeout=15000); print('offline home',p.locator('.ls-step').count()); p.goto(U+'#/words'); p.reload(); p.wait_for_selector('.vs-train',timeout=15000); print('offline set',p.locator('.vs-line b').all_inner_texts()); p.screenshot(path=S+'w-z-long.png')
    p.goto(U+'#/words/practice/spell'); p.wait_for_selector('.vs-letters'); p.wait_for_timeout(500); p.screenshot(path=S+'w-z-spell.png'); print('ovf',p.evaluate("document.documentElement.scrollWidth-innerWidth"))
    p.goto(U+'#/words/practice/rain'); p.wait_for_selector('.vs-drop'); p.wait_for_timeout(900); p.screenshot(path=S+'w-z-rain.png')
    # leave in the middle and use the back button
    p.goto(U+'#/words'); p.wait_for_timeout(500); p.click('.k-pairs'); p.wait_for_selector('.vs-pairs'); p.screenshot(path=S+'w-z-pairs.png'); p.click('.lesson-head .icon-btn'); p.wait_for_selector('.vs-train'); print('back at',p.evaluate('location.hash'))
    print(errs); b.close()
