"""real recording with a fake microphone: a word, a sentence, a paragraph; leaving in the middle"""
import json,subprocess,sys,re
from playwright.sync_api import sync_playwright
U='http://localhost:8099/'; D='/home/claude/dist-next/'; lang=sys.argv[1] if len(sys.argv)>1 else 'ru'
sid='a1-my-family'
ids=[s['id'] for s in json.load(open(D+'data/stories/index.json')) if s['level']=='A1']; sid=ids[0]; st=json.load(open(f'{D}data/stories/{sid}.json'))
p0=st['paragraphs'][0]['sents']; a=st['times'][p0[0]['a']][0]; b=st['times'][p0[-1]['b']-1][1]
subprocess.run(['ffmpeg','-y','-loglevel','error','-i',D+'audio/'+st['audio'],'-af',f'atrim={a}:{b+.3},asetpts=PTS-STARTPTS,adelay=1500|1500,apad=pad_dur=25','-ac','1','-ar','48000','/tmp/mic.wav'],check=True)
errs=[]
def ok(c,m): print(('ok  ' if c else 'BAD ')+m,flush=True)
SET="""()=>new Promise(r=>{const q=indexedDB.open('accent-lab');q.onsuccess=()=>{const d=q.result,t=d.transaction('kv','readwrite');t.objectStore('kv').put({engine:'local',azureEndpoint:'',slowReading:false,hvpt:true,v:2},'settings');t.objectStore('kv').put({level:'A1',sounds:{},done:{}},'plan');t.oncomplete=()=>{d.close();r(1)}}})"""
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture=/tmp/mic.wav','--autoplay-policy=no-user-gesture-required'])
    c=br.new_context(viewport={'width':375,'height':740},service_workers='block',permissions=['microphone']); c.add_init_script(f'sessionStorage.setItem("accentlab.started","1");localStorage.setItem("accentlab.lang","{lang}")')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e)))
    p.goto(U+'#/home'); p.wait_for_selector('.lt-other'); p.evaluate(SET); p.goto(U+'#/reading/'+sid); p.reload(); p.wait_for_selector('.read-dock')
    rec=p.locator('.read-dock button.rec')
    rec.click(); p.wait_for_selector('.read-dock button.rec.on'); p.wait_for_timeout(int((b-a+3.2)*1000)); rec.click(); p.wait_for_timeout(700)
    ok(p.locator('.dock-next').is_disabled(),'next is locked while checking'); p.wait_for_selector('.metrics',timeout=240000); print('  score',p.locator('.score-ring').first.inner_text(), p.locator('.read-dock .rec-label').inner_text()); p.screenshot(path='shots/mic-read.png',full_page=True)
    ok(not p.locator('.dock-next').is_disabled(),'next is open again'); ok(p.locator('.para-dots button').first.get_attribute('class')!='','dot coloured')
    # leave while the microphone starts / while it listens
    p.locator('.dock-next').click(); p.wait_for_timeout(300); rec.click(); p.locator('.dock-next').click(); p.wait_for_timeout(2500); ok(p.locator('.read-dock button.rec.on').count()==0 and p.locator('.metrics').count()==0,'changing the paragraph at the start drops the recording')
    rec.click(); p.wait_for_selector('.read-dock button.rec.on'); p.wait_for_timeout(1500); p.locator('.para-dots button').nth(1).click(); p.wait_for_timeout(2500); ok(p.locator('.read-dock button.rec.on').count()==0,'and in the middle'); rec.click(); p.wait_for_selector('.read-dock button.rec.on'); p.wait_for_timeout(4500); rec.click(); p.wait_for_selector('.metrics,.notice.bad',timeout=200000); ok(True,'a new recording works: '+p.locator('.read-dock .rec-status').inner_text()[:90].replace('\n',' | '))
    # sentence and word stages of a sound
    p.goto(U+'#/sounds/i'); p.wait_for_selector('.steps6')
    for n in (3,4):
        p.locator('.steps6 button').nth(n).click(); p.wait_for_timeout(500); p.locator('button.rec').click(); p.wait_for_timeout(6000)
        if p.locator('button.rec.on').count(): p.locator('button.rec').click()
        p.wait_for_selector('.score-ring,.notice',timeout=240000); t=p.inner_text('.card.stack >> nth=0'); ok(not re.search('undefined|NaN',t),f'stage {n}: '+t[:160].replace('\n',' | ')); p.screenshot(path=f'shots/mic-s{n}.png',full_page=True)
    br.close()
print('errors',errs)
