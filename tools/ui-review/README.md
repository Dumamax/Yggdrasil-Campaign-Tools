# UI review kit

A repeatable walkthrough of the whole Guild Hall: every tab, sub-tab, button, dropdown, expandable section, clickable picture and pop-up, at any screen size, in DM Mode and as a player. First used for the Dec 9 2026 review (phone 412×915, tablet, desktop).

## Setup (once per machine / sandbox)
```
cd tools/ui-review
npm i                      # Playwright + the app's fonts (Google Fonts is often blocked in sandboxes)
python3 prep.py            # joins the map pieces in data/img so every picture loads locally
cd ../.. && python3 build.py
```

## Run
```
# one view, screenshots on:   VIEWS=<view> node crawl.js <label> <width> <height> <touch 0|1> <dm|player> 1
# many views in parallel:      ./runbatch.sh <label> <width> <height> <touch> <dm|player> <parallel> view view ...
./runbatch.sh phone-dm  412 915  1 dm     3 home quests guild-hall guild-members npcs council bestiary shops maps worlds print settings
./runbatch.sh phone-pl  412 915  1 player 3 p-char p-party p-quests p-guild p-npcs p-world p-guild-ledger p-council-council p-map-shops
node crawl.js phone-hdr 412 915 1 dm 1      # no VIEWS = header + every view in one go (slow)
```
Sizes used so far: phone 412×915 (also check 360×780), tablet 800×1280 and 1280×800, desktop 1440×900 and 1920×1080.

What it does: the campaign comes from `data/campaign.json` (fresh copy every reload, so nothing touches the real save), GitHub is mocked as "up to date", Firebase/ntfy are blocked (expect "Live table isn't connected" toasts; those are the sandbox, not bugs). Each view is crawled click by click; "Player preview"/"Notices" toggles go last, and the view reloads when a filter hides the remaining controls. Each new pop-up is screenshotted once and its own controls are clicked one level deep. Destructive buttons (Delete, Remove, Clear, Reset, Lock, sign-in…) are skipped.

Output: `out/<label>/NNN-*.png` (full-page view, view with every section expanded, pop-ups) and `issues.json`.

## Read the results
```
python3 summary.py out/<label>/issues.json 20         # automatic findings grouped by kind
python3 mont.py sheets <name> out/<label>/*.png        # contact sheets (3 phone screens side by side) to look through quickly
node verify.js v 412 915 1 dm '[{"js":"PCs.openBig(C.roster[6])","shot":"pc"}]'   # one-off screenshot after a fix
```
Automatic checks: page wider than the screen, elements off the screen edge, text cut off or spilling, overlapping controls, tap targets under 28px (touch runs), text under 11.5px, broken pictures, "undefined/NaN/null" text, empty buttons, pop-ups wider/taller than the screen with no scroll, page errors and console errors.
Known noise: the runbatch parallel count counts each crawl twice (timeout + node), so `3` runs about two at once.
Known noise: `ellipsis` on the header title while the save pill says "Unsaved"; `small-tap` for 27px spell rows; tiny fonts on parchment stamps.

## Look-for checklist (the eye pass)
The script finds the measurable problems; these are what to look for in the screenshots:
- [ ] Names and titles: never squeezed to nothing or cut mid-word; long names wrap (character strip, NPC cards, pop-up titles under the ✕).
- [ ] Button rows: no letter-by-letter wrapping ("Fi t"); icons and labels on one line; ⋯ menus open fully on screen.
- [ ] Pop-ups: title clear of the round ✕; content scrolls; nothing hidden behind the bottom tab bar; toasts don't cover titles.
- [ ] Pictures and maps: load, keep their shape, centred in the viewer; Fit / zoom buttons visible.
- [ ] Text: doubled words ("the The"), raw quotes/markup, "undefined", wrong labels (e.g. a trait credited to the wrong species).
- [ ] Tables on phones (ledger, backups, stat blocks): no sideways scrolling of the page, columns readable.
- [ ] Every tab in both DM Mode and Player View; DM "Player preview" too.
- [ ] Each player's own colour theme (Settings ⚙ → Colors) still readable on parchment and panels.
- [ ] Empty states ("No shops have been charted yet") look intentional.
- [ ] Desktop: nothing stretched absurdly wide; side-by-side columns balanced; hover states.
- [ ] Tablet: the phone layout only starts under 760px, so 800px portrait uses the desktop layout; check it isn't cramped.

## History
- Dec 9 2026, phone pass: character name squeezed out of the DM pop-up strip, map viewer bar, pop-up titles under ✕, toasts over titles, header title cut off, tap sizes, NPC card buttons → ⋯ menu, Builder's Ledger stacked rows, "the The", trait label, Council notice quotes.
- Dec 9 2026, tablet pass (800×1280, 1280×800, touch): Home tiles arranged on the PC overlapped on narrower screens (now shown flowed, saved layout untouched; first drag adopts the flowed layout), Party tile column choice drops columns when too narrow, touch-sized buttons/inputs for tablets (`@media (pointer:coarse)`, desktop layout only), maps showed "0 KB" for pictures loaded from GitHub, NPC ⋯ button given a border.
- Dec 9 2026, desktop pass (1440×900, 1920×1080, mouse): player Party tab was capped at 820px and left-aligned (now centred, up to 1100px, 3 columns), changing the Party tile's columns let it cover its neighbours (they now drop into the next free spot), stat chips no longer break "SPEE D" in narrow cards, "View the The Glowmarket map" → "View the Glowmarket map".
