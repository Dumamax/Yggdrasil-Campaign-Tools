# Yggdrasil Campaign Tools: notes for Claude

The canonical lore and design decisions live in the Claude project **"D&D - Yggdrasil"**, in its project files under `knowledge/claude/` (`World Bible.md`, `Price Reference.md`, `Guild Upgrade Catalog (draft).md`). If you can't reach them, ask Max for the latest World Bible before changing game rules or content. The PDF-era docs there (Character Sheet Fill Guide, Guild Hall Import Format) are legacy: the app is the source of truth for characters.

## What this is
A single-file HTML app ("Guild Hall"), hosted on GitHub Pages from this public repo (root `index.html` redirects to `dist/`) and also usable offline as a downloaded file. Opens in a read-only **Player View**; the DM unlocks **DM View** with a password for prep and the table. The DM does not have Claude; Max does. Data must never depend on Claude-hosted storage.

## Build
`python3 build.py` concatenates `src/` into `dist/Yggdrasil-Guild-Hall.html` (CSS from `src/styles/1-…6-*.css` in that order: later rules win, so put new rules in the file for their area, or in `6-late-fixes.css` when they must override) (commit `dist/`, since the DM downloads it from GitHub). The GitHub Pages site is the only version in use; the old claude.ai artifact copy is retired, so don't republish it.


## Tests (run before every push)
`cd tests && npm i && npx playwright install chromium && node run.js` (about 30 s; builds first). It checks the save/load logic (normalize on the real save and an old one, image packing and split maps, custom spell text kept private, reload keeps changes) and opens every DM and player view at phone and desktop size, failing on page errors, console errors or "undefined"/"NaN"/"[object" on screen. GitHub Actions runs it on every push (`.github/workflows/test.yml`); a red ✗ on the commit means fix it before anything else. When you fix a bug, add a check to `tests/run.js` that would have caught it. A character check runs every Active PC through the rules check and makes sure every feature line opens rules text (free rules, a spell, or a name in `data/rules-index.json`); findings already reported to Max are in `tests/known-character-findings.txt` and only new ones fail (delete a line once fixed or approved). On phone size every view, plus a feature and an attack pop-up on the player Character screen, also runs the layout checks from `tools/ui-review/checks.js` (off-screen or cut-off content, text spilling out, overlapping controls, pop-ups wider than the screen) with the app's real fonts; known findings live in `tests/known-ui-findings.txt` (regenerate with `UI_REPORT=1 node run.js`), and phone screenshots are kept as the `phone-screens` artifact on each Actions run. A code check (ESLint on the built script, so cross-file names are seen) fails on undefined names, duplicate keys, unreachable code and similar slips, reported as `file.js:line`. `Sync._t` exposes `pack/assemble/resolveImgs` for the tests only.
For a full visual pass use the UI review kit in `tools/ui-review/` (README there).

## Where things are
Everything is globals in one page, concatenated in the order listed in `build.py`. Campaign state is `C` (`S = C.settings`); call `commit()` after any change.
- `core.js` helpers, state, saving to the device, undo, AI calls, print, alerts · `access.js` DM/Player view + GitHub sync (`Sync`) · `live.js` Firebase live table (`Live`, `Attn`)
- `jobboard.js` quests (`Jobs`) · `standing.js` guild standing · `upgrades.js` guild upgrades · `shops.js` shops · `roster.js` members/import · `npcs.js` NPCs/Council · `places.js` / `worlds.js` gazetteer and worlds
- `pcs.js` PC data and pictures · `combat.js` sheet engine, spells, mana, resources · `choices.js` changeable class choices (`Choices`) · `charsheet.js` the Character screen (`Sheet`) · `book.js` / `bookfiles.js` the DM's private book rules · `review.js` 👍/👎 review marks · `rulescheck.js` per-character sources record + rules check (`data/rules-index.json`) · `levelup.js` guided level-up (`LevelUp`) · `theme.js` character colours
- `bestiary.js` monsters and encounters · `home.js` Home board and widgets · `links.js` name links · `readaloud.js` / `artprompt.js` Claude write-ups and image prompts · `tableeditor.js` table editor · `app.js` nav, search, print, settings, boot
- `*tables.js` default content tables · `data/` campaign save, pictures, SRD data (CC BY 4.0) · `tools/` data builders and one-off scripts

## Detailed notes (read the one for the area you're changing)
`docs/notes/`: `saving-sync.md` · `quests.md` · `npcs-world.md` · `shops-guild.md` · `bestiary.md` · `character-sheet.md` · `ui-layout.md`. New detailed notes go in the matching file; keep this file short.

## Never
- Put book rules text in `C` or anything that reaches GitHub (the repo is public); book text lives in Firebase `private/…` only.
- Put table state (HP, conditions, spells used) in `C`; it lives in Firebase `live/…`.
- Loosen the Firebase rules in `Live.dbRules()`: players may write one `pc`/`pcspells` entry at a time but never delete one (a test checks this).
- Store the API key or GitHub token in `C`.

## Conventions
- Everything the DM must keep lives in `C`; UI prefs in `ygh.ui`; API key only in `ygh.apikey` (never in `C`).
- Call `commit()` after every mutation of `C`. Each `commit()` pushes an undo snapshot (`UNDO`, session only); commits in the same tick coalesce into one undo step. Snapshots (`snap`/`unsnap`) keep big strings (images) once in `BIGL`, so undo memory stays small.
- Use `pickFresh(list, key)` (not `pick`) for anything players would notice repeating; recent picks are remembered in `C.recent`.
- When default tables change, bump their `version`; customized tables get an "Add new default content" merge (`mergeNew`) in Settings.
- `tools/` holds one-off content scripts (e.g. `content-v2.js`), already applied to `src/`.
- Keep the dark wood & gold look (Cinzel / Crimson Pro; print uses IM Fell parchment).
- Upgrade prices are in "jobs" = one Standard job's guild fee (25%) at mid-tier; `gp` overrides.
- Bump `SCHEMA` and migrate in `normalize()` if the campaign shape changes.
