import os,requests
H={"Authorization":"Bearer "+os.environ["GITHUB_TOKEN"]}
r=requests.post("https://models.github.ai/inference/chat/completions",headers=H,json={"model":"openai/gpt-4o-mini","messages":[{"role":"user","content":"hi"}]},timeout=60)
print("### POST",r.status_code,r.url,len(r.history),r.headers.get("content-type"),r.text[:600])
r=requests.get("https://models.github.ai/catalog/models",headers=H,timeout=30); print("### CAT",r.status_code,r.text[:300])
