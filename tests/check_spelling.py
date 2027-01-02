import json,re,sys,glob,collections
from spylls.hunspell import Dictionary
N='/home/claude/sp/node_modules/dictionary-'
D='/home/claude/dist-next/data/'; J=lambda f:json.load(open(D+f)); C='/home/claude/src-branch/accent-lab/'
def load(l): return Dictionary.from_files(N+l+'/index')
which=sys.argv[1]
texts=collections.defaultdict(list)
if which in('ru','es'):
    import subprocess
    sys.path.insert(0,C+'content/i18n')
    for f in glob.glob(D+which+'/*.json'):
        for k,v in json.load(open(f)).items(): texts[v].append(f.split('/')[-1]+': '+k[:60])
    if which=='es':
        for k,v in json.load(open(C+'content/es/ui.json')).items(): texts[v].append('ui: '+k[:60])
    else:
        from work import ui
        for k,v in ui().items(): texts[v].append('ui: '+k[:60])
        for p in('phrasal','irregular'):
            for L in 'A1 A2 B1 B2 C1 C2'.split():
                def w(o):
                    if isinstance(o,list):
                        if len(o)==2 and all(isinstance(x,str) for x in o) and re.search('[а-я]',o[1],re.I): texts[o[1]].append(p+L+': '+o[0][:60])
                        else: [w(x) for x in o]
                    elif isinstance(o,dict):
                        if 'ru' in o: texts[o['ru']].append(p+L+' '+o['w'])
                        [w(x) for x in o.values()]
                w(J(f'{p}/{L}.json'))
    ds=[load('ru')] if which=='ru' else [load('es'),load('es-mx')]
    rx=r'[а-яё]+(?:-[а-яё]+)*' if which=='ru' else r'[a-záéíóúüñ]+'
    en=set() if which=='ru' else set(re.findall('[a-z]+',open(D+'words.json').read().lower()))
else:
    ds=[load('en')]; rx=r"[a-z]+(?:'[a-z]+)?"; en=set()
    def w(o,n):
        if isinstance(o,str):
            if re.search('[a-z]{2} ',o): texts[o].append(n)
        elif isinstance(o,list): [w(x,n) for x in o]
        elif isinstance(o,dict): [w(x,n) for k,x in o.items() if k not in('ru','i','ipa','c','ec','id','keys','ph')]
    for f in glob.glob(D+'grammar/??.json')+glob.glob(D+'phrasal/??.json')+glob.glob(D+'irregular/??.json')+glob.glob(D+'vocab/*.json')+glob.glob(D+'test/*.json')+[D+'sounds.json']: w(json.load(open(f)),f[len(D):])
    for f in glob.glob(D+'stories/*.json'):
        d=json.load(open(f))
        if isinstance(d,list): continue
        for g in d.get('gloss',[]): texts[g['d']].append(f[len(D):]); texts[g['e']].append(f[len(D):])
        for p in d['paragraphs']:
            for s in p['sents']: texts[' '.join((t.get('pre') or '')+t['d']+(t.get('post') or '') for t in s['toks'])].append(f[len(D):])
words=collections.defaultdict(list)
for t in texts:
    for m in re.finditer(rx,t.replace('’',"'").replace('\u0301','').replace('\u2060',''),re.I): words[m.group(0)].append(t)
bad=[]
for x,ts in words.items():
    if len(x)<2 or x.lower() in en: continue
    if any(d.lookup(x) or d.lookup(x.lower()) or d.lookup(x.capitalize()) for d in ds): continue
    if which=='ru' and '-' in x and all(ds[0].lookup(y) or ds[0].lookup(y.replace('ё','е')) for y in x.split('-')): continue
    if which=='ru' and ds[0].lookup(x.lower().replace('ё','е')): continue
    bad.append((x,len(ts),ts[0]))
print(len(words),'words,',len(bad),'unknown')
for x,n,t in sorted(bad,key=lambda b:b[0].lower()):
    i=t.replace('’',"'").find(x); print(f'{x} {n}: {t[max(0,i-22):i+len(x)+22]}')
