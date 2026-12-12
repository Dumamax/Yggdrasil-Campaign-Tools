#!/usr/bin/env python3
"""Inline src/ into one self-contained HTML file: dist/Yggdrasil-Guild-Hall.html"""
import json, pathlib
src = pathlib.Path(__file__).parent / "src"
dist = pathlib.Path(__file__).parent / "dist"; dist.mkdir(exist_ok=True)
read = lambda f: (src / f).read_text(encoding="utf-8")
notice = read("notice.css")
# styles are split by area but joined in this order (later rules win, so keep the order)
STYLES = ["1-base.css", "2-phone.css", "3-tablemode-maps-npcs.css", "4-header-home-bestiary.css", "5-combat-sheet.css", "6-late-fixes.css"]
styles = "".join(read("styles/" + f) for f in STYLES) + "\n" + notice
scripts = "\n".join(read(f) for f in ["core.js", "access.js", "review.js", "live.js", "artprompt.js", "jobtables.js", "upgtables.js", "jobboard.js", "standing.js", "upgrades.js", "roster.js", "pcs.js", "shoptables.js", "shops.js", "npctables.js", "npcs.js", "places.js", "worlds.js", "tableeditor.js", "bestiary.js", "combat.js", "choices.js", "charsheet.js", "rulescheck.js", "levelup.js", "theme.js", "book.js", "bookfiles.js", "links.js", "readaloud.js", "home.js", "app.js"])
scripts = scripts.replace('/*NOTICE_CSS*/""', json.dumps(notice))
import datetime, zoneinfo
scripts = scripts.replace("/*BUILD*/", datetime.datetime.now(zoneinfo.ZoneInfo("America/Denver")).strftime("%b %d %H:%M"))
html = read("index.html").replace("/*STYLES*/", styles).replace("/*SCRIPTS*/", scripts.replace("</script>", "<\\/script>"))
out = dist / "Yggdrasil-Guild-Hall.html"
out.write_text(html, encoding="utf-8")
print(f"built {out} ({len(html)//1024} KB)")
