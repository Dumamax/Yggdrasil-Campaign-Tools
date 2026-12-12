// Layout checks run inside the page (page.evaluate(checksFn, isPhone)). Used by crawl.js and tests/run.js.
function checksFn(mob) {
  const vw = innerWidth, vh = innerHeight, out = [];
  const vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }); };
  const inFixed = el => { for (let a = el; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const desc = el => { let d = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''); const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 50); const p = el.closest('section[id],.qs-box,[data-npc],[data-job],[data-member],.tile,.card'); return d + (t ? ` "${t}"` : '') + (p && p !== el ? ' in ' + (p.id || p.className.split(' ')[0]) : ''); };
  // an open pop-up if there is one (the newest visible .qs), else the page. Hidden overlays like the search box don't count.
  const root = [...document.querySelectorAll('.qs')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0).pop() || document.body;
  if (document.documentElement.scrollWidth > vw + 1) out.push({ k: 'page-hscroll', d: `page ${document.documentElement.scrollWidth}px wide in ${vw}px viewport` });
  const all = [...root.querySelectorAll('*')].filter(e => !['SCRIPT', 'STYLE', 'OPTION', 'svg', 'path', 'BR'].includes(e.tagName) && !e.closest('svg'));
  // only a real scroller excuses running off the screen; overflow hidden/clip just cuts the content off
  const clipAnc = el => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll/.test(s.overflowX)) return a; } return null; };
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
module.exports = checksFn;
