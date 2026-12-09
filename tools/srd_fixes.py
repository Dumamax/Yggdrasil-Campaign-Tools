# Corrections to errors in the 5e-bits/5e-database 2024 data, checked against the official
# SRD 5.2.1 PDF (CC BY 4.0). srd-items.py and srd-monsters.py apply them when they build, so a
# rebuild keeps them. Run this file on its own to patch the existing data/*.json in place:
#   python3 -I tools/srd_fixes.py
import json, os

# (name, src) -> fields to set; None removes the field. Values are in the data's own format.
ITEMS = {
    ("Javelin", "2024"): {"cost": "5 sp"},
    ("Mace", "2024"): {"wt": "4 lb"},
    ("Spear", "2024"): {"cost": "1 gp", "wt": "3 lb"},
    ("Dart", "2024"): {"cost": "5 cp"},
    ("Sling", "2024"): {"dmg": "1d4 bludgeoning"},
    ("Pike", "2024"): {"wt": "18 lb"},
    ("Trident", "2024"): {"dmg": "1d8 piercing"},
    ("Hand Crossbow", "2024"): {"cost": "75 gp", "wt": "3 lb"},
    ("Longbow", "2024"): {"cost": "50 gp"},
    ("Chain Shirt", "2024"): {"wt": "20 lb"},
    ("Poisoner's Kit", "2024"): {"cost": "50 gp"},
    ("Alchemist's Fire", "2024"): {"cost": "50 gp"},
    ("Antitoxin", "2024"): {"wt": None},
    ("Basket", "2024"): {"cost": "4 sp"},
    ("Bedroll", "2024"): {"cost": "1 gp", "wt": "7 lb"},
    ("Bell", "2024"): {"wt": None},
    ("Blanket", "2024"): {"cost": "5 sp"},
    ("Burglar's Pack", "2024"): {"wt": "42 lb"},
    ("Caltrops", "2024"): {"cost": "1 gp"},
    ("Chain", "2024"): {"wt": "10 lb"},
    ("Chest", "2024"): {"cost": "5 gp", "wt": "25 lb"},
    ("Climber's Kit", "2024"): {"wt": "12 lb"},
    ("Clothes, Fine", "2024"): {"wt": "6 lb"},
    ("Clothes, Traveler's", "2024"): {"cost": "2 gp"},
    ("Component Pouch", "2024"): {"cost": "25 gp", "wt": "2 lb"},
    ("Diplomat's Pack", "2024"): {"wt": "39 lb"},
    ("Entertainer's Pack", "2024"): {"wt": "58.5 lb"},
    ("Parchment", "2024"): {"cost": "1 sp"},
    ("Robe", "2024"): {"wt": "4 lb"},
    ("Sack", "2024"): {"wt": "0.5 lb"},
    ("Spikes, Iron", "2024"): {"wt": "5 lb"},
}

# 5e-database's 2024 Mule carries the 2024 Octopus's traits/actions/reaction, and the 2024 Octopus
# is missing (so the 2014 one was used). SRD 5.2.1 p357-358.
OCTO_TRAITS = [["Compression", "The octopus can move through a space as narrow as 1 inch without expending extra movement to do so."],
               ["Water Breathing", "The octopus can breathe only underwater."]]
MONSTERS = {
    "s24:mule": {
        "traits": [["Beast of Burden", "The mule counts as one size larger for the purpose of determining its carrying capacity."]],
        "actions": [["Hooves", "Melee Attack Roll: +4, reach 5 ft. Hit: 4 (1d4 + 2) Bludgeoning damage."]],
        "reactions": None,
    },
}
ADD_MONSTERS = [{
    "id": "s24:octopus", "name": "Octopus", "src": "SRD 2024", "size": "Small", "type": "beast", "align": "unaligned",
    "ac": 12, "hp": 3, "hd": "1d6", "speed": "5 ft., swim 30 ft.", "ab": [4, 15, 11, 3, 10, 4],
    "skills": "Perception +2, Stealth +6", "senses": "Darkvision 30 ft.; Passive Perception 12", "langs": "None",
    "cr": "0", "xp": 10, "pb": 2, "traits": OCTO_TRAITS,
    "actions": [["Tentacles", "Melee Attack Roll: +4, reach 5 ft. Hit: 1 Bludgeoning damage."]],
    "reactions": [["Ink Cloud (1/Day)", "Trigger: A creature ends its turn within 5 feet of the octopus while underwater. Response: The octopus releases ink that fills a 5-foot Cube centered on itself, and the octopus moves up to its Swim Speed. The Cube is Heavily Obscured for 1 minute or until a strong current or similar effect disperses the ink."]],
}]

def _set(rec, fields):
    for k, v in fields.items():
        if v is None:
            rec.pop(k, None)
        else:
            rec[k] = v

def fix_items(items):
    seen = set()
    for it in items:
        key = (it.get("n", "").replace("’", "'"), it.get("src"))
        if key in ITEMS:
            _set(it, ITEMS[key]); seen.add(key)
    missing = set(ITEMS) - seen
    if missing:
        print("srd_fixes: items not found:", sorted(missing))
    return items

def fix_monsters(mons):
    for m in mons:
        if m["id"] in MONSTERS:
            _set(m, MONSTERS[m["id"]])
    ids = {m["id"] for m in mons}
    for a in ADD_MONSTERS:
        if a["id"] not in ids:
            mons.append(dict(a))
            # the build keeps a 2014 entry only when 2024 has no creature of that name
            mons[:] = [m for m in mons if not (m["src"] == "SRD 2014" and m["name"] == a["name"])]
    mons.sort(key=lambda m: m["name"])
    return mons

if __name__ == "__main__":
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data")
    for fn, key, fix in (("srd-items.json", "items", fix_items), ("srd-monsters.json", "monsters", fix_monsters)):
        p = os.path.join(root, fn)
        d = json.load(open(p, encoding="utf-8"))
        fix(d[key])
        open(p, "w", encoding="utf-8").write(json.dumps(d, separators=(",", ":"), ensure_ascii=False))
        print("patched", fn)
