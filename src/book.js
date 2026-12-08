/* Book text (Dec 2026): rules text the DM pastes from their own books, kept in the private part of the live database
   (private/<KEY>/rules/<key> = {n,t,kind,at}), never in the campaign file or the public repo. Readable by the DM accounts
   and by players the DM approves (private/<KEY>/readers/<uid>); players ask once via req/<uid> after a Google sign-in.
   Pop-ups prefer it over the free rules and our own summaries. Cached on each device in IDB kv book:1. */
const Book=(()=>{let DATA={},IX=new Map(),state="signin",REQ={},RD={},unsub=[],retry=null;
  const key=n=>String(n||"").toLowerCase().replace(/^metamagic:\s*/,"").replace(/^level \d+:\s*/,"").replace(/[’']/g,"'").replace(/\s+/g," ").trim();
  const fbKey=k=>k.replace(/[.#$\[\]\/]/g,"_").slice(0,200);
  function setData(v,save){DATA=v||{};IX=new Map(Object.values(DATA).filter(x=>x&&x.n&&x.t).map(x=>[key(x.n),x]));if(save)try{IDB.set("book:1",JSON.stringify(DATA))}catch(e){}try{Combat.refresh()}catch(e){}}
  IDB.get("book:1").then(t=>{if(t&&!IX.size)setData(JSON.parse(t))}).catch(()=>{});
  const get=n=>IX.get(key(n))||null,count=()=>IX.size;
  function onAuth(){unsub.forEach(f=>{try{f()}catch(e){}});unsub=[];clearTimeout(retry);const me=Live.me();
    if(!me){state="signin";refreshUI();return}state="pending";refreshUI();
    unsub.push(Live.privWatch("rules",v=>{state=me.dm?"dm":"ok";setData(v,true);refreshUI()},()=>{state="pending";
      if(!me.dm)Live.privSet(`req/${me.uid}`,{email:me.email||"",name:me.name||"",at:Date.now()}).catch(()=>{});
      refreshUI();retry=setTimeout(onAuth,60000)}));
    if(me.dm){unsub.push(Live.privWatch("req",v=>{REQ=v||{};refreshUI()}));unsub.push(Live.privWatch("readers",v=>{RD=v||{};refreshUI()}))}}
  function refreshUI(){try{Live.refresh()}catch(e){}document.querySelectorAll("[data-bookp]").forEach(el=>el.innerHTML=playerHTML())}
  /* ---------- players: ⚙ on their sheet ---------- */
  function playerHTML(){const me=Live.me();
    if(state==="ok"||state==="dm")return `<p>✓ Book text is on${me?` for <b>${esc(me.email)}</b>`:""} (${count()} entries). <button class="btn small" data-book="out">Sign out</button></p>`;
    if(me)return `<p>Signed in as <b>${esc(me.email)}</b>. Waiting for the DM to let you in (Settings → Live table). <button class="btn small" data-book="out">Sign out</button></p>`;
    return `<p class="muted">Your DM can add rules text from their own books. Sign in with Google once to see it in your pop-ups.</p><p><button class="btn small" data-book="in">Sign in with Google</button></p>`}
  function playerClick(e){const a=e.target.closest("[data-book]")?.dataset.book;if(a==="in")Live.signInAny();else if(a==="out")Live.signOutAny()}
  /* ---------- DM: Settings → Live table ---------- */
  function dmHTML(){if(!Live.me()?.dm)return "";const rq=Object.entries(REQ),rd=Object.entries(RD);
    return `<h3>📚 Book text</h3><p class="hint">Text you paste from your own books. It's stored only in the private part of the live table, never in the GitHub save. You and the players you let in see it in rules pop-ups.</p>
      <p><b>${count()}</b> entries. <button class="btn small primary" data-bk="import">＋ Import from a book</button> <button class="btn small" data-bk="manage">Manage</button></p>
      ${rq.length?`<p><b>Asking to see it:</b></p>${rq.map(([u,x])=>`<div class="bk-row"><span>${esc(x.name||"")} <span class="muted">${esc(x.email||"")}</span></span><button class="btn small primary" data-bk="ok" data-u="${esc(u)}">Let in</button><button class="btn small" data-bk="no" data-u="${esc(u)}">Ignore</button></div>`).join("")}`:""}
      ${rd.length?`<details><summary>Players who can see it (${rd.length})</summary>${rd.map(([u,x])=>`<div class="bk-row"><span>${esc(x.name||"")} <span class="muted">${esc(x.email||"")}</span></span><button class="btn small" data-bk="rm" data-u="${esc(u)}">Remove</button></div>`).join("")}</details>`:'<p class="muted">Players ask to see it from ⚙ on their Character tab.</p>'}
      <details><summary>Database rules (paste into Firebase once)</summary><p class="hint">Firebase console → Realtime Database → Rules: replace everything with this and Publish. It keeps today's rules and adds book text and player access.</p><textarea rows="12" readonly class="bk-rules">${esc(Live.dbRules())}</textarea><button class="btn small" data-bk="copyrules">Copy</button></details>`}
  function dmClick(e){const b=e.target.closest("[data-bk]");if(!b)return;const a=b.dataset.bk,u=b.dataset.u;
    if(a==="import")importer();else if(a==="manage")manage();
    else if(a==="ok"){const x=REQ[u]||{};Live.privSet(`readers/${u}`,{email:x.email||"",name:x.name||"",at:Date.now()}).then(()=>Live.privSet(`req/${u}`,null)).then(()=>toast(`${x.name||x.email} can see book text now`)).catch(er=>toast(er.message))}
    else if(a==="no")Live.privSet(`req/${u}`,null).catch(er=>toast(er.message));
    else if(a==="rm")Live.privSet(`readers/${u}`,null).catch(er=>toast(er.message));
    else if(a==="copyrules"){navigator.clipboard?.writeText(Live.dbRules()).then(()=>toast("Copied"),()=>toast("Select the text and copy it"))}}
  /* ---------- parsing pasted book text ---------- */
  const SMALL=/^(of|the|a|an|and|or|to|in|on|with|for|from|by|at|vs\.?)$/i,NOTHEAD=/^(casting time|range|components?|duration|cost|prerequisite|level|hit points|armor class|speed|creature type|size)\b/i;
  const title=s=>s===s.toUpperCase()?s.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()).replace(/\b(Of|The|A|An|And|Or|To|In|On|With|For|From|By|At)\b/g,(w,_,i)=>i?w.toLowerCase():w):s;
  function isHead(l){l=l.trim();if(!l||l.length>48||/[.,;!?)]$/.test(l)||/^\d/.test(l)||NOTHEAD.test(l)&&!/^level \d+:/i.test(l))return false;
    if(l.includes(":")&&!/^level \d+:/i.test(l))return false;const w=l.replace(/^level \d+:\s*/i,"").split(/\s+/);
    return w.length>=1&&w.length<=6&&w.every((x,i)=>/^[A-Z(’'"]/.test(x)||i>0&&SMALL.test(x))}
  function reflow(lines){const out=[];lines.forEach(l=>{l=l.replace(/^[•●▪]\s*/,"- ").trim();if(!l)return;const p=out[out.length-1];
      if(!p||/^- /.test(l)||/[.:!?"”)]$/.test(p)&&/^[A-Z"“(]/.test(l)||p.length<60&&/^[A-Z][\w ’']{1,25}: /.test(p)&&/^[A-Z]/.test(l))out.push(l);else out[out.length-1]=p.endsWith("-")&&!p.endsWith(" -")?p.slice(0,-1)+l:p+" "+l});return out}
  function parse(text,leadins){const L=String(text||"").replace(/\r/g,"").split("\n"),E=[];let cur=null;
    L.forEach((l,i)=>{if(isHead(l)){const nx=(L.slice(i+1).find(x=>x.trim())||"").trim();cur={n:title(l.trim().replace(/^level \d+:\s*/i,"")),lines:[],kind:/^(level \d+ \w+|\w+ cantrip)\b/i.test(nx)?"spell":"feature"};E.push(cur)}
      else if(cur)cur.lines.push(l)});
    let out=E.map(e=>({n:e.n,kind:e.kind,t:reflow(e.lines).join("\n")}));
    if(leadins)out=out.flatMap(e=>{const ps=e.t.split("\n"),head=[],subs=[];ps.forEach(p=>{const h=p.match(/^([A-Z][\w'’-]*(?: (?:[A-Z][\w'’-]*|of|the|and)){0,4})\.\s+(.+)/);if(h)subs.push({n:h[1],kind:"trait",t:h[2]});else if(subs.length)subs[subs.length-1].t+="\n"+p;else head.push(p)});
      return [...(head.join("").trim()?[{n:e.n,kind:e.kind,t:head.join("\n")}]:[]),...subs]});
    return out.filter(e=>e.n&&e.t.trim())}
  function partyNames(){const s=new Set();try{PCs.list().forEach(m=>{const K=Combat.K,p=K.P(m);
      String(p.features||"").split(/\n|;\s+/).forEach(l=>{const n=l.split(/[:(]/)[0].trim();if(n)s.add(key(n));(l.match(/[A-Z][a-z]+ Spell\b/g)||[]).forEach(x=>s.add(key(x)))});
      K.spells(m).forEach(e=>s.add(key(K.spellOf(e)?.name||e.name)));K.resList(m).forEach(r=>s.add(key(r.name)));String(p.attacks||"").split("\n").forEach(l=>s.add(key(l.split("|")[0])))})}catch(e){}return s}
  /* ---------- importer ---------- */
  function importer(){const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let E=[],sel=[],used=partyNames(),only=false,text="",lead=false;
    const step1=()=>{box.innerHTML=`<h2>Import book text</h2><p class="muted">Copy a section from your book (a class or subclass, the species chapter, a list of spells…) and paste it here. Headings on their own line become separate entries; you check them before anything is saved.</p>
      <textarea class="bk-paste" rows="14" placeholder="Paste here">${esc(text)}</textarea>
      <label class="bk-chk"><input type="checkbox" data-lead${lead?" checked":""}> Also split “Name.” lead-ins into their own entries (species traits like “Flight.”, “Wind Caller.”)</label>
      <div class="actions"><button class="btn primary" data-bkgo>Find entries</button><button class="btn" data-close>Cancel</button></div>`};
    const step2=()=>{const list=E.map((e,i)=>({e,i})).filter(x=>!only||used.has(key(x.e.n)));
      box.innerHTML=`<h2>${E.length} entries found</h2><p class="muted">Untick anything that isn't a rule (tables, intros). Fix names so they match the sheet. ✓ marks names your party uses. Existing entries with the same name are replaced.</p>
        <label class="bk-chk"><input type="checkbox" data-only${only?" checked":""}> Only show ones the party uses</label>
        <div class="bk-list">${list.map(({e,i})=>`<div class="bk-it${sel[i]?"":" off"}"><div class="bk-top"><input type="checkbox" data-sel="${i}"${sel[i]?" checked":""}><input class="bk-n" data-n="${i}" value="${esc(e.n)}"><select data-k="${i}">${[["feature","Feature"],["trait","Trait"],["spell","Spell"],["other","Other"]].map(([v,l])=>`<option value="${v}"${e.kind===v?" selected":""}>${l}</option>`).join("")}</select>${used.has(key(e.n))?'<span class="bk-use">✓ party</span>':""}${get(e.n)?'<span class="muted">replaces saved</span>':""}${i?`<button class="btn ghost small" data-merge="${i}" title="Join onto the entry above">↥ Merge up</button>`:""}</div><details><summary class="muted">${esc(e.t.slice(0,140))}${e.t.length>140?"…":""}</summary><div class="cb-rules">${rulesHTML(e.t)}</div></details></div>`).join("")||'<p class="muted">Nothing to show.</p>'}</div>
        <div class="actions"><button class="btn primary" data-save>Save ${sel.filter(Boolean).length} entries</button><button class="btn" data-back>← Back</button><button class="btn" data-close>Cancel</button></div>`};
    step1();
    box.addEventListener("input",e=>{const t=e.target;if(t.classList.contains("bk-paste"))text=t.value;if(t.dataset.n!=null)E[+t.dataset.n].n=t.value});
    box.addEventListener("change",e=>{const t=e.target;if(t.dataset.lead!=null)lead=t.checked;if(t.dataset.only!=null){only=t.checked;step2()}
      if(t.dataset.sel!=null){sel[+t.dataset.sel]=t.checked;t.closest(".bk-it").classList.toggle("off",!t.checked);box.querySelector("[data-save]").textContent=`Save ${sel.filter(Boolean).length} entries`}
      if(t.dataset.k!=null)E[+t.dataset.k].kind=t.value});
    box.addEventListener("click",e=>{const t=e.target;
      if(t.closest("[data-close]")){w.close();return}
      if(t.closest("[data-bkgo]")){E=parse(text,lead);if(!E.length)return toast("No headings found: check that each name is on its own line");sel=E.map(x=>x.t.length>=40);step2();box.scrollTop=0;return}
      if(t.closest("[data-back]")){step1();return}
      const mg=t.closest("[data-merge]");if(mg){const i=+mg.dataset.merge;E[i-1].t+="\n"+E[i].n+"\n"+E[i].t;E.splice(i,1);sel.splice(i,1);step2();return}
      if(t.closest("[data-save]")){const L=E.filter((x,i)=>sel[i]);if(!L.length)return toast("Nothing ticked");
        Promise.all(L.map(x=>Live.privSet(`rules/${fbKey(key(x.n))}`,{n:x.n.trim(),t:x.t,kind:x.kind,at:Date.now()}))).then(()=>{toast(`${L.length} entries saved`);w.close()}).catch(er=>toast("Couldn't save: "+er.message))}});}
  /* one entry, from a pop-up (DM) */
  function addOne(name,done){const ex=get(name);const w=modal(`<h2>Book text: ${esc(name)}</h2><p class="muted">Paste the text from your book. It's kept private (live table only).</p>
      <label>Name <input data-f="n" value="${esc(ex?.n||name)}"></label><textarea data-f="t" rows="12" placeholder="Paste here">${esc(ex?.t||"")}</textarea>
      <div class="actions"><button class="btn primary" data-ok>Save</button>${ex?'<button class="btn danger" data-del>Delete</button>':""}<button class="btn" data-close>Cancel</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))return w.close();
      if(e.target.closest("[data-del]")){Live.privSet(`rules/${fbKey(key(ex.n))}`,null).then(()=>{toast("Deleted");w.close();done&&done()}).catch(er=>toast(er.message));return}
      if(!e.target.closest("[data-ok]"))return;const n=w.el.querySelector('[data-f="n"]').value.trim(),t=reflow(w.el.querySelector('[data-f="t"]').value.split("\n")).join("\n");if(!n||!t)return toast("Name and text, please");
      Live.privSet(`rules/${fbKey(key(n))}`,{n,t,kind:ex?.kind||"feature",at:Date.now()}).then(()=>{toast("Saved");w.close();done&&done()}).catch(er=>toast("Couldn't save: "+er.message))})}
  function manage(){const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let q="";
    const draw=()=>{const L=[...IX.values()].filter(x=>!q||key(x.n).includes(key(q))).sort((a,b)=>a.n.localeCompare(b.n));
      box.innerHTML=`<h2>Book text (${IX.size})</h2><input class="bk-q" placeholder="Search" value="${esc(q)}"><div class="bk-list">${L.map(x=>`<div class="bk-row"><b>${esc(x.n)}</b><span class="muted">${esc(x.kind||"")}</span><button class="btn small" data-ed="${esc(x.n)}">Edit</button></div>`).join("")||'<p class="muted">Nothing yet.</p>'}</div><div class="actions"><button class="btn" data-close>Close</button></div>`;
      const qi=box.querySelector(".bk-q");qi.oninput=()=>{q=qi.value;const p=qi.selectionStart;draw();const n=box.querySelector(".bk-q");n.focus();n.setSelectionRange(p,p)}};
    draw();box.addEventListener("click",e=>{if(e.target.closest("[data-close]"))return w.close();const ed=e.target.closest("[data-ed]");if(ed)addOne(ed.dataset.ed,draw)})}
  return {get,count,key,onAuth,playerHTML,playerClick,dmHTML,dmClick,addOne,importer,parse,_set:v=>setData(v)}})();
