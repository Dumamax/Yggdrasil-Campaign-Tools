// UI crawl for the Guild Hall: visits every tab/sub-tab, clicks every reachable control,
// screenshots views + pop-ups and runs automated layout checks.
// usage: node crawl.js <label> <width> <height> <mobile 0|1> <dm|player> [shots 0|1]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [label, W, H, MOB, MODE, STEPS] = process.argv.slice(2); const SHOTS='1';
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
  const fresh = async () => { if (page) await page.close(); page = await ctx.newPage(); page.on('pageerror', e => errors.push({ where: cur, e: String(e).slice(0, 300) })); page.on('console', m => { if (m.type() === 'error' && !/net::|Failed to load resource|firebase|gstatic|ERR_/i.test(m.text())) errors.push({ where: cur, e: m.text().slice(0, 300) }) }); page.on('dialog', d => d.dismiss()); page.on('filechooser', () => { }); await page.goto(BASE); await page.waitForTimeout(1500); };
  let cur='v'; await fresh();
  const steps = JSON.parse(STEPS); let n = 0;
  for (const st of steps) {
    if (st.js) await page.evaluate(st.js);
    if (st.click) await page.click(st.click, { force: true });
    if (st.wait) await page.waitForTimeout(st.wait); else await page.waitForTimeout(500);
    if (st.shot) await page.screenshot({ path: path.join(OUT, st.shot + '.png'), fullPage: !!st.full });
    if (st.log) console.log('LOG', JSON.stringify(await page.evaluate(st.log)));
    if (st.check) console.log(JSON.stringify(await page.evaluate(checksFn, MOB === '1')).slice(0, 3000));
  }
  await browser.close();
})();
