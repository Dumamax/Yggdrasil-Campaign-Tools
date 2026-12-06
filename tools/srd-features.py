# Builds data/srd-features.json (class features, species traits, feats, weapon mastery/properties; SRD 5.2 2024 + SRD 5.1 2014)
# from a local clone of 5e-bits/5e-database. Usage: python3 -I tools/srd-features.py /path/to/5e-database/src [out]
import json,sys,re
B=sys.argv[1].rstrip("/")+"/"
def txt(v):
  t="\n".join(v) if isinstance(v,list) else (v or "")
  return re.sub(r"(\w)- (\w)",lambda m:m.group(1)+m.group(2) if m.group(2).islower() else m.group(0),t).replace("\n  ","\n").strip()
def ld(ed,f):return json.load(open(f"{B}{ed}/en/5e-SRD-{f}.json"))
L=[]
for ed in ["2024","2014"]:
  for x in ld(ed,"Features"):L.append({"n":x["name"],"src":ed,"k":"class","of":(x.get("class") or {}).get("name",""),"sub":(x.get("subclass") or {}).get("name",""),"lvl":(x.get("level") if isinstance(x.get("level"),int) else int(re.sub(r"\D","",(x.get("level") or {}).get("name","0")) or 0)),"d":txt(x.get("description") or x.get("desc"))})
  for x in ld(ed,"Traits"):L.append({"n":x["name"],"src":ed,"k":"trait","of":", ".join(r["name"] for r in (x.get("species") or x.get("races") or [])),"d":txt(x.get("description") or x.get("desc"))})
  for x in ld(ed,"Feats"):L.append({"n":x["name"],"src":ed,"k":"feat","of":"","d":txt(x.get("description") or x.get("desc"))})
  for x in ld(ed,"Weapon-Mastery-Properties" if ed=="2024" else "Weapon-Properties"):L.append({"n":x["name"],"src":ed,"k":"mastery" if ed=="2024" else "weapon","of":"","d":txt(x.get("description") or x.get("desc"))})
L=[{k:v for k,v in x.items() if v not in ("",0,None)} for x in L if x.get("d")]
out={"version":1,"license":"Includes material from the System Reference Document 5.2 (2024) and 5.1 (2014) by Wizards of the Coast LLC, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0).","features":L}
s=json.dumps(out,separators=(",",":"),ensure_ascii=False)
open(sys.argv[2] if len(sys.argv)>2 else "data/srd-features.json","w",encoding="utf-8").write(s)
print(len(L),"entries,",len(s)//1024,"KB")
