import sys,json,time,collections;sys.path[:0]=["desktop","desktop/tools"]
import names
from core import translate as t
from concurrent.futures import ThreadPoolExecutor
idx=json.load(open("data/podcast/index.json"));N=[];M=[]
for s in idx["shows"]:
  for e in s["eps"]:
    try:d=json.load(open(f"data/podcast/{s['id']}/{e['id']}.json"))
    except FileNotFoundError: continue
    n=[l for l in d["lines"] if names.todo(s["id"],l)][:2]
    if n and len([1 for x in N if x[0]==s["id"]])<2: N.append((s["id"],n))
    M+=[names.apply(s["id"],l["ja"])[0] for l in d["lines"] if not l.get("zh")]
print("### 沒翻",len(M))
P=dict(t.PROVIDERS)
for k in ("Google","Microsoft","Yandex"):
  t._down.clear(); t.PROVIDERS=[(k,P[k])]
  ok=tot=0
  for sid,ls in N:
    for l,z in zip(ls,names.translate(sid,[l["ja"] for l in ls],t.translate_many)):
      m=names.apply(sid,l["ja"])[1]; good=bool(z) and names.has_all(m,z); ok+=good; tot+=1
      print("###",k,"○" if good else "✗",sid,l["ja"][:0]+names.apply(sid,l["ja"])[0][:45],"→",z[:60])
  print("### 名稱正確",k,ok,"/",tot)
t.PROVIDERS=[("Microsoft",P["Microsoft"])]; t._down.clear(); t0=time.time(); z=t.translate_many(M[:1500])
print("### 量測 Microsoft 1500 句",round(time.time()-t0),"秒，空白",sum(not x for x in z),"翻壞",sum(t.bad_zh(a,b) for a,b in zip(M,z)))
for a,b in list(zip(M,z))[::150]: print("###  ",a[:50],"→",b[:60])
