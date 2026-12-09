# Builds data/srd-items.json (weapons, armor, gear, tools, packs, magic items; SRD 5.2 2024 + SRD 5.1 2014)
# from a local clone of 5e-bits/5e-database. Usage: python3 -I tools/srd-items.py /path/to/5e-database/src [out]
import json,sys,re
B=sys.argv[1].rstrip("/")+"/"
def ld(ed,f):return json.load(open(f"{B}{ed}/en/5e-SRD-{f}.json"))
def txt(v):
  t="\n".join(v) if isinstance(v,list) else (v or "")
  return re.sub(r"[ \t]+\n","\n",t).replace("\n ","\n").strip()
def cost(c):return f"{c['quantity']:,} {c['unit']}" if c else ""
def wt(w):return (f"{w:g} lb" if w else "")
L=[]
for ed in ["2024","2014"]:
  for x in ld(ed,"Equipment"):
    cats=[c["name"] for c in x.get("equipment_categories") or []] or [x.get("equipment_category",{}).get("name","")]
    e={"n":x["name"],"src":ed,"cost":cost(x.get("cost")),"wt":wt(x.get("weight"))}
    d=txt(x.get("description") or x.get("desc"))
    if x.get("damage") or "Weapons" in cats or x.get("weapon_category"):
      e["k"]="weapon";cr=x.get("category_range") or next((c for c in cats if re.match(r"(Simple|Martial) (Melee|Ranged) Weapons",c)),"Weapon")
      e["c"]=re.sub(r" Weapons$"," weapon",cr).replace("Simple Melee","Simple melee").replace("Simple Ranged","Simple ranged").replace("Martial Melee","Martial melee").replace("Martial Ranged","Martial ranged")
      if not e["c"].endswith("weapon"):e["c"]+=" weapon"
      dm=x.get("damage") or {};
      if dm:e["dmg"]=f"{dm.get('damage_dice','')} {(dm.get('damage_type') or {}).get('name','').lower()}".strip()
      if x.get("two_handed_damage"):e["dmg2"]=x["two_handed_damage"].get("damage_dice","")
      e["p"]=[p["name"] for p in x.get("properties") or [] if p["name"]!="Monk"]
      r=x.get("throw_range") or x.get("range") or {}
      if r.get("long"):e["rng"]=f"{r['normal']}/{r['long']} ft"
      if x.get("mastery"):e["ms"]=x["mastery"]["name"]
    elif x.get("armor_class") or "Armor" in cats:
      e["k"]="armor";ac=x.get("armor_class") or {};sub=next((c for c in cats if c in("Light Armor","Medium Armor","Heavy Armor","Shields")),x.get("armor_category","Armor"))
      e["c"]={"Shields":"Shield","Shield":"Shield"}.get(sub,sub.replace(" Armor"," armor") if " " in sub else sub+" armor")
      e["ac"]=(f"+{ac.get('base')}" if e["c"]=="Shield" else f"{ac.get('base')}"+(" + Dex modifier"+(f" (max {ac['max_bonus']})" if ac.get("max_bonus") else "") if ac.get("dex_bonus") else ""))
      if x.get("str_minimum"):e["str"]=x["str_minimum"]
      if x.get("stealth_disadvantage"):e["st"]=1
      if x.get("don_time"):e["don"]=f"{x['don_time']} to put on, {x.get('doff_time','?')} to take off"
    elif "Tools" in cats or x.get("tool_category"):
      e["k"]="tool";e["c"]=next((c for c in cats if c not in("Tools",)),x.get("tool_category","Tool")).rstrip("s").replace("Other Tool","Tool").replace("Artisan's Tool","Artisan's tools")
      if x.get("ability"):e["ab"]=x["ability"]["name"]
      u=[f"{a['name']} (DC {a['dc']['dc_value']})" if a.get("dc") else a["name"] for a in x.get("utilize") or []]
      if u:e["use"]=u
      if x.get("craft"):e["craft"]=[c["name"] for c in x["craft"]]
    elif "Equipment Packs" in cats or x.get("contents") or x.get("gear_category",{}).get("name")=="Equipment Packs":
      e["k"]="pack";e["c"]="Equipment pack"
      if x.get("contents") and not d:d="Contains: "+", ".join((f"{i['quantity']} " if i.get("quantity",1)>1 else "")+i["item"]["name"] for i in x["contents"])+"."
    else:
      e["k"]="gear";e["c"]=next((c for c in cats if c not in("Adventuring Gear",)),"Adventuring gear").rstrip("s") if cats else "Adventuring gear"
      if e["c"]=="Adventuring Gear":e["c"]="Adventuring gear"
    if d:e["d"]=d
    L.append(e)
  for x in ld(ed,"Magic-Items"):
    d=txt(x.get("desc"));first,_,rest=d.partition("\n")
    rar=(x.get("rarity") or {}).get("name","")
    att=x.get("attunement") if ed=="2024" else ("requires attunement" in first.lower())
    e={"n":x["name"],"src":ed,"k":"magic","c":re.sub(r"\s+"," ",first).strip().rstrip(","),"rar":rar,"d":rest.strip() or d}
    if ed=="2024" and rar and rar.lower() not in e["c"].lower():e["c"]+=", "+rar.lower()
    if ed=="2024" and att and "attunement" not in e["c"].lower():e["c"]+=" (requires attunement)"
    L.append(e)
L=[{k:v for k,v in x.items() if v not in ("",0,None,[])} for x in L]
import os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));from srd_fixes import fix_items;fix_items(L)  # upstream 2024 data errors
out={"version":1,"license":"Includes material from the System Reference Document 5.2 (2024) and 5.1 (2014) by Wizards of the Coast LLC, licensed under CC BY 4.0 (creativecommons.org/licenses/by/4.0).","items":L}
s=json.dumps(out,separators=(",",":"),ensure_ascii=False)
open(sys.argv[2] if len(sys.argv)>2 else "data/srd-items.json","w",encoding="utf-8").write(s)
print(len(L),"entries,",len(s)//1024,"KB")
