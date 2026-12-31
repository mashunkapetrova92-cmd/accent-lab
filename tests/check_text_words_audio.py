# do the recordings of the words from the texts (audio/t) say the word? phoneme model, both speeds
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
out=[]; S={}
for x in json.load(open(P+'data/vocab/texts.json')):
    c=x.get('c')
    if not c or not c[0].startswith('t/'): continue
    if c[0] not in S: S[c[0]]=dec(P+'audio/'+c[0])
    a,b=[ph(S[c[0]][int(c[k]*16000):int(c[k+1]*16000)]) for k in(1,4)]
    out.append((round(max(difflib.SequenceMatcher(None,N(x['i']),N(q)).ratio() for q in(a,b)),2),x['w'],x['i'],a,b,round(c[2]-c[1],2)))
out.sort(); [print(*o) for o in out[:45]]; print(len(out),min(o[5] for o in out),max(o[5] for o in out))
