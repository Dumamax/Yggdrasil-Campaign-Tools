/* ---------- Review mode (Dec 8): the DM's 👍/👎 marks on rules pop-ups, exported for Claude to fix ----------
   Device switch ygh.review (DM only). Marks live in C.review = {key:{s:"good"|"bad",c,h,at,src,what,label,ctx}}
   (comments travel in the public campaign file; the text as it looked when marked stays on this device in ygh.reviewText
   and only goes into the export). h = qhash of the source text: a mark whose text changed shows "changed: recheck". */
const Review=(()=>{
  const on=()=>{try{return localStorage.getItem("ygh.review")==="1"&&isDM()}catch(e){return false}};
  const R=()=>C.review||(C.review={});
  const TX=()=>{try{return JSON.parse(localStorage.getItem("ygh.reviewText")||"{}")}catch(e){return {}}};
  const putTx=(k,t)=>{try{const o=TX();o[k]=String(t||"").slice(0,2000);localStorage.setItem("ygh.reviewText",JSON.stringify(o))}catch(e){}};
  const WHERE={book:"Book import file",srd:"Free rules data (SRD)",sheet:"Character sheet",app:"App's own summary"};
  const bk=b=>`book:${b.book||"?"}|${b.kind||""}|${b.n}`;
  const live=new Map();
  const hashOf=o=>qhash(String(o.text||""));
  const changed=(k,o)=>{const r=R()[k];return !!(r&&o&&r.h!==hashOf(o))};
  /* o = {key, src: book|srd|sheet|app, what, label, ctx, text} */
  function bar(o){if(!on()||!o||!o.key)return "";live.set(o.key,o);const r=R()[o.key],ch=changed(o.key,o);
    return `<div class="rv${r?" rv-"+r.s:""}${ch?" rv-ch":""}" data-rv="${esc(o.key)}" data-nolink><span class="rv-what">${esc(o.what||WHERE[o.src]||"")}</span>`
      +`<button class="rv-b${r&&r.s==="good"&&!ch?" on":""}" data-rvs="good" title="Looks right">👍</button><button class="rv-b${r&&r.s==="bad"&&!ch?" on":""}" data-rvs="bad" title="Something's wrong">👎</button>`
      +(ch?`<span class="rv-st">changed since you marked it ${r.s==="good"?"👍":"👎"}: recheck</span>`:"")
      +(r&&r.s==="bad"?`<textarea rows="2" data-rvc placeholder="What's wrong, or what it should say (don't paste book text: this goes in the public campaign file)">${esc(r.c||"")}</textarea>`:"")+`</div>`}
  function add(el,o,where="beforeend"){const h=bar(o);if(h&&el)el.insertAdjacentHTML(where,h)}
  function redraw(k){const o=live.get(k);document.querySelectorAll(`[data-rv="${CSS.escape(k)}"]`).forEach(el=>{el.outerHTML=bar(o)})}
  function mark(k,s){const o=live.get(k);if(!o)return;const M=R(),r=M[k];
    if(r&&r.s===s&&!changed(k,o))delete M[k];
    else{M[k]={s,h:hashOf(o),at:Date.now(),src:o.src,what:o.what||"",label:o.label||"",ctx:o.ctx||""};if(s==="bad"&&r&&r.c)M[k].c=r.c;putTx(k,o.text)}
    commit();redraw(k);if(s==="bad"&&M[k])setTimeout(()=>{const t=document.querySelector(`[data-rv="${CSS.escape(k)}"] textarea`);if(t)t.focus()},30)}
  let ct=null;
  document.addEventListener("click",e=>{const b=e.target.closest("[data-rvs]");if(!b)return;e.stopPropagation();mark(b.closest("[data-rv]").dataset.rv,b.dataset.rvs)},true);
  document.addEventListener("input",e=>{const t=e.target.closest("[data-rvc]");if(!t)return;const k=t.closest("[data-rv]").dataset.rv;clearTimeout(ct);
    ct=setTimeout(()=>{const r=R()[k];if(!r)return;const v=t.value.trim();if((r.c||"")===v)return;if(v)r.c=v;else delete r.c;commit()},600)});
  /* ---------- Settings: switch, counts, the 👎 list, export ---------- */
  const list=()=>Object.entries(C.review||{}).map(([k,r])=>Object.assign({k},r));
  function settingsHTML(){const L=list(),bad=L.filter(x=>x.s==="bad").sort((a,b)=>b.at-a.at),flg=L.filter(x=>x.s==="flag").sort((a,b)=>b.at-a.at),good=L.filter(x=>x.s==="good").length,isOn=(()=>{try{return localStorage.getItem("ygh.review")==="1"}catch(e){return false}})();
    return `<label class="inline"><input type="checkbox" data-rvon${isOn?" checked":""}> Review mode on this device: 👍 / 👎 on rules pop-ups (features, spells, weapons and gear, standard actions)</label>
      <p class="hint">Each part of a pop-up gets its own buttons (sheet line, book or free-rules text, each weapon property). 👎 opens a comment box. Marks travel with the campaign, so don't paste book text into comments. When an entry changes after you marked it, its pop-up says "recheck".</p>
      <p><b>${good}</b> marked right · <b>${bad.length}</b> marked wrong</p>
      ${bad.length?`<div class="rv-list">${bad.map(x=>`<div class="rv-row"><b>${esc(x.ctx||x.k)}</b> <span class="muted">· ${esc(x.what||WHERE[x.src]||"")}${x.label?" · "+esc(x.label):""}</span>${x.c?`<div>${esc(x.c)}</div>`:'<div class="muted">No comment</div>'}<button class="btn small ghost" data-rvdel="${esc(x.k)}">Remove</button></div>`).join("")}</div>`:""}
      <h3 class="ch-seth">🚩 Flagged for later (${flg.length})</h3>
      ${flg.length?`<div class="rv-list">${flg.map(x=>`<div class="rv-row"><b>${esc(x.ctx||x.k)}</b> <span class="muted">· ${new Date(x.at).toLocaleDateString()}${x.label?" · "+esc(x.label):""}</span>${x.c?`<div>${esc(x.c)}</div>`:""}<button class="btn small ghost" data-rvdel="${esc(x.k)}">Done</button></div>`).join("")}</div>`:'<p class="muted">Nothing flagged. Use 🚩 at the top of any pop-up (DM View) to note something to deal with later.</p>'}
      <div class="actions"><button class="btn primary" data-rvexp${L.length?"":" disabled"}>Export for Claude</button><button class="btn" data-rvcopy${L.length?"":" disabled"}>Copy</button><button class="btn ghost" data-rvclear${L.length?"":" disabled"}>Clear all marks</button></div>`}
  function bindSettings(el){const re=()=>{el.innerHTML=settingsHTML()};
    el.onchange=e=>{if(e.target.matches("[data-rvon]")){try{localStorage.setItem("ygh.review",e.target.checked?"1":"0")}catch(x){}toast(e.target.checked?"Review mode on: open any rules pop-up":"Review mode off")}};
    el.onclick=async e=>{const t=e.target;
      if(t.closest("[data-rvdel]")){delete R()[t.closest("[data-rvdel]").dataset.rvdel];commit();re()}
      else if(t.closest("[data-rvexp]"))saveFile(`guild-hall-review-${new Date().toISOString().slice(0,10)}.md`,md(),"text/markdown");
      else if(t.closest("[data-rvcopy]"))copyText(md());
      else if(t.closest("[data-rvclear]")){if(await ask("Clear all review marks?","Every 👍 and 👎 and its comment goes. Export first if you still need them.",["Clear","Cancel"])===0){C.review={};commit();re()}}}}
  /* ---------- export: grouped by where the fix goes ---------- */
  function md(){const L=list(),tx=TX(),ord=["book","srd","sheet","app"],d=new Date().toLocaleString();
    const bad=L.filter(x=>x.s==="bad"),good=L.filter(x=>x.s==="good"),nf=L.filter(x=>x.s==="flag").length;
    let s=`# Guild Hall review export\n\nExported ${d} · ${bad.length} marked wrong · ${nf} flagged for later · ${good.length} marked right.\nKeys: \`book:<book>|<kind>|<name>\` = book import entry, \`srd:<kind>|<name>|<edition>\` = free rules data, \`sheet:<pc id>|<what>|<name>\` = a character's sheet, \`app:<what>|<name>\` = the app's own summaries.\n`;
    s+=`\n## Needs fixing\n`;
    ord.forEach(src=>{const G=bad.filter(x=>(x.src||"app")===src);if(!G.length)return;s+=`\n### ${WHERE[src]}\n`;
      G.forEach(x=>{s+=`\n- **${x.ctx||x.k}**: ${x.what||""}${x.label?` (${x.label})`:""}\n  - Comment: ${x.c?x.c.replace(/\n/g," "):"(none)"}\n  - Key: \`${x.k}\` · marked ${new Date(x.at).toLocaleString()}\n`;
        if(tx[x.k])s+=`  - Text when marked:\n\n${tx[x.k].split("\n").map(l=>"    > "+l).join("\n")}\n`})});
    const flg=L.filter(x=>x.s==="flag");if(flg.length){s+=`\n## Flagged for later\n`;flg.forEach(x=>{s+=`\n- **${x.ctx||x.k}**${x.label?` (${x.label})`:""}\n  - Note: ${x.c?x.c.replace(/\n/g," "):"(none)"}\n  - Key: \`${x.k}\` · flagged ${new Date(x.at).toLocaleString()}\n`;
      if(tx[x.k])s+=`  - Pop-up when flagged:\n\n${tx[x.k].split("\n").map(l=>"    > "+l).join("\n")}\n`})}
    s+=`\n## Looks right\n\n`+(good.length?good.map(x=>`- ${x.ctx||x.k}: ${x.what||""} \`${x.k}\``).join("\n"):"(none yet)")+"\n";return s}
  /* ---------- 🚩 flag any pop-up for later (DM View, review mode on or off) ---------- */
  const NOTFOUND=/Nothing more on this one/i;
  function flagBtn(box){if(!isDM()||box._fl)return;const h=box.querySelector("h2");if(!h)return;box._fl=1;
    const title=h.textContent.trim(),qs=[...document.querySelectorAll(".qs")],me=box.closest(".qs"),prev=qs[qs.indexOf(me)-1];
    /* where it was opened from: the character sheet (or pop-up) underneath */
    const from=prev?((prev.querySelector(".cb-name,.ch-name,.cs-name,[data-pcname]")||prev.querySelector("h2")||{}).textContent||"").trim():"",k=`flag:${title}|${from}`;
    const b=document.createElement("button");b.className="rv-flag"+(R()[k]?" on":"");b.title=R()[k]?"Flagged for later: tap to edit or remove":"Flag this for later";b.textContent="🚩";
    b.onclick=async e=>{e.stopPropagation();const M=R(),r=M[k],miss=NOTFOUND.test(box.innerText);
      const note=await askText(r?"Flagged for later":"Flag for later",`<b>${esc(title)}</b>${from?` (from ${esc(from)})`:""}${miss?"<br>No matching entry was found.":""}<br><br>What should happen with it? It's listed in Settings → Review rules and in the export.${r?" Leave empty and save to remove the flag.":""}`,[],miss?"e.g. missing entry: link it to the book's item":"What's wrong or what to do");
      if(note===null)return;if(r&&!note.trim()){delete M[k];b.classList.remove("on");commit();toast("Flag removed");return}
      M[k]={s:"flag",c:note.trim()||(miss?"No matching entry found":""),at:Date.now(),src:"flag",what:"Pop-up",label:miss?"no entry found":"",ctx:from?`${from}: ${title}`:title};putTx(k,box.innerText.replace(/^[\s🚩✕]+/u,"").replace(/\n(👍|👎|Close|Link to a rule|Paste book text|Edit book text)(?=\n|$)/g,"").replace(/\n{2,}/g,"\n").trim().slice(0,1500));
      b.classList.add("on");commit();if(typeof Sync!=="undefined"&&Sync.soon)Sync.soon();toast("Flagged for later")};
    box.prepend(b)}
  try{new MutationObserver(()=>document.querySelectorAll(".qs-box.cb-modal").forEach(flagBtn)).observe(document.body,{childList:true})}catch(e){}
  return {bar,add,bk,on,settingsHTML,bindSettings,md,flagBtn}})();
