#!/usr/bin/env python3
"""Build data/rules-index.json: what each class/subclass/species/background gives, for the Rules check.
Names, levels and numbers only (never rules text), so it is safe in the public repo.
Sources: data/srd-features.json + data/srd-spells.json, plus the DM's cleaned book files (*.import.md).
usage: python3 tools/rules-index.py "<folder with the .import.md files>"
"""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SKILLS = ["Acrobatics", "Animal Handling", "Arcana", "Athletics", "Deception", "History", "Insight", "Intimidation", "Investigation",
          "Medicine", "Nature", "Perception", "Performance", "Persuasion", "Religion", "Sleight of Hand", "Stealth", "Survival"]
AB = {"strength": "str", "dexterity": "dex", "constitution": "con", "intelligence": "int", "wisdom": "wis", "charisma": "cha"}
# 2014 core numbers (SRD 5.1 / Tasha's); 2024 ones are read from the "Core X Traits" tables
CORE14 = {"Artificer": (8, "con int", 2), "Barbarian": (12, "str con", 2), "Bard": (8, "dex cha", 3), "Cleric": (8, "wis cha", 2),
          "Druid": (8, "int wis", 2), "Fighter": (10, "str con", 2), "Monk": (8, "str dex", 2), "Paladin": (10, "wis cha", 2),
          "Ranger": (10, "str dex", 3), "Rogue": (8, "dex int", 4), "Sorcerer": (6, "con cha", 2), "Warlock": (8, "wis cha", 2), "Wizard": (6, "int wis", 2)}
GENERIC = re.compile(r"^(core .* traits|becoming an? |.* features$|.* subclass(es)?$|ability score improvement|epic boon|subclass feature|"
                     r"spellcasting|.* class basics$|expanding and replacing|.* spells$|proficiencies|hit points|equipment|multiclass|.* spell list$|domain spells|oath spells|"
                     r"divine domain( feature)?|sorcerous origin|primal path|monastic tradition|arcane tradition|otherworldly patron|sacred oath|ranger archetype|roguish archetype|martial archetype|bard college|druid circle|artificer specialist|weapon mastery|.* feature$|channel divinity \(\d/rest\)|.*\(cr .*\)$|level \d+:)", re.I)

def parse(path):
    txt = pathlib.Path(path).read_text(encoding="utf-8"); head = {}
    m = re.match(r"---\n(.*?)\n---\n", txt, re.S)
    if m:
        for line in m.group(1).splitlines():
            k, _, v = line.partition(":"); head[k.strip()] = v.strip()
    out = []
    for block in re.split(r"\n(?=## )", txt[m.end() if m else 0:]):
        if not block.startswith("## "): continue
        lines = block.split("\n"); name = lines[0][3:].strip()
        f = {}
        if len(lines) > 1 and lines[1].startswith("kind:"):
            for part in lines[1].split(" | "):
                k, _, v = part.partition(":"); f[k.strip()] = v.strip()
        out.append({"n": name, "f": f, "t": "\n".join(lines[2:]), "book": head.get("book", pathlib.Path(path).stem), "ed": head.get("ed", "2014")})
    return out

def main(folder):
    spells = {}
    for s in json.loads((ROOT / "data/srd-spells.json").read_text())["spells"]:
        spells[s["name"].lower()] = 1
    entries = []
    for p in sorted(pathlib.Path(folder).glob("*.import.md")): entries += parse(p)
    for e in entries:
        if e["f"].get("kind") == "spell": spells[e["n"].lower()] = 1
    idx = {"version": 1, "note": "Names, levels and numbers only (no rules text). Built by tools/rules-index.py.", "books": sorted({e["book"] for e in entries}),
           "classes": {}, "features": {}, "species": {}, "subSpells": {}, "backgrounds": {}}
    for c, (hd, sv, n) in CORE14.items(): idx["classes"][f"{c}|2014"] = {"hd": hd, "saves": sv.split(), "skills": n}
    feats = idx["features"]
    def addf(ed, cls, sub, name, lvl, book):
        if ": " in name and not name.lower().startswith("channel divinity"): return  # options (Metamagic: X, Breath Weapon: Fire…)
        if GENERIC.match(name) or name.lower() in (cls.lower(), (sub or "").lower()): return
        L = feats.setdefault(f"{ed}|{cls}|{sub or ''}", [])
        if not any(x[0].lower() == name.lower() for x in L): L.append([name, int(lvl or 1), book])
    # free SRD features
    srd = json.loads((ROOT / "data/srd-features.json").read_text())["features"]
    for x in srd:
        if x.get("k") == "class" and x.get("of"): addf(x["src"], x["of"], x.get("sub") or "", x["n"], x.get("lvl") or 1, "SRD " + ("5.2" if x["src"] == "2024" else "5.1"))
        if x.get("k") == "trait" and x.get("of"):
            for sp in x["of"].split(","):
                s = idx["species"].setdefault(f"{sp.strip()}|SRD {x['src']}", {"ed": x["src"], "book": "SRD", "traits": []})
                if x["n"] not in s["traits"]: s["traits"].append(x["n"])
    for e in entries:
        f, kind = e["f"], e["f"].get("kind")
        if kind == "feature" and f.get("cls") and not f.get("opt"):
            if not f.get("sub") and e["book"] in ("Tasha's Cauldron of Everything", "Xanathar's Guide to Everything") and f["cls"] != "Artificer": continue  # optional class features
            addf(e["ed"], f["cls"], f.get("sub", ""), e["n"], f.get("lvl", 1), e["book"])
            if e["n"].lower().startswith("core ") and "traits" in e["n"].lower():
                hd = re.search(r"D(\d+) per", e["t"]); sv = re.search(r"Saving Throw Proficiencies\*\*\s*\|\s*([^|]+)", e["t"]); sk = re.search(r"Choose (\d+)", e["t"])
                if hd and sv and sk: idx["classes"][f"{f['cls']}|{e['ed']}"] = {"hd": int(hd.group(1)), "saves": [AB[w.lower()] for w in re.findall(r"[A-Za-z]+", sv.group(1)) if w.lower() in AB], "skills": int(sk.group(1))}
            if f.get("sub"):  # always-prepared subclass spells: tables whose first column is a level
                for tbl in re.findall(r"((?:^\|.*\|\s*$\n?)+)", e["t"], re.M):
                    rows = [r for r in tbl.strip().split("\n") if not re.match(r"^\|[-\s|]+\|$", r)]
                    if not rows or "level" not in rows[0].lower(): continue
                    got = {}
                    for r in rows[1:]:
                        cells = [c.strip().strip("*").strip() for c in r.strip("|").split("|")]
                        lv = re.match(r"(\d+)", cells[0] if cells else "")
                        if not lv or len(cells) < 2: continue
                        names = [s.strip(" *_").strip() for s in re.split(r",| and ", cells[1]) if s.strip(" *_")]
                        names = [s for s in names if s.lower() in spells]
                        if names: got[lv.group(1)] = names
                    if got: idx["subSpells"].setdefault(f"{f['cls']}|{f['sub']}|{e['ed']}", {}).update(got)
        elif kind == "species":
            sp = idx["species"].setdefault(f"{e['n']}|{e['book']}", {"ed": e["ed"], "book": e["book"], "traits": []})
            w = re.search(r"walking speed is (\d+) feet", e["t"]) or re.search(r"\*\*Speed:?\*\*:?\s*(\d+)", e["t"])
            if w: sp["speed"] = int(w.group(1))
            if re.search(r"fly(ing)? speed", e["t"], re.I): sp["fly"] = True
            for t in re.findall(r"\*\*\*([^*]+?)\.\*\*\*", e["t"]):
                if t not in ("Creature Type", "Size", "Speed", "Life Span", "Languages", "Ability Score Increase", "Age", "Alignment", "Subrace", "Skills", "Feat") and t not in sp["traits"]: sp["traits"].append(t)
        elif kind == "trait" and f.get("sp"):
            sp = idx["species"].setdefault(f"{f['sp']}|{e['book']}", {"ed": e["ed"], "book": e["book"], "traits": []})
            if e["n"] not in sp["traits"]: sp["traits"].append(e["n"])
        elif kind == "background":
            sk = re.search(r"Skill Proficienc(?:y|ies):?\*\*:?\s*([^\n]+)", e["t"]); ft = re.search(r"\*\*Feat:?\*\*:?\s*([^\n(]+)", e["t"])
            idx["backgrounds"][f"{e['n']}|{e['ed']}"] = {"book": e["book"], "skills": [s for s in SKILLS if sk and s.lower() in sk.group(1).lower()], **({"feat": ft.group(1).strip()} if ft else {})}
    for c, (hd, sv, n) in CORE14.items(): idx["classes"].setdefault(f"{c}|2024", {"hd": hd, "saves": sv.split(), "skills": n})  # same numbers in 2024
    for L in feats.values(): L.sort(key=lambda x: x[1])
    out = ROOT / "data/rules-index.json"
    out.write_text(json.dumps(idx, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{out}: {len(idx['classes'])} class cores, {len(feats)} feature lists, {len(idx['species'])} species, {len(idx['subSpells'])} subclass spell tables, {len(idx['backgrounds'])} backgrounds ({out.stat().st_size // 1024} KB)")

if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else ".")
