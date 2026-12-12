// Guild Hall automated checks. Run: cd tests && npm i && npx playwright install chromium && node run.js
// 1) save/load logic (normalize, image packing, reload)  2) every view in DM Mode and Player View,
// phone + desktop: fails on page errors, console errors, or "undefined"/"NaN"/"[object" text on screen.
// Uses a copy of data/campaign.json; GitHub is faked, Firebase/ntfy/raw images are blocked. Nothing is saved anywhere.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const REPO = path.resolve(__dirname, '..');
if (!process.env.NO_BUILD) execSync('python3 build.py', { cwd: REPO, stdio: 'inherit' });
// code check on the built app (all src/ files joined, so names defined in one file and used in another are seen): undefined names, duplicate keys, unreachable code…
async function lintApp() {
  const { ESLint } = require('eslint'), globals = require('globals');
  const html = fs.readFileSync(REPO + '/dist/Yggdrasil-Guild-Hall.html', 'utf8'), js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).sort((a, b) => b.length - a.length)[0];
  const starts = []; // map built lines back to src files for readable messages
  const files = fs.readFileSync(REPO + '/build.py', 'utf8').match(/scripts = .*?\[(.*?)\]/)[1].match(/"([^"]+)"/g).map(f => f.slice(1, -1));
  let line = js.slice(0, js.indexOf(fs.readFileSync(REPO + '/src/' + files[0], 'utf8').slice(0, 80))).split('\n').length; for (const f of files) { starts.push([line, f]); line += fs.readFileSync(REPO + '/src/' + f, 'utf8').split('\n').length; }
  const where = n => { let w = starts[0]; for (const s of starts) if (s[0] <= n) w = s; return `${w[1]}:${n - w[0] + 1}`; };
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: { languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser, claude: 'readonly' } },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-self-assign': 'error', 'no-dupe-else-if': 'error', 'no-const-assign': 'error', 'no-redeclare': ['error', { builtinGlobals: false }], 'use-isnan': 'error', 'valid-typeof': 'error', 'no-unsafe-negation': 'error', 'no-func-assign': 'error', 'no-self-compare': 'error', 'no-constant-binary-expression': 'error', 'no-dupe-class-members': 'error', 'no-duplicate-case': 'error' } } });
  const [res] = await eslint.lintText(js);
  res.messages.forEach(m => ok(false, `code check: ${where(m.line)} ${m.message}`)); passes++;
}
const camp = fs.readFileSync(REPO + '/data/campaign.json', 'utf8');
const CJ = JSON.parse(camp), dmHash = CJ.settings.dmHash;
const myPc = ((CJ.roster || []).find(m => m.kind === 'Active PC') || {}).id || '';
const fails = []; let passes = 0;
const FONTS_CSS = fs.readFileSync(REPO + '/tools/ui-review/fonts.css', 'utf8'), checksFn = require(REPO + '/tools/ui-review/checks.js');
// phone layout problems that fail the tests (small taps, tiny fonts and ellipses are left to the UI review kit)
const LAYOUT = new Set(['page-hscroll', 'offscreen', 'text-clipped-x', 'text-clipped-y', 'text-spills', 'overlap', 'modal-wide', 'empty-button']);
const knownUI = new Set(fs.readFileSync(__dirname + '/known-ui-findings.txt', 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
const uiSeen = []; const SHOTS = __dirname + '/shots'; fs.rmSync(SHOTS, { recursive: true, force: true }); fs.mkdirSync(SHOTS);
const ok = (c, msg) => { if (c) passes++; else fails.push(msg); };

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(REPO, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const IGNORE = /net::|Failed to load resource|firebase|gstatic|ERR_|ntfy|EventSource/i;

async function newCtx(browser, mode, w, h, mob) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
  await ctx.route(/api\.github\.com/, r => /contents\/data\/campaign\.json/.test(r.request().url())
    ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: 'qa', size: camp.length, encoding: 'base64', content: Buffer.from(camp).toString('base64') }) })
    : r.fulfill({ contentType: 'application/json', body: '[]' }));
  // the app's real fonts (from npm), so layout checks measure what players see
  await ctx.route(/fonts\.googleapis\.com/, r => r.fulfill({ contentType: 'text/css', body: FONTS_CSS }));
  await ctx.route('**/qa-fonts/**', r => { const p = new URL(r.request().url()).pathname.replace('/qa-fonts/', ''); r.fulfill({ body: fs.readFileSync(__dirname + '/node_modules/@fontsource/' + p) }); });
  await ctx.route(/ntfy\.sh|gstatic\.com|cdnjs|raw\.githubusercontent|github\.io/, r => r.abort());
  await ctx.addInitScript(({ camp, dmHash, mode, myPc }) => {
    if (sessionStorage.getItem('qa.keep')) return; sessionStorage.setItem('qa.keep', '1');
    localStorage.clear(); localStorage.setItem('ygh.campaign', camp); localStorage.setItem('ygh.store', '"ls"');
    localStorage.setItem('ygh.sha', '"qa"'); localStorage.setItem('ygh.shaAt', JSON.stringify(JSON.parse(camp).savedAt));
    if (mode === 'dm') localStorage.setItem('ygh.dm', JSON.stringify(dmHash)); else localStorage.setItem('ygh.myPc', JSON.stringify(myPc));
    window.print = () => { }; window.open = () => null;
  }, { camp, dmHash, mode, myPc });
  return ctx;
}
async function openPage(ctx, errs, label) {
  const page = await ctx.newPage(); let where = label + ' boot';
  page.on('pageerror', e => errs.push(`${where}: ${(e.stack || String(e)).slice(0, 400)}`));
  page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(`${where}: ${m.text().slice(0, 300)}`); });
  page.on('dialog', d => d.type() === 'beforeunload' ? d.accept() : d.dismiss());
  await page.goto('http://localhost:8766/dist/Yggdrasil-Guild-Hall.html'); await page.waitForTimeout(1500);
  return { page, at: w => { where = `${label} ${w}`; } };
}

// ---------- 2. characters: what players see about their PC is accurate and complete ----------
// For every Active PC in the real save: no open rules-check findings (anything intended must be approved with ✓ Intended),
// every feature line opens rules text (free rules here; a name only in the DM's books must at least be in data/rules-index.json),
// and every SRD spell on the list exists. Set CHAR_REPORT=1 to print the full list instead of failing.
async function characterTests(browser) {
  const errs = []; const ctx = await newCtx(browser, 'dm', 1280, 800, false);
  const { page } = await openPage(ctx, errs, 'characters');
  const r = await page.evaluate(async () => {
    await Sheet._t.loadFT(); await Combat.K.load();
    const ix = await RulesCheck.load(), norm = s => String(s || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
    const bookNames = new Set();
    for (const L of Object.values(ix.features || {})) for (const f of L) bookNames.add(norm(f[0]));
    for (const v of Object.values(ix.species || {})) for (const t of v.traits || []) bookNames.add(norm(t.replace(/\s*\(.*$/, '')));
    for (const k of Object.keys(ix.backgrounds || {})) bookNames.add(norm(k.split('|')[0]));
    const out = [];
    for (const m of C.roster.filter(m => m.kind === 'Active PC')) {
      const who = m.name;
      try { for (const f of await RulesCheck._open(m)) out.push(`${who}: rules check: ${f.key || ''} ${String(f.msg || f.t || f.title || '').slice(0, 140)}`); } catch (e) { out.push(`${who}: rules check threw ${e}`); }
      for (const n of Sheet._t.names(m)) { if (!n || Sheet._t.rulesFor(m, n) || Sheet._t.spellFor(m, n.replace(/\s*\(.*$/, '')) || bookNames.has(norm(n)) || bookNames.has(norm(n).replace(/^[^:]+:\s*/, ''))) continue; out.push(`${who}: feature "${n}" has no rules text`); }
      for (const e of Combat.K.spells(m) || []) if (/^s(24|14):/.test(e.id) && !Combat.K.spellOf(e)) out.push(`${who}: spell ${e.id} not in the SRD list`);
    }
    return out;
  });
  // known-character-findings.txt lists findings already reported to Max (review them in the app: DM sheet ⚙ → ✓ Rules check).
  // Only new ones fail; delete a line once it's fixed or approved. Regenerate: CHAR_REPORT=1 node run.js
  const known = new Set(fs.readFileSync(__dirname + '/known-character-findings.txt', 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
  if (process.env.CHAR_REPORT) console.log(r.join('\n'));
  else { r.filter(x => !known.has(x)).forEach(x => ok(false, 'new character problem: ' + x)); const left = r.filter(x => known.has(x)).length; if (left) console.log(`(${left} known character findings still open: tests/known-character-findings.txt)`); }
  // guided level-up: opens for every Active PC without junk text, and applying it raises level and HP and keeps the sheet's other lines
  const lu = await page.evaluate(async () => { const out = [], wait = t => new Promise(r => setTimeout(r, t));
    for (const m of C.roster.filter(x => x.kind === 'Active PC')) { await LevelUp.open(m); await wait(300); const box = [...document.querySelectorAll('.lu-modal')].pop();
      const t = box ? box.innerText : ''; if (!/Level up to \d+/.test(t)) out.push(`${m.name}: level-up pop-up didn't load (${t.slice(0, 80)})`); if (/undefined|NaN|\[object/.test(t)) out.push(`${m.name}: junk text in level-up`);
      box && box.querySelector('[data-close]').click(); await wait(50); }
    const m = C.roster.find(x => x.kind === 'Active PC'), L = +m.level, hp = +m.pc.hp, att = m.pc.attacks.split('\n').length, feats = m.pc.features;
    await LevelUp.open(m); await wait(300); [...document.querySelectorAll('.lu-modal')].pop().querySelector('[data-go]').click(); await wait(300);
    if (+m.level !== L + 1) out.push(`level ${m.level}, expected ${L + 1}`); if (!(+m.pc.hp > hp)) out.push(`HP ${m.pc.hp} not above ${hp}`);
    if (m.pc.attacks.split('\n').length !== att) out.push('attack lines lost'); if (!String(m.pc.features).startsWith(feats)) out.push('feature lines lost');
    if (LevelUp._t.bump('Mace | +4 | 1d6\nSacred Flame | DC 13 Dex | 1d8', 1) !== 'Mace | +5 | 1d6\nSacred Flame | DC 14 Dex | 1d8') out.push('attack bump wrong');
    document.querySelectorAll('.lu-modal [data-close]').forEach(b => b.click()); return out; });
  lu.forEach(x => ok(false, 'level-up: ' + x)); passes++;
  // "Did you mean…?" for gear: misspelt or reordered names find the right entry; nonsense gets no suggestion
  const sg = await page.evaluate(async () => { await Sheet.loadIT(); const m = C.roster.find(x => x.kind === 'Active PC');
    return { a: Sheet.itemSuggest('Longswrd', m), b: Sheet.itemSuggest('healing potion', m), c: Sheet.itemSuggest('Mordecai\'s grumpy xylophone zq', m) }; });
  ok(sg.a[0] === 'Longsword', 'item suggestion for Longswrd: ' + sg.a.join(', ')); passes++;
  ok(sg.b.some(n => /potion of healing/i.test(n)), 'item suggestion for healing potion: ' + sg.b.join(', ')); passes++;
  ok(!sg.c.length, 'no item suggestion for nonsense: ' + sg.c.join(', ')); passes++;
  ok(!errs.length, 'character checks: ' + errs.join(' | ')); passes++;
  await ctx.close();
}

// ---------- 1. save / load logic ----------
async function logicTests(browser) {
  const errs = []; const ctx = await newCtx(browser, 'dm', 1280, 800, false);
  const { page } = await openPage(ctx, errs, 'logic');
  const r = await page.evaluate(async () => {
    const out = {}; const J = JSON.stringify;
    // normalize keeps everything in the current save and is stable when run twice
    const cur = JSON.parse(J(C)), once = normalize(JSON.parse(J(cur))), twice = normalize(JSON.parse(J(once)));
    out.idempotent = J(once) === J(twice);
    out.lost = ['roster', 'jobs', 'shops', 'maps', 'worlds', 'monsters', 'encounters'].filter(k => (cur[k] || []).length !== (once[k] || []).length);
    out.schema = once.schema === SCHEMA;
    // database rules: players can't wipe a character or the whole list
    try { const R = JSON.parse(Live.dbRules()).rules.live.$k; out.rules = !R.pc['.write'] && !R.pcspells['.write'] && /newData\.exists\(\)/.test(R.pc.$id['.write']) && /newData\.exists\(\)/.test(R.pcspells.$id['.write']) && /hasChild\('at'\)/.test(R.pc.$id['.validate']); } catch (e) { out.rules = 'threw ' + e; }
    // an old, minimal save upgrades without errors
    try { const old = normalize({ app: APP_ID, schema: 1, roster: [{ id: 'x', name: ' Old  Hand ', kind: 'Active PC' }], jobs: [], settings: { cp: { stepJobs: { Iron: 4, Bronze: 5, Silver: 6, Gold: 7, Platinum: 8 } } }, notes: 'The Trunk' });
      out.oldOk = old.schema === SCHEMA && Array.isArray(old.maps) && Array.isArray(old.encounters) && old.roster[0].name === 'Old Hand' && old.guild.cp.pts === 0 && old.notes === 'The Roots';
    } catch (e) { out.oldOk = 'threw ' + e; }
    // image packing: data URLs leave the JSON, big ones are split, custom spell text stays private
    const px = 'data:image/png;base64,' + 'B'.repeat(1000), big = 'data:image/webp;base64,' + 'A'.repeat(450000);
    const obj = { a: { img: px }, b: [big], s: [{ id: 'c:1', name: 'Secret', desc: 'private text' }, { id: 's24:fireball', desc: 'kept' }] };
    const { json, imgs } = await Sync._t.pack(obj);
    out.noDataUrls = !json.includes('data:image');
    out.allImgs = imgs.size === 2 && [...imgs.values()].includes(px) && [...imgs.values()].includes(big);
    out.privateSpell = !json.includes('private text') && json.includes('kept');
    const p = JSON.parse(json); out.bigSplit = /^ghimg:.+#3$/.test(p.b[0]); out.smallRef = /^ghimg:[^#]+$/.test(p.a.img);
    out.parts = { name: p.b[0].slice(6).split('#')[0], big };
    return out;
  });
  ok(r.idempotent, 'normalize() changes a save when run twice'); ok(!r.lost.length, 'normalize() lost items in: ' + r.lost.join(', '));
  ok(r.schema, 'normalize() did not set the current schema');
  // three-way merge: two devices changing different things both survive; only real clashes are reported
  const mg = await page.evaluate(async () => {
    const { merge3, unpackMerged } = Sync._t, J = JSON.stringify, o = {};
    const base = { savedAt: '1', jobs: [{ id: 'j1', title: 'A', st: 'open' }, { id: 'j2', title: 'B' }], roster: [{ id: 'r1', name: 'Birdy', hp: 10, notes: 'x' }], guild: { gp: 5, name: '' } };
    const mine = JSON.parse(J(base)), theirs = JSON.parse(J(base));
    mine.jobs[0].st = 'final'; mine.roster[0].hp = 12; mine.jobs.push({ id: 'j3', title: 'Mine new' }); mine.savedAt = '3';
    theirs.guild.gp = 9; theirs.roster[0].notes = 'y'; theirs.jobs = theirs.jobs.filter(j => j.id !== 'j2'); theirs.jobs.push({ id: 'j4', title: 'Their new' }); theirs.savedAt = '2';
    const a = merge3(base, mine, theirs);
    o.clean = a.clashes.length === 0 && a.v.jobs[0].st === 'final' && a.v.roster[0].hp === 12 && a.v.roster[0].notes === 'y' && a.v.guild.gp === 9 && !a.v.jobs.some(j => j.id === 'j2') && a.v.jobs.some(j => j.id === 'j3') && a.v.jobs.some(j => j.id === 'j4') && a.v.savedAt === '3';
    const m2 = JSON.parse(J(base)), t2 = JSON.parse(J(base)); m2.roster[0].hp = 12; t2.roster[0].hp = 14; m2.jobs = m2.jobs.filter(j => j.id !== 'j1'); t2.jobs[0].title = 'A2';
    const b = merge3(base, m2, t2), c = merge3(base, m2, t2, 'theirs');
    o.clash = b.clashes.length === 2 && b.clashes.some(x => /Birdy › hp/.test(x)) && b.v.roster[0].hp === 12 && c.v.roster[0].hp === 14 && c.v.jobs.some(j => j.title === 'A2');
    // a picture only this device has (not uploaded yet) stays as its data URL; custom spell text comes back from this device
    const px = 'data:image/png;base64,' + 'Q'.repeat(400), real = C.roster.find(m => m.kind === 'Active PC');
    const keep = { pic: real.pic, spells: (real.pc && real.pc.spells) || [] };
    real.pic = px; real.pc = real.pc || {}; real.pc.spells = [...keep.spells, { id: 'c:test', name: 'Secret', desc: 'private text' }];
    const { json, imgs } = await Sync._t.pack({ roster: [real] }), packed = JSON.parse(json), back = await unpackMerged(packed, imgs), rb = back.roster.find(m => m.id === real.id);
    o.unpack = rb.pic === px && rb.pc.spells.some(x => x.id === 'c:test' && x.desc === 'private text') && !json.includes('private text');
    real.pic = keep.pic; real.pc.spells = keep.spells;
    return o;
  });
  // the real path: this device has an unsaved change, GitHub has another one; both end up in the campaign, still marked unsaved
  const flow = await page.evaluate(async () => {
    const J = JSON.stringify, strip = d => JSON.parse(J(d), (k, v) => typeof v === 'string' && /^(data:image|ghimg:|ghparts:|https:\/\/raw\.githubusercontent)/.test(v) ? '' : v);
    const small = strip(C); small.maps = []; C = normalize(small); S = C.settings;
    await Sync._t.setBase('s1', (await Sync._t.pack(C)).json);
    const theirs = JSON.parse(J(C)); theirs.guild.cp.pts = (theirs.guild.cp.pts || 0) + 7; theirs.savedAt = new Date(Date.now() + 1000).toISOString();
    const want = (C.jobs[0] || {}).id; if (want) C.jobs[0].title = 'Changed on this device';
    const res = await Sync._t.mergeWith({ sha: 's2', raw: theirs, data: theirs });
    return res === 'done' && C.guild.cp.pts === theirs.guild.cp.pts && (!want || C.jobs.find(j => j.id === want).title === 'Changed on this device') && dirty === true;
  });
  ok(flow === true, 'merge flow: an unsaved change here plus a different change on GitHub did not both survive');
  ok(mg.clean === true, 'merge: separate changes on two devices did not merge cleanly'); ok(mg.clash === true, 'merge: clashes not reported or wrong side kept'); ok(mg.unpack === true, 'merge: local-only picture or custom spell text lost'); ok(r.rules === true, 'database rules let players delete a character or the whole list: ' + r.rules); ok(r.oldOk === true, 'old save did not upgrade cleanly: ' + r.oldOk);
  ok(r.noDataUrls, 'pack() left image data in the JSON'); ok(r.allImgs, 'pack() did not collect every image');
  ok(r.privateSpell, "pack() leaked a custom spell's text or dropped an SRD one"); ok(r.bigSplit && r.smallRef, 'pack() image refs have the wrong shape');
  // split map pieces download and rebuild into the original picture
  const b64 = r.parts.big.slice(r.parts.big.indexOf(',') + 1);
  await page.route(/raw\.githubusercontent/, rt => { const m = rt.request().url().match(/\.p(\d+)(\?|$)/); rt.fulfill({ body: m ? b64.slice(+m[1] * 200000, (+m[1] + 1) * 200000) : '' }); });
  const back = await page.evaluate(async name => { await IDB.del('img:' + name).catch(() => { }); const d = await Sync._t.assemble(Sync._t.resolveImgs({ m: 'ghimg:' + name + '#3' })); return d.m; }, r.parts.name);
  ok(back === r.parts.big, 'split map pieces did not rebuild into the original picture');
  // a change survives a reload
  await page.evaluate(() => { C.settings.qaMarker = 'kept'; persistNow(); });
  await page.reload(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => C.settings.qaMarker === 'kept'), 'a saved change was gone after reloading');
  // a sheet line found under another name in a loaded book opens without errors (Sorcery Points → Font of Magic)
  const pop = await page.evaluate(async () => { Book._set({ t1: { n: 'Font of Magic', t: 'Test book text about Sorcery Points.', kind: 'feature', cls: 'Sorcerer', book: 'Test Book', ed: '2024' } });
    const m = C.roster.find(x => /PC$/.test(x.kind) && x.kind !== 'NPC'); Sheet.featInfo(m, 'Sorcery Points'); await new Promise(r => setTimeout(r, 1500));
    const bx = [...document.querySelectorAll('.cb-modal')].pop(), rr = bx.getBoundingClientRect(); if (rr.bottom > innerHeight + 1 || rr.top < 0) return 'pop-up off screen: ' + Math.round(rr.top) + '-' + Math.round(rr.bottom) + ' of ' + innerHeight;
    const t = bx.innerText; document.querySelectorAll('.cb-modal').forEach(x => (x.closest('.qs') || x).remove()); Book._set({}); return t; });
  ok(/Found under Font of Magic/.test(pop) && !/Cannot read|undefined/.test(pop), 'linked book rule pop-up failed: ' + pop.slice(0, 200));
  // rules check runs on every PC without errors
  const rc = await page.evaluate(async () => { const out = []; for (const m of C.roster.filter(m => /PC$/.test(m.kind) && m.kind !== 'NPC')) { try { const f = await RulesCheck.run(m); out.push([m.name, f.map(x => (x.ok ? '(ok) ' : '') + x.msg)]); } catch (e) { out.push([m.name, 'ERROR ' + e.message]); } } return out; });
  rc.forEach(([n, f]) => ok(Array.isArray(f), `rules check failed for ${n}: ${f}`));
  if (process.env.SHOW_RULES) rc.forEach(([n, f]) => console.log('\n' + n + '\n  ' + (Array.isArray(f) ? f.join('\n  ') : f)));
  // class choices (choices.js): inferred from the sheet, then a saved pick rewrites the lines it owns
  const chz = await page.evaluate(() => { const by = n => C.roster.find(m => m.name === n), out = {}; const d = by('Dirgen Ironmaul'), b = by('Birdy'), s = by('Dante Oscura');
    if (d) { out.dInf = Choices.pick(d, 'armor'); d.pc.acts = Object.assign({}, d.pc.acts, { ch: { armor: { p: ['Infiltrator'], at: 1, lvl: 3 } } }); d.pc.spellsAt = 9e15; out.dAtt = Combat.K.P(d) && PCs.calc.attacks(d).map(a => a.n + '|' + a.h + '|' + a.d); out.dFeat = Choices.text(d, 'features', d.pc.features); out.dBlock = Choices.blockHTML(d); delete d.pc.acts.ch; }
    if (b) { b.pc.acts = Object.assign({}, b.pc.acts, { ch: { mastery: { p: ['Greataxe'], at: 1 } } }); b.pc.spellsAt = 9e15; out.bAtt = Choices.text(b, 'attacks', b.pc.attacks); delete b.pc.acts.ch; }
    if (s) out.sInf = Choices.pick(s, 'metamagic'); return out; });
  if (chz.dInf) { ok(chz.dInf.join() === 'Guardian', 'Armor Model not read from the sheet: ' + chz.dInf);
    ok(chz.dAtt.some(a => /^Lightning Launcher\|\+5\|1d6\+3 lightning/.test(a)) && !chz.dAtt.some(a => /^Thunder Pulse/.test(a)), 'Armor Model did not swap the attack: ' + chz.dAtt.join(' / '));
    ok(/Armor Model: Infiltrator/.test(chz.dFeat) && !/Defensive Field/.test(chz.dFeat) && /Tinker's Magic/.test(chz.dFeat), 'Armor Model did not swap the features: ' + chz.dFeat);
    ok(/Magic item plans/.test(chz.dBlock) && /Items made/.test(chz.dBlock), 'Choices block missing for Dirgen'); }
  if (chz.bAtt) ok(/Greataxe[^\n]*\(Cleave\)/.test(chz.bAtt) && !/Vex/.test(chz.bAtt), 'Weapon Mastery did not rewrite attack lines: ' + chz.bAtt);
  if (chz.sInf) ok(chz.sInf.includes('Careful Spell') && chz.sInf.includes('Quickened Spell'), 'Metamagic not read from the sheet: ' + chz.sInf);
  errs.forEach(e => fails.push('logic page error: ' + e));
  await ctx.close();
}

// ---------- 2. every view, both modes, phone + desktop ----------
async function viewTests(browser, mode, w, h, mob) {
  const label = `${mode} ${w}x${h}`, errs = []; const ctx = await newCtx(browser, mode, w, h, mob);
  const { page, at } = await openPage(ctx, errs, label);
  const tab = t => page.click(`#mainNav [data-tab="${t}"]`);
  const views = mode === 'dm'
    ? [['home'], ['jobs'], ['guild', 'shop'], ['guild', 'members'], ['npcs', 'npcs'], ['npcs', 'council'], ['npcs', 'bestiary'], ['market'], ['world', 'maps'], ['world', 'worlds'], ['menu', 'print'], ['menu', 'settings']]
    : [['p-char'], ['p-party'], ['p-board'], ['p-guild'], ['p-guild', 'pguild=ledger'], ['p-council'], ['p-council', 'pnpc=council'], ['p-map'], ['p-map', 'pworld=shops']];
  for (const [t, s] of views) {
    at(t + (s ? '/' + s : ''));
    try {
      if (t === 'menu') { await page.click('#hdrMore summary'); await page.waitForTimeout(200); await page.click(`#hdrMore [data-go="${s}"]`); }
      else { await tab(t); await page.waitForTimeout(300); if (s && s.includes('=')) { const [a, v] = s.split('='); await page.click(`[data-${a}="${v}"]`); } else if (s) await page.click(`#subNav [data-sub="${s}"]`); }
      await page.waitForTimeout(500);
      await page.evaluate(() => document.querySelectorAll('main details:not([open]):not(.more):not(.rc-more):not(.ad-more), #tab-p details:not([open]):not(.more)').forEach(d => d.open = true));
      await page.waitForTimeout(300);
      const junk = await page.evaluate(() => { const out = [], tw = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = tw.nextNode())) { const el = n.parentElement; if (!el || el.closest('textarea,pre,code,script,style') || !el.checkVisibility()) continue; if (/\bundefined\b|\bNaN\b|\[object |\$\{/.test(n.textContent)) out.push(n.textContent.trim().slice(0, 80)); } return out; });
      junk.forEach(j => errs.push(`${label} ${t}${s ? '/' + s : ''}: junk text "${j}"`));
      if (mob) { const v = `${mode} ${t}${s ? '/' + s : ''}`;
        await page.screenshot({ path: `${SHOTS}/${v.replace(/[^a-z0-9-]+/gi, '_')}.png`, fullPage: true });
        const found = (await page.evaluate(checksFn, true)).filter(i => LAYOUT.has(i.k)).map(i => `${v}: ${i.k} ${i.d.replace(/-?\d+(\.\d+)?(px)?/g, '#')}`);
        for (const f of new Set(found)) { uiSeen.push(f); if (!knownUI.has(f)) errs.push('new layout problem: ' + f); } }
      await page.keyboard.press('Escape');
    } catch (e) { errs.push(`${label} ${t}${s ? '/' + s : ''}: couldn't open (${String(e).split('\n')[0].slice(0, 150)})`); }
  }
  // phone pop-ups players open most on the Character screen: a feature's rules and an attack/spell
  if (mob && mode === 'player') for (const [what, sel] of [['feature pop-up', '#tab-p [data-c="featinfo"]'], ['attack pop-up', '#tab-p [data-c="attinfo"]']]) {
    at(what);
    try { await tab('p-char'); await page.waitForTimeout(400); const b = page.locator(sel).first(); if (!(await b.count())) { errs.push(`${label} ${what}: nothing to tap on the Character screen`); continue; }
      await b.click(); await page.waitForTimeout(900); const v = `player ${what}`;
      await page.screenshot({ path: `${SHOTS}/${v.replace(/[^a-z0-9-]+/gi, '_')}.png` });
      for (const f of new Set((await page.evaluate(checksFn, true)).filter(i => LAYOUT.has(i.k)).map(i => `${v}: ${i.k} ${i.d.replace(/-?\d+(\.\d+)?(px)?/g, '#')}`))) { uiSeen.push(f); if (!knownUI.has(f)) errs.push('new layout problem: ' + f); }
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    } catch (e) { errs.push(`${label} ${what}: couldn't open (${String(e).split('\n')[0].slice(0, 150)})`); }
  }
  // phone level-up pop-up (player on their own character)
  if (mob && mode === 'player') { const v = 'player level-up pop-up'; at(v);
    try { await page.evaluate(() => { const L = PCs.list(); LevelUp.open(L.find(x => x.id === lsGet('ygh.myPc', '')) || L[0]); }); await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/${v.replace(/[^a-z0-9-]+/gi, '_')}.png` });
      for (const f of new Set((await page.evaluate(checksFn, true)).filter(i => LAYOUT.has(i.k)).map(i => `${v}: ${i.k} ${i.d.replace(/-?\d+(\.\d+)?(px)?/g, '#')}`))) { uiSeen.push(f); if (!knownUI.has(f)) errs.push('new layout problem: ' + f); }
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    } catch (e) { errs.push(`${label} ${v}: couldn't open (${String(e).split('\n')[0].slice(0, 150)})`); } }
  ok(!errs.length, ''); errs.forEach(e => fails.push(e));
  await ctx.close();
}

(async () => {
  await new Promise(r => server.listen(8766, r));
  const browser = await chromium.launch(); const t0 = Date.now();
  try {
    await lintApp();
    await logicTests(browser);
    await characterTests(browser);
    await Promise.all([viewTests(browser, 'dm', 412, 915, true), viewTests(browser, 'player', 412, 915, true), viewTests(browser, 'dm', 1440, 900, false), viewTests(browser, 'player', 1440, 900, false)]);
  } catch (e) { fails.push('test runner crashed: ' + e); }
  await browser.close(); server.close();
  if (process.env.UI_REPORT) fs.writeFileSync(__dirname + '/known-ui-findings.txt', [...new Set(uiSeen)].sort().join('\n') + '\n');
  else { const left = [...knownUI].filter(k => uiSeen.includes(k)).length; if (left) console.log(`(${left} known layout findings still open: tests/known-ui-findings.txt)`); }
  const real = fails.filter(Boolean);
  console.log(`\n${passes} checks passed, ${real.length} problems (${Math.round((Date.now() - t0) / 1000)} s)`);
  real.forEach(f => console.log(' ✗ ' + f));
  process.exit(real.length ? 1 : 0);
})();
