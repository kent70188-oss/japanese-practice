import sys,json,time,collections;sys.path[:0]=["desktop","desktop/tools"]
import names
from core import translate as t
from concurrent.futures import ThreadPoolExecutor
idx=json.load(open("data/podcast/index.json"));N=[];M=[]
for s in idx["shows"]:
  for e in s["eps"]:
    try:d=json.load(open(f"data/podcast/{s['id']}/{e['id']}.json"))
    except FileNotFoundError: continue
    n=[l for l in d["lines"] if names.todo(s["id"],l)][:3]
    if n and len([1 for x in N if x[0]==s["id"]])<2: N.append((s["id"],n))
    M+=[names.apply(s["id"],l["ja"])[0] for l in d["lines"] if not l.get("zh")]
print("### 沒翻",len(M))
P=dict(t.PROVIDERS); P.pop("MyMemory")
import requests
UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0"}
def rev(ls):
    r=requests.post("https://api.reverso.net/translate/v1/translation",headers=UA,json={"format":"text","from":"jpn","to":"chi","input":"\n".join(ls),"options":{"sentenceSplitter":False,"origin":"translation.web","contextResults":False,"languageDetection":False}},timeout=20)
    if r.status_code!=200: raise RuntimeError(f"HTTP {r.status_code}")
    return "".join(r.json()["translation"]).split("\n")
def cai(ls):
    r=requests.post("http://api.interpreter.caiyunai.com/v1/translator",headers={"x-authorization":"token 3975l6lr5pcbvidl6jl2"},json={"source":ls,"trans_type":"ja2zh","request_id":"demo","detect":True},timeout=20)
    if r.status_code!=200: raise RuntimeError(f"HTTP {r.status_code}")
    return r.json()["target"]
P.update(Reverso=rev,Caiyun=cai)
for k in P:
  t._down.clear(); t.PROVIDERS=[(k,P[k])]
  ok=tot=0
  for sid,ls in N:
    for l,z in zip(ls,names.translate(sid,[l["ja"] for l in ls],t.translate_many)):
      m=names.apply(sid,l["ja"])[1]; good=bool(z) and names.has_all(m,z); ok+=good; tot+=1
      print("###",k,"○" if good else "✗",sid,l["ja"][:0]+names.apply(sid,l["ja"])[0][:45],"→",z[:60])
  print("### 名稱正確",k,ok,"/",tot)
