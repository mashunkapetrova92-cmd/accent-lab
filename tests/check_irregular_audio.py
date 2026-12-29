# do the recordings of the irregular verbs say the three forms? phoneme model, both speeds; examples: length only
import json,re,subprocess,sys,numpy as np,difflib,glob,os
P='/home/claude/src-branch/accent-lab/accent-lab/public/'; M='/home/claude/accent-lab/models/'
import onnxruntime as ort
f=glob.glob(M+'wav2vec2*/onnx/*')[0]; s=ort.InferenceSession(f); voc={v:k for k,v in json.load(open(glob.glob(M+'wav2vec2*/vocab.json')[0])).items()}
print(f,[ (i.name,i.shape) for i in s.get_inputs()])
def dec(p): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout,dtype=np.int16).astype(np.float32)/32768
def ph(x):
    x=(x-x.mean())/np.sqrt(x.var()+1e-7); o=s.run(None,{s.get_inputs()[0].name:x[None]})[0][0].argmax(-1); r=[];l=-1
    for i in o:
        if i!=l: r.append(voc[int(i)])
        l=i
    return ''.join(t for t in r if t not in('<pad>','<s>','</s>','<unk>','[PAD]','|'))
N=lambda t:re.sub(r'[ˈˌ/ ːˑ.]','',t).replace('ɾ','t').replace('ɚ','ɹ').replace('ɝ','ɹ').replace('r','ɹ').replace('ɡ','g').replace('ɔ','ɑ').replace('ə','ʌ').replace('ɹ','ɹ')
out=[]
for l in 'A1 A2 B1 B2 C1 C2'.split():
    for u in json.load(open(P+f'data/irregular/{l}.json')):
        x=dec(P+'audio/'+u['v'][0]['c'][0])
        for v in u['v']:
            c=v['c']; a,b=ph(x[int(c[1]*16000):int(c[2]*16000)]),ph(x[int(c[4]*16000):int(c[5]*16000)]); want=''.join(v['i'])
            r=max(difflib.SequenceMatcher(None,N(want),N(q)).ratio() for q in(a,b)); out.append((round(r,2),v['w'],want,a,b,round(c[2]-c[1],2),round(c[5]-c[4],2)))
out.sort(); [print(*o) for o in out[:40]]
for o in out:
    if o[1] in('read','lead','wind','unwind','dive','sow','sew','shine','tear','bear','wear','use','tread','strew'): print('CHECK',*o)
print(min(o[5] for o in out),max(o[5] for o in out))
