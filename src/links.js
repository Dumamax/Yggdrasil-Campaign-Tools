/* ===== LINKS: names in quests, notices and cards become tappable (NPCs, party members, worlds, places, maps, monsters) =====
   Works on rendered text, so every view gets it without changes: a MutationObserver walks new text inside SCOPE and wraps
   known names in <a class="elink" data-l="type:id">. Tapping opens a pop-up (NPC/PC full view, world card, place card, map viewer,
   stat block). Player View only links what players can already see (shown NPCs, visible maps; monsters are DM-only). */
const Links=(()=>{
  const SCOPE="#tab-jobs,#homeView,#tab-roster,#tab-p,#tab-maps,.qs-box";
  const SKIP="input,textarea,select,option,button,a,script,style,.elink,.card-head,.tile-head,.pc-big-head,.w-head,.cb,.sb-block,.sb-name,.crop,.qs-box h2,.tile-body h4.gen-name,.pv-h,.mapv,h1.pr-title,[data-nolink]";
  let idx=null,sig="",pend=new Set(),t=null,wantSRD=false;
  const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  function build(){const dm=isDM(),E=[];const add=(n,t,id,ci)=>{n=String(n||"").trim();if(n.length>=3)E.push({n,t,id,ci})};
    const lastSeen={};
    C.roster.forEach(m=>{const pc=/^(Active|Inactive|Retired) PC$/.test(m.kind||""),mem=NPCs.isMember(m);if(!dm&&!pc&&!mem&&!m.shown)return;
      const n=String(m.name||"").trim();if(!n)return;add(n,"npc",m.id);
      const plain=n.replace(/\s*["“][^"”]+["”]\s*/g," ").replace(/\s+/g," ").trim();if(plain!==n)add(plain,"npc",m.id);
      const nick=(n.match(/["“]([^"”]{4,})["”]/)||[])[1];if(nick)add(nick,"npc",m.id);
      const parts=plain.split(" ");if(parts.length>1){const last=parts[parts.length-1];if(last.length>=5&&/^\p{Lu}/u.test(last))(lastSeen[last]=lastSeen[last]||[]).push(m.id)}});
    Object.entries(lastSeen).forEach(([l,ids])=>{if(ids.length===1)add(l,"npc",ids[0])});
    (C.worlds||[]).forEach(w=>add(w.name,"world",w.id));
    (C.maps||[]).forEach(m=>{if(dm||!m.hidden)add(m.name,"map",m.id)});
    try{Places.areas().forEach(a=>{add(a.name,"area",a.id);(a.places||[]).forEach((p,i)=>add(p.n.replace(/^the\s+/i,""),"place",a.id+"|"+i))})}catch(e){}
    if(dm){(C.monsters||[]).forEach(m=>add(m.name,"mon",m.id,true));
      if(Bestiary.loaded())Bestiary.all().forEach(m=>{if(/^s(24|14):/.test(m.id)&&!/humanoid/i.test(m.type||"")||/\s/.test(m.name))add(m.name,"mon",m.id,true)});else wantSRD=true}
    const by={};E.forEach(e=>{const k=(e.ci?e.n.toLowerCase():e.n);if(!by[k])by[k]=e});const L=Object.values(by).sort((a,b)=>b.n.length-a.n.length);
    const mk=(arr,fl,pl)=>arr.length?new RegExp(`(?<![\\p{L}\\d])(?:${arr.map(e=>reEsc(e.n)+(pl?"(?:e?s)?":"")).join("|")})(?![\\p{L}\\d])`,fl):null;
    const cs=L.filter(e=>!e.ci),ci=L.filter(e=>e.ci);
    return {cs:mk(cs,"gu"),ci:mk(ci,"giu",true),by,ciBy:Object.fromEntries(ci.map(e=>[e.n.toLowerCase(),e]))}}
  function index(){const s=[isDM(),C.roster.map(m=>m.name+(m.shown?1:0)).join("|"),(C.worlds||[]).map(w=>w.name).join("|"),(C.maps||[]).map(m=>m.name+(m.hidden?1:0)).join("|"),(C.monsters||[]).length,Bestiary.loaded()].join("§");
    if(s!==sig||!idx){sig=s;idx=build();if(wantSRD&&isDM()){wantSRD=false;Bestiary.load().then(()=>{sig="";all()}).catch(()=>{})}}return idx}
  function matches(txt){const I=index(),out=[];
    if(I.cs)for(const m of txt.matchAll(I.cs))out.push({i:m.index,n:m[0],e:I.by[m[0]]});
    if(I.ci)for(const m of txt.matchAll(I.ci)){const k=m[0].toLowerCase(),e=I.ciBy[k]||I.ciBy[k.replace(/e?s$/,"")]||I.ciBy[k.replace(/s$/,"")];if(e)out.push({i:m.index,n:m[0],e})}
    out.sort((a,b)=>a.i-b.i||b.n.length-a.n.length);const R=[];let end=0;out.forEach(o=>{if(o.e&&o.i>=end){R.push(o);end=o.i+o.n.length}});return R}
  function self(node,e){const own=node.parentElement?.closest("[data-npc],[data-member],[data-world],[data-pc],[data-cb]");if(!own)return false;
    return [own.dataset.npc,own.dataset.member,own.dataset.world,own.dataset.pc,own.dataset.cb].includes(e.id)}
  function walk(root){if(!root||!root.isConnected||!C)return;const el=root.nodeType===1?root:root.parentElement;if(!el||!el.closest(SCOPE)||el.closest(SKIP))return;
    const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.nodeValue.trim().length>2&&!n.parentElement.closest(SKIP)?1:2}),nodes=[];
    while(tw.nextNode())nodes.push(tw.currentNode);
    nodes.forEach(n=>{const M=matches(n.nodeValue).filter(o=>!self(n,o.e));if(!M.length)return;const f=document.createDocumentFragment(),v=n.nodeValue;let p=0;
      M.forEach(o=>{f.append(v.slice(p,o.i));const a=document.createElement("a");a.href="#";a.className="elink";a.dataset.l=o.e.t+":"+o.e.id;a.textContent=o.n;f.append(a);p=o.i+o.n.length});
      f.append(v.slice(p));n.replaceWith(f)})}
  function all(){$$(SCOPE).forEach(walk)}
  function flush(){t=null;const R=[...pend];pend.clear();R.filter(r=>!R.some(o=>o!==r&&o.contains(r))).forEach(walk)}
  function open(t,id){const dm=isDM();
    if(t==="npc"){const m=C.roster.find(x=>x.id===id);if(!m)return;return /^(Active|Inactive|Retired) PC$/.test(m.kind||"")?PCs.openBig(m):NPCs.openBig(m)}
    if(t==="map"){const m=C.maps.find(x=>x.id===id);if(m)App.openMap(m.img,m.name||"Map",m.id);return}
    if(t==="mon"){if(dm)Bestiary.open(id);return}
    if(t==="world"){const w=(C.worlds||[]).find(x=>x.id===id);if(!w)return;const maps=(C.maps||[]).filter(m=>m.worldId===w.id&&(dm||!m.hidden));
      const people=C.roster.filter(m=>(m.worldId===w.id||(w.npcs||[]).includes(m.id))&&(dm||m.shown));
      const x=modal(`<h2>${esc(w.name)}</h2><div class="badges"><span class="badge gold">${esc(w.gate||"")}</span>${w.genre?`<span class="badge">${esc(w.genre)}</span>`:""}${dm&&w.status?`<span class="badge">${esc(w.status)}</span>`:""}</div>
        ${w.line?`<p>${esc(cap(w.line))}</p>`:""}${dm&&w.block?`<p class="muted">${esc(w.block.magic)}. Local power: ${esc(w.block.faction)}. Threat: ${esc(w.block.threat)}.</p>`:""}${dm&&w.notes?`<p><b>Notes:</b> ${esc(w.notes)}</p>`:""}
        ${people.length?`<p><b>People:</b> ${people.map(m=>`<a href="#" class="elink" data-l="npc:${m.id}">${esc(m.name)}</a>`).join(" · ")}</p>`:""}
        ${maps.length?`<div class="el-maps">${maps.map(m=>`<a href="#" class="elink" data-l="map:${m.id}"><img src="${m.img}" alt="${esc(m.name||"Map")}"></a>`).join("")}</div>`:""}
        <div class="actions">${dm?'<button class="btn small" data-ra>📜 Describe</button><button class="btn small" data-go>Open in Worlds</button>':""}<button class="btn" data-close>Close</button></div>`,"el-modal");
      x.el.addEventListener("click",e=>{if(e.target.closest("[data-ra]"))return ReadAloud.open(ReadAloud.world(w));if(e.target.closest("[data-close]"))x.close();else if(e.target.closest("[data-go]")){x.close();UI.tab="worlds";saveUI();App.render();App.flash(`[data-world="${w.id}"]`)}});return}
    if(t==="area"||t==="place"){const [aid,pi]=id.split("|"),a=Places.areas().find(x=>x.id===aid);if(!a)return;const p=pi!=null?a.places[+pi]:null;
      const map=(C.maps||[]).find(m=>(dm||!m.hidden)&&m.name&&a.name&&m.name.toLowerCase().includes(a.name.toLowerCase()));
      const x=modal(`<h2>${esc(cap(p?p.n:a.name))}</h2><div class="muted">${p?`${esc(a.name)} · `:""}${esc(a.group||"")}</div>${p?`<p>${esc(cap(p.b||""))}.</p>`:""}<p class="${p?"muted":""}">${esc(a.blurb||"")}</p>
        <div class="actions">${dm?'<button class="btn small" data-ra>📜 Describe</button>':""}${map?`<button class="btn small" data-map>View ${/^the /i.test(a.name)?"":"the "}${esc(a.name)} map</button>`:""}<button class="btn" data-close>Close</button></div>`,"el-modal");
      x.el.addEventListener("click",e=>{if(e.target.closest("[data-ra]"))return ReadAloud.open(ReadAloud.place(id));if(e.target.closest("[data-close]"))x.close();else if(e.target.closest("[data-map]")){x.close();App.openMap(map.img,map.name)}})}}
  function start(){new MutationObserver(R=>{R.forEach(r=>{const el=r.target.nodeType===1?r.target:r.target.parentElement;if(!el||el.closest(".elink,[data-timer]"))return;pend.add(el)});if(pend.size&&!t)t=setTimeout(flush,60)})
      .observe(document.body,{childList:true,subtree:true,characterData:true});
    document.addEventListener("click",e=>{const a=e.target.closest("a.elink");if(!a)return;e.preventDefault();e.stopPropagation();const i=a.dataset.l.indexOf(":");open(a.dataset.l.slice(0,i),a.dataset.l.slice(i+1))},true);
    all()}
  return {start,all,open,_matches:t=>matches(t).map(o=>o.e.t+":"+o.n)}})();
