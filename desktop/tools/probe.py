import json,os,time,uuid,sys
from concurrent.futures import ThreadPoolExecutor
import requests
L=["皆さんこんにちは、日本語教師のShunです。","昨日は雨が降っていたので、家でゴロゴロしていました。","この間友達に誘われて、初めて居酒屋に行ったんですよ。","でもなんか外で虫って飛んでるじゃん外にいる虫は結構平気です","ワンプレイ100円です","それをお母さんは使ってたんだって","本当に残念な気持ちで今もずっといるんですけど","青くて綺麗だったみたいなそういう思い出をシェアしてくれるからさ","皆さんこんにちは[51]へようこそ","しょうがないを使います"]
UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"}
def ok(r):
    if r.status_code!=200: raise RuntimeError(f"HTTP {r.status_code} {r.text[:200]}")
    return r.json()
def edge(): return [x["translations"][0]["text"] for x in ok(requests.post("https://edge.microsoft.com/translate/translatetext?from=ja&to=zh-Hant&isEnterpriseClient=false",headers=UA,json=L,timeout=20))]
def yandex(): return ok(requests.post("https://translate.yandex.net/api/v1/tr.json/translate",params={"id":uuid.uuid4().hex+"-0-0","srv":"android"},data={"lang":"ja-zh","text":L},timeout=20))["text"]
def transmart(): return ok(requests.post("https://transmart.qq.com/api/imt",headers=UA,json={"header":{"fn":"auto_translation","client_key":"browser-chrome-"+str(uuid.uuid4())},"type":"plain","model_category":"normal","source":{"lang":"ja","text_list":L},"target":{"lang":"zh"}},timeout=20))["auto_translation"]
def volc(): return [ok(requests.post("https://translate.volcengine.com/crx/translate/v1",headers=UA,json={"source_language":"ja","target_language":"zh-Hant","text":l},timeout=20))["translation"] for l in L]
def lingva(h):
    def f(): return ok(requests.get(f"https://{h}/api/v1/ja/zh_HANT/"+requests.utils.quote("\n".join(L)),timeout=20))["translation"].split("\n")
    return f
def ghm(m):
    def f():
        r=requests.post("https://models.github.ai/inference/chat/completions",headers={"Authorization":"Bearer "+os.environ["GITHUB_TOKEN"]},json={"model":m,"messages":[{"role":"system","content":"把日文逐句翻成自然的台灣繁體中文。輸入是 JSON 字串陣列，只輸出同樣長度的 JSON 陣列。[51] 這種記號照抄。"},{"role":"user","content":json.dumps(L,ensure_ascii=False)}]},timeout=60)
        print(m,{k:v for k,v in r.headers.items() if "limit" in k.lower()})
        return json.loads(ok(r)["choices"][0]["message"]["content"].strip().removeprefix("```json").strip("`"))
    return f
T={"edge":edge,"yandex":yandex,"transmart":transmart,"volc":volc,**{h:lingva(h) for h in ["lingva.ml","lingva.lunar.icu","translate.plausibility.cloud"]},**{m:ghm(m) for m in ["openai/gpt-4o-mini","openai/gpt-4.1-mini","openai/gpt-4.1"]}}
def go(k):
    t=time.time()
    try: r=T[k]()
    except Exception as e: r="FAIL "+str(e)[:250]
    return k,round(time.time()-t,1),r
with ThreadPoolExecutor(10) as p:
    for k,t,r in p.map(go,T):
        print("###",k,t,"秒"); print(r if isinstance(r,str) else "\n".join(f"  {x}" for x in r))
# 連續量測：能撐多少
for k in ("edge","transmart","yandex","volc"):
    n=0;t=time.time()
    try:
        while time.time()-t<15: T[k](); n+=1
        print("*** 連續",k,n,"次都成功")
    except Exception as e: print("*** 連續",k,"第",n+1,"次失敗",str(e)[:150])
