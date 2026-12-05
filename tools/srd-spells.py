# Builds data/srd-spells.json (SRD 5.2 2024 + SRD 5.1 2014 spells, 2024 conditions) from a local clone of 5e-bits/5e-database.
# Usage: python3 -I tools/srd-spells.py /path/to/5e-database/src
import json,sys
B=sys.argv[1].rstrip("/")+"/"
def txt(v):return "\n".join(v) if isinstance(v,list) else (v or "")
def conv(x,ed):
  s={"id":("s24:" if ed=="2024" else "s14:")+x["index"],"name":x["name"],"src":ed,"lvl":x["level"],"school":x["school"]["name"],
     "time":x.get("casting_time",""),"range":x.get("range",""),"comp":" ".join(x.get("components",[])),"mat":x.get("material",""),
     "dur":x.get("duration",""),"conc":1 if x.get("concentration") else 0,"rit":1 if x.get("ritual") else 0,
     "cls":[c["name"] for c in x.get("classes",[])],"desc":txt(x.get("description") or x.get("desc")),"hi":txt(x.get("higher_level"))}
  return {k:v for k,v in s.items() if v not in ("",[],0) or k=="lvl"}
L=[conv(x,"2024") for x in json.load(open(B+"2024/en/5e-SRD-Spells.json"))]+[conv(x,"2014") for x in json.load(open(B+"2014/en/5e-SRD-Spells.json"))]
L.sort(key=lambda s:(s["name"],s["src"]!="2024"))
co=[{"name":c["name"],"desc":c.get("description") or txt(c.get("desc"))} for c in json.load(open(B+"2024/en/5e-SRD-Conditions.json"))]
out={"version":1,"license":"Includes material from the System Reference Document 5.2 (2024) and 5.1 (2014) by Wizards of the Coast LLC, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0). Data via the 5e-bits/5e-database project (MIT).","spells":L,"conditions":co}
s=json.dumps(out,separators=(",",":"),ensure_ascii=False)
open(sys.argv[2] if len(sys.argv)>2 else "data/srd-spells.json","w",encoding="utf-8").write(s)
print(len(L),"spells,",len(co),"conditions,",len(s)//1024,"KB")
