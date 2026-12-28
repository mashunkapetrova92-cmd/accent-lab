"""Second opinion on every multiple-choice answer: does a language model prefer the marked answer over each distractor?"""
import json, re, torch, time
from transformers import AutoTokenizer, AutoModelForCausalLM
M='Qwen/Qwen2.5-1.5B'
tk=AutoTokenizer.from_pretrained(M); m=AutoModelForCausalLM.from_pretrained(M,dtype=torch.bfloat16,low_cpu_mem_usage=True).eval()
D='/home/claude/src-branch/accent-lab/accent-lab/public/data/grammar/'
def fill(q,o):
    for part in o.split(' … ') if q.count('___')>1 else [o]: q=q.replace('___','' if part=='–' else part,1)
    q=re.sub(r'\s+',' ',q); q=re.sub(r"\s+([.,?!;:'’])",r'\1',q); return q.strip()
rows=[]
for L in ['A1','A2','B1','B2','C1','C2']:
    for T in json.load(open(D+L+'.json')):
        for j,p in enumerate(T['p']): rows.append((T['id'],'?%d'%(j+1),[fill(p['q']['q'],o) for o in p['q']['o']]))
        for j,x in enumerate(T['x']):
            if x['k']=='c': rows.append((T['id'],'c%d'%(j+1),[fill(x['q'],o) for o in x['o']]))
            if x['k']=='f': rows.append((T['id'],'f%d'%(j+1),[x['a']+x['c']+x['z'],x['a']+x['b']+x['z']]))
        for j,l in enumerate(T['d']['l']): rows.append((T['id'],'d%d'%(j+1),['"'+l['a']+'" "'+o+'"' for o in l['o']]))
print(len(rows),flush=True)
out=[];t0=time.time()
flat=[(i,k,re.sub(r'\*','',s)) for i,r in enumerate(rows) for k,s in enumerate(r[2])]
flat.sort(key=lambda x:len(x[2])); sc={}
tk.padding_side='right'; tk.pad_token=tk.pad_token or tk.eos_token
with torch.inference_mode():
    for b in range(0,len(flat),24):
        B=flat[b:b+24]; e=tk(['\n'+s for _,_,s in B],return_tensors='pt',padding=True)
        lg=m(**e).logits[:,:-1].float().log_softmax(-1); t=e.input_ids[:,1:]; lp=lg.gather(-1,t[...,None])[...,0]*e.attention_mask[:,1:]
        for (i,k,_),v in zip(B,lp.sum(1).tolist()): sc[i,k]=v
        if b%480==0: print(b,len(flat),round(time.time()-t0),flush=True)
for i,r in enumerate(rows):
    for k in range(1,len(r[2])):
        d=sc[i,0]-sc[i,k]
        if d<2.5: out.append((round(d,1),r[0],r[1],r[2][0],r[2][k]))
out.sort(); json.dump(out,open('flag.json','w'),ensure_ascii=False,indent=0)
print('flagged',len(out),'DONE',flush=True)
