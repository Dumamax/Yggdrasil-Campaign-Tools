# Shop generator, guild upgrades

Moved from CLAUDE.md (Dec 9 2026). Read before changing this area; add new notes here, not in CLAUDE.md.

- `shoptables.js` (`DEFAULT_SHOP_TABLES`) / `shops.js` (`Shops`): Shop Generator tab (`tab-market`; the `shop` tab id is Guild Upgrades). Shops live in `C.shops` (kept ones feed Print and Table Mode; unkept capped at 8); custom ideas and write-ups go through `aiRun`/`aiButtons`. Prices stored in gp decimals (0.1 = 1 sp), shown via `Shops.coins`.
- Player Guild tab upgrade cards: `Upgrades.cardsHTML(true)` = `screenCardsHTML` (`.upc` plaques: emblem via `App.ico`, tier pips, Benefit box, earlier tiers, add-on chips, operator). Print keeps the parchment `pr-card`.
