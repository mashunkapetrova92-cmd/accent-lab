# do the recordings of the level test (audio/q) say their text? phoneme model against the dictionary transcription
import json,re,subprocess,sys,numpy as np,difflib,glob,os
R='/home/claude/src-branch/accent-lab/'; P=R+'accent-lab/public/'; M='/home/claude/accent-lab/models/'
import cmudict, onnxruntime as ort
D=cmudict.dict(); A=dict(AA='ɑ',AE='æ',AH='ʌ',AO='ɑ',AW='aʊ',AY='aɪ',B='b',CH='tʃ',D='d',DH='ð',EH='ɛ',ER='ɹ',EY='eɪ',F='f',G='g',HH='h',IH='ɪ',IY='i',JH='dʒ',K='k',L='l',M='m',N='n',NG='ŋ',OW='oʊ',OY='ɔɪ',P='p',R='ɹ',S='s',SH='ʃ',T='t',TH='θ',UH='ʊ',UW='u',V='v',W='w',Y='j',Z='z',ZH='ʒ')
f=glob.glob(M+'wav2vec2*/onnx/*')[0]; s=ort.InferenceSession(f); voc={v:k for k,v in json.load(open(glob.glob(M+'wav2vec2*/vocab.json')[0])).items()}
def dec(p): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout,dtype=np.int16).astype(np.float32)/32768
def ph(x):
    x=(x-x.mean())/np.sqrt(x.var()+1e-7); o=s.run(None,{s.get_inputs()[0].name:x[None]})[0][0].argmax(-1); r=[];l=-1
    for i in o:
        if i!=l: r.append(voc[int(i)])
        l=i
    return ''.join(t for t in r if t not in('<pad>','<s>','</s>','<unk>','[PAD]','|'))
N=lambda t:re.sub(r'[ˈˌ/ ːˑ.]','',t).replace('ɾ','t').replace('ɚ','ɹ').replace('ɝ','ɹ').replace('r','ɹ').replace('ɡ','g').replace('ɔ','ɑ').replace('ə','ʌ').replace('ɐ','ʌ').replace('ᵻ','ɪ')
out=[]
for k,c in json.load(open(R+'content/test/clips.json')).items():
    t=re.sub(r'(^| / )[MW]: ',' ',k).lower().replace('’',"'"); e=''
    for w in re.findall(r"[a-z0-9']+",t):
        p=D.get(w) or D.get(w.strip("'"))
        e+=''.join(A[re.sub(r'\d','',x)] for x in p[0]) if p else '?'
    h=N(ph(dec(P+'audio/'+c[0]))); m=difflib.SequenceMatcher(None,e,h,autojunk=False); gaps=[(e[a:b],h[x:y]) for o,a,b,x,y in m.get_opcodes() if o!='equal' and max(b-a,y-x)>=5]
    out.append((round(m.ratio(),2),k[:60],gaps))
out.sort(key=lambda o:o[0]); [print(*o) for o in out if o[0]<.8 or o[2]]; print(len(out),out[0][0],out[len(out)//2][0])
