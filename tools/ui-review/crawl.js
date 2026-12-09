// UI crawl for the Guild Hall: visits every tab/sub-tab, clicks every reachable control,
// screenshots views + pop-ups and runs automated layout checks.
// usage: node crawl.js <label> <width> <height> <mobile 0|1> <dm|player> [shots 0|1]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [label, W, H, MOB, MODE, SHOTS = '1'] = process.argv.slice(2);
const REPO = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'out', label); fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://localhost:8765/dist/Yggdrasil-Guild-Hall.html';
const camp = fs.readFileSync(REPO + '/data/campaign.json', 'utf8').replace(/ghimg:([\w.]+?)(#\d+)?"/g, (m, n) => `http://localhost:8765/qa-img/${n}"`);
const dmHash = JSON.parse(camp).settings.dmHash;
const MYPC = '98iq15m4';
const SKIP = /delete|remove|clear|reset|new campaign|lock this|lock now|forget|unlink|retire|leave guild|discard|use the github|restore|start over|wipe|sign (in|out)|load a campaign|load a book|import prepared|^✕$|^×$|save as new|feedback/i;
const issues = []; const errors = []; let shotN = 0; const seenModal = {};
const note = (where, list) => list.forEach(i => issues.push({ where, ...i }));

function checksFn(mob) {
  const vw = innerWidth, vh = innerHeight, out = [];
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }); };
  const inFixed = el => { for (let a = el; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const desc = el => { let d = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''); const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50); const p = el.closest('section[id],.qs-box,[data-npc],[data-job],[data-member],.tile,.card'); return d + (t ? ` "${t}"` : '') + (p && p !== el ? ' in ' + (p.id || p.className.split(' ')[0]) : ''); };
  const root = document.querySelector('.qs:last-of-type') || document.body;
  if (document.documentElement.scrollWidth > vw + 1) out.push({ k: 'page-hscroll', d: `page ${document.documentElement.scrollWidth}px wide in ${vw}px viewport` });
  const all = [...root.querySelectorAll('*')].filter(e => !['SCRIPT', 'STYLE', 'OPTION', 'svg', 'path', 'BR'].includes(e.tagName) && !e.closest('svg'));
  const clipAnc = el => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(s.overflowX)) return a; } return null; };
  const flagged = new Set();
  for (const el of all) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (s.position === 'fixed' && (r.right <= 0 || r.left >= vw)) continue;
    // off the right/left edge of the screen and not inside a scroller
    if ((r.right > vw + 2 || r.left < -2) && !clipAnc(el) && !(el.parentElement && flagged.has(el.parentElement))) { flagged.add(el); out.push({ k: 'offscreen', d: desc(el) + ` [${Math.round(r.left)}..${Math.round(r.right)}]` }); continue; }
    if (el.parentElement && flagged.has(el.parentElement)) { flagged.add(el); continue; }
    // text cut off by its own box (no ellipsis)
    const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (hasText && /hidden|clip/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && s.textOverflow !== 'ellipsis') out.push({ k: 'text-clipped-x', d: desc(el) + ` ${el.scrollWidth}>${el.clientWidth}` });
    if (hasText && /hidden|clip/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 3 && !/-webkit-box/.test(s.display)) out.push({ k: 'text-clipped-y', d: desc(el) + ` ${el.scrollHeight}>${el.clientHeight}` });
    if (hasText && s.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 2) out.push({ k: 'ellipsis', d: desc(el) });
    // text spilling past a parent's box (visible overflow)
    if (hasText && el.scrollWidth > el.clientWidth + 4 && s.overflowX === 'visible' && el.clientWidth > 0 && !['INLINE'].includes(s.display.toUpperCase())) out.push({ k: 'text-spills', d: desc(el) + ` ${el.scrollWidth}>${el.clientWidth}` });
    if (hasText && parseFloat(s.fontSize) < 11.5) out.push({ k: 'tiny-font', d: desc(el) + ' ' + s.fontSize });
    if (el.tagName === 'IMG' && el.complete && !el.naturalWidth) out.push({ k: 'broken-img', d: desc(el) + ' ' + (el.src || '').slice(0, 80) });
  }
  // placeholder junk text
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { const t = n.textContent; if (/\bundefined\b|\bNaN\b|\[object |\bnull\b|\$\{/.test(t) && n.parentElement && vis(n.parentElement) && !n.parentElement.closest('textarea,pre,code')) out.push({ k: 'junk-text', d: desc(n.parentElement) + ' :: ' + t.trim().slice(0, 80) }); }
  // controls
  const ctl = [...root.querySelectorAll('button,a,summary,select,input:not([type=hidden]),textarea,[role=button]')].filter(vis);
  for (const el of ctl) {
    const r = el.getBoundingClientRect();
    if (mob && (r.height < 28 || r.width < 28) && !el.closest('.elink') && !el.classList.contains('elink') && el.tagName !== 'A' && !(el.tagName === 'INPUT' && /checkbox|radio/.test(el.type))) out.push({ k: 'small-tap', d: desc(el) + ` ${Math.round(r.width)}x${Math.round(r.height)}` });
    if ((el.tagName === 'BUTTON' || el.tagName === 'SUMMARY') && !(el.innerText || '').trim() && !el.querySelector('svg,img') && !el.getAttribute('aria-label') && !el.title) out.push({ k: 'empty-button', d: desc(el) + ' :: ' + el.outerHTML.slice(0, 140) });
  }
  // overlapping controls
  const rs = ctl.filter(e => { const s = getComputedStyle(e); return !inFixed(e) && s.display !== 'inline'; }).map(e => [e, e.getBoundingClientRect()]);
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const [a, ra] = rs[i], [b, rb] = rs[j]; if (a.contains(b) || b.contains(a)) continue;
    const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ox > 4 && oy > 4) out.push({ k: 'overlap', d: desc(a) + ' <> ' + desc(b) });
  }
  // pop-up box bigger than the screen with no way to scroll
  document.querySelectorAll('.qs-box').forEach(b => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); if (r.width > vw + 1) out.push({ k: 'modal-wide', d: `${Math.round(r.width)}px` }); if (r.bottom > vh + 2 && !/auto|scroll/.test(s.overflowY) && !/auto|scroll/.test(getComputedStyle(b.parentElement).overflowY)) out.push({ k: 'modal-tall-noscroll', d: `${Math.round(r.height)}px` }); });
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: +W, height: +H }, isMobile: MOB === '1', hasTouch: MOB === '1', deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: fs.readFileSync(__dirname + '/fonts.css', 'utf8') }));
  await ctx.route('**/qa-fonts/**', r => { const p = new URL(r.request().url()).pathname.replace('/qa-fonts/', ''); r.fulfill({ body: fs.readFileSync(__dirname + '/node_modules/@fontsource/' + p) }); });
  await ctx.route('**/qa-img/**', r => { const n = new URL(r.request().url()).pathname.split('/').pop(); const ext = n.split('.').pop(); r.fulfill({ contentType: 'image/' + (ext === 'jpg' ? 'jpeg' : ext), body: fs.readFileSync(__dirname + '/img/' + n) }); });
  await ctx.route(/api\.github\.com/, r => { const u = r.request().url(); if (/contents\/data\/campaign\.json/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: 'qa', size: camp.length, encoding: 'base64', content: Buffer.from(camp).toString('base64') }) }); r.fulfill({ contentType: 'application/json', body: '[]' }); });
  await ctx.route(/ntfy\.sh|gstatic\.com|github\.io|cdnjs/, r => r.abort());
  await ctx.addInitScript(({ camp, dmHash, MODE, MYPC }) => {
    if (sessionStorage.getItem('qa.keep')) return; sessionStorage.setItem('qa.keep', '1');
    localStorage.clear(); localStorage.setItem('ygh.campaign', camp); localStorage.setItem('ygh.store', '"ls"'); localStorage.setItem('ygh.sha', '"qa"'); localStorage.setItem('ygh.shaAt', JSON.stringify(JSON.parse(camp).savedAt));
    if (MODE === 'dm') localStorage.setItem('ygh.dm', JSON.stringify(dmHash)); else { localStorage.setItem('ygh.myPc', JSON.stringify(MYPC)); }
    window.print = () => { }; window.open = () => null;
  }, { camp, dmHash, MODE, MYPC });

  await ctx.addInitScript(() => {
    window.__qaList = (root, withHeader) => {
      const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true }) && !el.disabled; };
      const base = [...root.querySelectorAll('button,a,summary,select,[data-act],[role=button],.elink,label.chk,input[type=checkbox]')];
      const set = new Set(base);
      const ptr = [...root.querySelectorAll('img,div,span,li,td,tr,b,i,h2,h3,h4,p,section,article,label')].filter(e => !set.has(e) && !e.closest('button,a,summary,select,[data-act],[role=button],.elink,label.chk,input[type=checkbox]') && /pointer|zoom-in/.test(getComputedStyle(e).cursor) && !(e.parentElement && /pointer|zoom-in/.test(getComputedStyle(e.parentElement).cursor)));
      const all = base.concat(ptr).sort((a, b) => a.compareDocumentPosition(b) & 2 ? 1 : -1);
      return all.filter(vis).filter(e => !e.closest('#mainNav,#subNav') && !(e.closest('header') && !e.closest('.qs')));
    };
  });
  let page;
  const fresh = async () => { if (page) await page.close(); page = await ctx.newPage(); page.on('pageerror', e => errors.push({ where: cur, e: String(e).slice(0, 300) })); page.on('console', m => { if (m.type() === 'error' && !/net::|Failed to load resource|firebase|gstatic|ERR_/i.test(m.text())) errors.push({ where: cur, e: m.text().slice(0, 300) }) }); page.on('dialog', d => d.dismiss()); page.on('filechooser', () => { }); await page.goto(BASE); await page.waitForTimeout(1500); await closeModals(); };
  let cur = 'boot';
  const shot = async (name, full) => { if (SHOTS !== '1') return; const f = `${String(++shotN).padStart(3, '0')}-${name.replace(/[^\w-]+/g, '_').slice(0, 70)}.png`; await page.screenshot({ path: path.join(OUT, f), fullPage: !!full }).catch(() => { }); return f; };
  const check = async where => note(where, await page.evaluate(checksFn, MOB === '1'));
  const modals = () => page.$$eval('.qs', l => l.length);
  async function closeModals() { for (let i = 0; i < 4 && await modals(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); if (!await modals()) break; const x = await page.$('.qs:last-of-type .qs-x, .qs:last-of-type [data-x], .qs:last-of-type .close'); if (x) { await x.click({ force: true }).catch(() => { }); await page.waitForTimeout(150); continue; } const c = await page.$('.qs:last-of-type button:text-matches("^(Cancel|Close|Later|Done|No|Not now|Decide later|OK)$","i")'); if (c) { await c.click({ force: true }).catch(() => { }); await page.waitForTimeout(150); continue; } await page.evaluate(() => document.querySelector('.qs:last-of-type')?.remove()); } }
  const state = () => page.evaluate(() => [UI.tab, UI.rosterSub, UI.pGuild, UI.pWorld, UI.pNpc].join('|'));
  // control enumeration inside a root
  const listCtl = (rootSel) => page.evaluate(rootSel => {
    const root = document.querySelector(rootSel); if (!root) return [];
    const seen = {}; return window.__qaList(root).map((e, i) => { const t = (e.innerText || e.title || e.getAttribute('aria-label') || e.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 40); const k = [e.tagName, e.dataset.act || '', e.dataset.f || '', e.dataset.l ? e.dataset.l.split(':')[0] : '', e.className && typeof e.className === 'string' ? e.className.split(' ')[0] : '', t].join('|'); seen[k] = (seen[k] || 0) + 1; return { i, k, n: seen[k], t, tag: e.tagName }; });
  }, rootSel);
  async function clickNth(rootSel, i) { return page.evaluate(([rootSel, i]) => { const root = document.querySelector(rootSel); const e = window.__qaList(root)[i]; if (!e) return false; e.scrollIntoView({ block: 'center' }); if (e.tagName === 'SELECT') { if (e.options.length > 1) { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); } return true; } if (e.tagName === 'A' && e.href && !e.classList.contains('elink') && !e.dataset.act && /^http/.test(e.getAttribute('href') || '')) return 'link'; e.click(); return true; }, [rootSel, i]); }

  // crawl all controls of a view; open pop-ups get checked, screenshotted and crawled one level deep
  async function crawlView(name, goto) {
    cur = name; await fresh(); await goto(); await page.waitForTimeout(500);
    await check(name); await shot(name, true);
    // expanded-all screenshot
    const opened = await page.evaluate(() => { let n = 0; document.querySelectorAll('main details:not([open]), #tab-p details:not([open])').forEach(d => { d.open = true; n++ }); return n; });
    if (opened) { await page.waitForTimeout(400); await check(name + ' [all expanded]'); await shot(name + '-expanded', true); await fresh(); await goto(); await page.waitForTimeout(400); }
    const base = await state(); const done = {}; let guard = 0, refreshed = false;
    for (let pass = 0; pass < 600 && guard < 400; pass++) {
      const ctl = await listCtl('body'); const LAST = /preview|^notices$|^desktop$|^phone$/i; const cand = ctl.filter(c => !done[c.k + '#' + c.n] && c.n <= 2 && !SKIP.test(c.t)); const next = cand.find(c => !LAST.test(c.t)) || cand[0];
      if (process.env.DEBUG) console.log('CLICK', next?.k, next?.n, ctl.length); if (!next && !refreshed) { refreshed = true; await fresh(); await goto(); await page.waitForTimeout(400); continue; } if (next) refreshed = false; if (!next) { if (process.env.DEBUG) console.log('END', ctl.filter(c=>!done[c.k+'#'+c.n]).slice(0,10).map(c=>c.k+'#'+c.n+(SKIP.test(c.t)?' SKIP':''))); break; } done[next.k + '#' + next.n] = 1; guard++;
      const before = await page.evaluate(() => document.querySelector('main').innerHTML.length + '|' + document.querySelectorAll('.qs').length);
      const r = await clickNth('body', next.i).catch(() => false); if (r !== true) continue;
      await page.waitForTimeout(450);
      const where = `${name} > ${next.t || next.k}`;
      if (await modals()) {
        cur = where; await check(where);
        const title = await page.evaluate(() => (document.querySelector('.qs:last-of-type h2,.qs:last-of-type h3,.qs:last-of-type .ch-name,.qs:last-of-type b')?.innerText || 'modal').slice(0, 40));
        const mk = name + '|' + title.replace(/\d+/g, '#'); seenModal[mk] = (seenModal[mk] || 0) + 1;
        if (seenModal[mk] <= 1) await shot(`${name}-POP-${title}`);
        // one level inside the pop-up
        const inner = (await listCtl('.qs:last-of-type')).filter(c => c.n <= 1 && !SKIP.test(c.t) && !/^(cancel|close|✕|×)$/i.test(c.t)).slice(0, 25);
        if (seenModal[mk] <= 1) for (const c of inner) {
          if (!await modals()) break; const depth = await modals();
          const cnt = await page.$$eval('.qs', l => l.length);
          const ok = await page.evaluate(([i]) => { const root = document.querySelector('.qs:last-of-type'); const e = window.__qaList(root, true)[i]; if (!e) return false; if (e.tagName === 'SELECT') return false; if (e.tagName === 'A' && /^http/.test(e.getAttribute('href') || '')) return false; e.click(); return true; }, [c.i]).catch(() => false);
          if (!ok) continue; await page.waitForTimeout(400);
          const w2 = where + ' > ' + (c.t || c.k); cur = w2;
          if ((await modals()) > depth) { await check(w2); const t2 = await page.evaluate(() => (document.querySelector('.qs:last-of-type h2,.qs:last-of-type h3,.qs:last-of-type b')?.innerText || 'modal').slice(0, 30)); const mk2 = name + '|' + title + '|' + t2.replace(/\d+/g, '#'); seenModal[mk2] = (seenModal[mk2] || 0) + 1; if (seenModal[mk2] <= 1) await shot(`${name}-POP2-${t2}`); await page.keyboard.press('Escape'); await page.waitForTimeout(150); while ((await modals()) > depth) await page.evaluate(() => document.querySelector('.qs:last-of-type')?.remove()); }
          else if (await modals()) { await check(w2); }
          else break; // pop-up closed itself
        }
        await closeModals();
      } else {
        const after = await page.evaluate(() => document.querySelector('main').innerHTML.length + '|' + document.querySelectorAll('.qs').length);
        if (after !== before) { cur = where; await check(where); }
      }
      if ((await state()) !== base) { const st = await state(); issues.push({ where, k: 'navigated', d: st }); await fresh(); await goto(); await page.waitForTimeout(300); }
    }
  }

  const tab = t => async () => { await page.click(`#mainNav [data-tab="${t}"]`); await page.waitForTimeout(500); };
  const sub = (t, s) => async () => { await tab(t)(); const b = await page.$(`#subNav [data-sub="${s}"]`); if (b) { await b.click(); await page.waitForTimeout(500); } };
  const menu = g => async () => { await page.click('#hdrMore summary'); await page.waitForTimeout(200); await page.click(`#hdrMore [data-go="${g}"]`); await page.waitForTimeout(600); };

  // header + menu once
  if (!process.env.VIEWS) { cur = 'header'; await fresh(); await check('home (header)');
  await page.click('#hdrMore summary').catch(() => { }); await page.waitForTimeout(300); await check('header menu open'); await shot('header-menu');
  await page.click('#hdrMore summary').catch(() => { });
  for (const sel of ['#qsBtn', '#dmBtn', '#fbBtn', '#aiMode']) { const b = await page.$(sel); if (b && await b.isVisible()) { await b.click(); await page.waitForTimeout(500); cur = 'header ' + sel; await check(cur); if (await modals()) await shot('header-' + sel); await closeModals(); } }
  if (MODE === 'dm') { await page.click('#qsBtn').catch(() => { }); await page.waitForTimeout(300); await page.keyboard.type('Bir'); await page.waitForTimeout(500); cur = 'search results'; await check(cur); await shot('search-results'); await closeModals(); } }

  const views = [];
  if (MODE === 'dm') {
    views.push(['home', tab('home')], ['quests', tab('jobs')], ['guild-hall', sub('guild', 'shop')], ['guild-members', sub('guild', 'members')], ['npcs', sub('npcs', 'npcs')], ['council', sub('npcs', 'council')], ['bestiary', sub('npcs', 'bestiary')], ['shops', tab('market')], ['maps', sub('world', 'maps')], ['worlds', sub('world', 'worlds')], ['print', menu('print')], ['settings', menu('settings')]);
  } else {
    views.push(['p-char', tab('p-char')], ['p-party', tab('p-party')], ['p-quests', tab('p-board')]);
    views.push(['p-guild', tab('p-guild')]);
    views.push(['p-npcs', tab('p-council')], ['p-world', tab('p-map')]);
    for (const [t, attr, v] of [['p-guild', 'pguild', 'ledger'], ['p-council', 'pnpc', 'council'], ['p-map', 'pworld', 'shops']]) views.push([`${t}-${v}`, async () => { await tab(t)(); await page.click(`[data-${attr}="${v}"]`); await page.waitForTimeout(600); }]);
  }
  if (MODE === 'dm') {
    // sub-tabs not in the list above
    await fresh(); for (const t of ['home', 'jobs', 'guild', 'npcs', 'market', 'world']) { await tab(t)(); const subs = await page.$$eval('#subNav [data-sub]', l => l.map(b => b.dataset.sub)); for (const s of subs) if (!views.some(v => v[0].includes(s)) && !['shop', 'members', 'npcs', 'council', 'bestiary', 'maps', 'worlds'].includes(s)) views.push([`${t}-${s}`, sub(t, s)]); }
  }
  const only = process.env.VIEWS ? process.env.VIEWS.split(',') : null;
  for (const [n, g] of views) { if (only && !only.includes(n)) continue; process.stdout.write(n + ' '); try { await crawlView(n, g); } catch (e) { errors.push({ where: n, e: 'CRAWLER: ' + String(e).slice(0, 200) }); } }
  fs.writeFileSync(path.join(OUT, 'issues.json'), JSON.stringify({ issues, errors }, null, 1));
  console.log('\nissues', issues.length, 'errors', errors.length, 'shots', shotN);
  await browser.close();
})();
