/* Book text (Dec 2026): rules the DM loads from their own books (PDF upload read in the browser, or a pasted section).
   Stored only in the private part of the live database under a path derived from the table password:
   private/<KEY>/book_<sha>/rules/<id> = {n,t,kind,cls?,sub?,sp?,lvl?,p?,book,ed, spell fields…} and …/meta = {at,books}.
   The DM's copy of the password lives in private/<KEY>/bookPath (DM-only). Players type the password once (⚙ on the
   Character tab); its hash is the path, so nothing in the public repo or the public site points at the text.
   Never in C / GitHub. Cached per device in IDB kv book:2. */
const Book=(()=>{let DATA={},BY=new Map(),META=null,PATH=lsGet("ygh.bookKey","")||"",dmPw="",state="",un=[],bkUn=null;
  const key=n=>String(n||"").toLowerCase().replace(/^metamagic:\s*/,"").replace(/^level \d+:\s*/,"").replace(/\s*\[[^\]]*\]\s*$/,"").replace(/[’']/g,"'").replace(/\s+/g," ").trim();
  const fbKey=s=>String(s).replace(/[.#$\[\]\/]/g,"_").slice(0,240);
  const CLASSES=["Artificer","Barbarian","Bard","Cleric","Druid","Fighter","Monk","Paladin","Ranger","Rogue","Sorcerer","Warlock","Wizard"];
  const sha=async s=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("ygh-book:"+s)))].map(b=>b.toString(16).padStart(2,"0")).join("").slice(0,40);
  function setData(v,save){DATA=v||{};BY=new Map();INS=new Map();
    for(const id in DATA){const e=DATA[id];if(!e||!e.n||!e.t)continue;e.id=id;const k=key(e.n);if(!BY.has(k))BY.set(k,[]);BY.get(k).push(e);
      /* "Channel Divinity: Turn Undead" / "Metamagic: Careful Spell" are also found by the part after the colon */
      const k2=/: /.test(e.n)?key(e.n.replace(/^[^:]+:\s*/,"")):"";if(k2&&k2!==k){if(!BY.has(k2))BY.set(k2,[]);BY.get(k2).push(e)}}
    if(save)IDB.set("book:2",JSON.stringify({meta:META,data:DATA})).catch(()=>{});
    try{Combat.bookSpells(spellList())}catch(e){}try{Combat.refresh()}catch(e){}refreshUI()}
  IDB.get("book:2").then(t=>{if(t&&!BY.size){const o=JSON.parse(t);META=o.meta||null;setData(o.data)}}).catch(()=>{});
  const count=()=>Object.keys(DATA).length;
  /* best entry for a name: kind asked for, the character's class / subclass / species, then their rules edition */
  /* a trait/feature that only appears inside a bigger entry (e.g. "***Mingle with the Wind.***" in Air Genasi): pull out its paragraph */
  const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  let INS=new Map();
  function inside(name){const k=key(name);if(INS.has(k))return INS.get(k);const r=inside0(name);INS.set(k,r);return r}
  function inside0(name){const k=key(name);if(!k||k.length<4)return null;const re=new RegExp("\\*\\*\\*?(?:(?:variant )?feature:\\s*)?"+rx(k).replace(/'/g,"['’]")+"\\.?\\*\\*\\*?","i"),out=[];
    for(const id in DATA){const e=DATA[id];if(!e||!e.t||!/^(species|feature|feat|rule|background)$/.test(e.kind))continue;const mm=e.t.match(re);if(!mm)continue;
      const rest=e.t.slice(mm.index+mm[0].length),end=rest.search(/\n\s*\*\*\*?[A-Z][^*\n]{1,60}\.?\*\*\*?|\n#/);const t=(end<0?rest:rest.slice(0,end)).trim();
      if(t)out.push(Object.assign({},e,{n:name,t,kind:e.kind==="species"?"trait":e.kind,sp:e.kind==="species"?e.n:e.sp,id:e.id+"#"+k}))}
    return out.length?out:null}
  function get(name,m,kind){const lv=m&&+m.level||0;let L=[...(BY.get(key(name))||[]),...((inside(name)||[]).filter(e=>!(lv&&e.lvl&&+e.lvl>lv)))]; /* a paragraph inside a higher-level feature (Heightened Focus → Flurry of Blows) isn't this character's version */
    if(!L.length)return null;let who="",ed="2024";try{who=String(m&&m.ancestry||"").toLowerCase();if(m)ed=(m.build&&m.build.ed)||Combat.K.edOf(m)}catch(e){}
    const has=s=>!!s&&who.includes(String(s).toLowerCase()),subHas=s=>has(s)||has(String(s||"").replace(/^(path|college|oath|circle|way|school|domain|order) of (the )?/i,"").replace(/ (domain|sorcery|patron|college|tradition)$/i,""));
    return L.map(e=>({e,sc:(kind&&e.kind===kind?8:0)+(e.cls?(has(e.cls)?6:m?-6:0):0)+(e.sub?(subHas(e.sub)?5:0):0)+(e.sp?(has(e.sp)?5:m?-3:0):0)+(e.ed===ed?3:0)+(e.kind==="item"&&kind!=="item"?-7:0)+(String(e.id||"").includes("#")?-1:0)})).sort((a,b)=>b.sc-a.sc)[0].e}
  const label=e=>`From ${e.book||"your book"}${e.p?`, PDF page ${e.p}`:""}`;
  function spellList(){return Object.values(DATA).filter(e=>e&&e.kind==="spell").map(e=>({id:"b:"+e.id,name:e.n,lvl:e.lvl||0,school:e.school||"",time:e.time||"",range:e.range||"",comp:e.comp||"",mat:"",dur:e.dur||"",conc:/concentration/i.test(e.dur||""),rit:!!e.rit,cls:e.cl||[],desc:e.t,src:e.ed||"2024",book:e.book}))}
  /* ---------- connection: DM learns the path from bookPath; players from their typed password ---------- */
  function connect(){un.forEach(f=>{try{f()}catch(e){}});un=[];const me=Live.me();
    if(me&&me.dm)un.push(Live.privWatch("bookPath",v=>{dmPw=v&&v.pw||"";if(v&&v.h&&v.h!==PATH){PATH=v.h;lsSet("ygh.bookKey",PATH);watch()}refreshUI()}));
    watch()}
  function watch(){if(bkUn){try{bkUn()}catch(e){}bkUn=null}if(!PATH){state="";refreshUI();return}state="checking";refreshUI();
    bkUn=Live.pubWatch(`book_${PATH}/meta`,v=>{if(!v){state="empty";refreshUI();return}state="ok";
      if(!META||v.at!==META.at)Live.pubGet(`book_${PATH}/rules`).then(d=>{META=v;setData(d||{},true)}).catch(()=>{});else refreshUI()},()=>{state="error";refreshUI()})}
  function refreshUI(){try{Live.refresh()}catch(e){}document.querySelectorAll("[data-bookp]").forEach(el=>el.innerHTML=playerHTML())}
  /* ---------- players: ⚙ on the Character tab ---------- */
  function playerHTML(){if(PATH&&state==="ok")return `<p>Book text is on (${count()} entries). <button class="btn small" data-book="forget">Forget</button></p>`;
    return `${PATH&&state==="empty"?'<p class="muted">Nothing found for that password. Check it with your DM.</p>':'<p class="muted">Your DM can load rules from their own books. Enter the table password once to see them in your pop-ups.</p>'}
      <div class="bk-pw"><input type="password" data-bookpw placeholder="Table password" autocomplete="off"><button class="btn small primary" data-book="unlock">Unlock</button>${PATH?'<button class="btn small" data-book="forget">Forget</button>':""}</div>`}
  async function playerClick(e){const a=e.target.closest("[data-book]")?.dataset.book;if(!a)return;
    if(a==="forget"){PATH="";lsSet("ygh.bookKey","");META=null;setData({},true);watch();return}
    if(a==="unlock"){const pw=(e.target.closest("[data-bookp]")?.querySelector("[data-bookpw]")?.value||"").trim();if(!pw)return toast("Type the table password");PATH=await sha(pw);lsSet("ygh.bookKey",PATH);watch()}}
  /* ---------- DM: Settings → Live table ---------- */
  function dmHTML(){if(!Live.me()?.dm)return "";const books=Object.values(META&&META.books||{});
    return `<h3>Book text</h3><p class="hint">Rules from your own books, read from the PDF in this browser and kept only in the private part of the live table (never in the GitHub save). Players see them after typing the table password once.</p>
      <div class="bk-pw"><label>Table password <input data-bkpw value="${esc(dmPw)}" placeholder="At least 8 characters"></label><button class="btn small" data-bk="setpw">${dmPw?"Change":"Set"} password</button></div>
      ${PATH?`<p><b>${count()}</b> entries${books.length?` from ${books.map(b=>esc(b.n)).join(", ")}`:""}.</p>
      <div class="actions"><button class="btn small primary" data-bk="files">Import prepared files</button><button class="btn small" data-bk="pdf">Load a book (PDF)</button><button class="btn small" data-bk="import">Paste a section</button><button class="btn small" data-bk="manage">Browse and fix</button></div>`:'<p class="muted">Set a table password to start.</p>'}
      <details><summary>Database rules (paste into Firebase once)</summary><p class="hint">Firebase console → Realtime Database → Rules: replace everything with this and Publish.</p><textarea rows="12" readonly class="bk-rules">${esc(Live.dbRules())}</textarea><button class="btn small" data-bk="copyrules">Copy</button></details>`}
  async function setPassword(pw){pw=String(pw||"").trim();if(pw.length<8)return toast("Use at least 8 characters (a short phrase works well)");
    const h=await sha(pw),old=PATH;try{
      if(old&&old!==h){const [rules,meta]=await Promise.all([Live.pubGet(`book_${old}/rules`),Live.pubGet(`book_${old}/meta`)]);
        if(rules||meta)await Live.privSet(`book_${h}`,{rules:rules||null,meta:meta||null});await Live.privSet(`book_${old}`,null)}
      await Live.privSet("bookPath",{h,pw,at:Date.now()});dmPw=pw;PATH=h;lsSet("ygh.bookKey",h);watch();toast("Table password saved. Tell your players.")}catch(e){toast("Couldn't save: "+e.message)}}
  function dmClick(e){const b=e.target.closest("[data-bk]");if(!b)return;const a=b.dataset.bk;
    if(a==="setpw")setPassword(e.target.closest("#liveSettings,.qs-box,body").querySelector("[data-bkpw]")?.value);
    else if(a==="files")BookFiles.open();else if(a==="pdf")pdfImport();else if(a==="import")importer();else if(a==="manage")manage();
    else if(a==="copyrules")navigator.clipboard?.writeText(Live.dbRules()).then(()=>toast("Copied"),()=>toast("Select the text and copy it"))}
  /* ---------- saving ---------- */
  const clean=e=>{const o={};["n","t","kind","cls","sub","sp","opt","edited","pre","cat","lvl","p","book","ed","school","time","range","comp","dur","rit","cl","type","cost","weight","rarity","attune"].forEach(k=>{if(e[k]!=null&&e[k]!==""&&!(Array.isArray(e[k])&&!e[k].length))o[k]=e[k]});return o};
  async function saveEntries(list,book,ed,replace,prog){if(!PATH)throw new Error("Set a table password first (Settings → Live table)");
    const upd={};if(replace)for(const id in DATA)if(DATA[id].book===book)upd[id]=null;
    list.forEach(e=>{const id=fbKey(`${e.kind}|${e.cls||e.sp||""}|${e.sub||""}|${key(e.n)}|${book}`);upd[id]=clean(Object.assign({},e,{book,ed:e.ed||ed}))});
    const ks=Object.keys(upd);for(let i=0;i<ks.length;i+=250){const part={};ks.slice(i,i+250).forEach(k=>part[k]=upd[k]);await Live.privUpdate(`book_${PATH}/rules`,part);prog&&prog(Math.min(ks.length,i+250),ks.length)}
    const books=Object.assign({},META&&META.books||{});const n=Object.values(DATA).filter(x=>x.book===book).length*(replace?0:1)+list.length;
    books[fbKey(book)]={n:book,count:n,ed,at:Date.now()};await Live.privSet(`book_${PATH}/meta`,{at:Date.now(),books})}
  /* several books at once (prepared .import.md files): each book's old entries are replaced; one meta write at the end */
  const idOf=(e,book)=>fbKey(`${e.kind}|${e.cls||e.sp||""}|${e.sub||""}|${e.opt||""}|${key(e.n)}|${book}`),same=(a,b)=>String(a||"").replace(/\s+/g," ").trim()===String(b||"").replace(/\s+/g," ").trim();
  /* re-loading a book: entries whose loaded text differs from the file (your in-app edits, or the file was corrected) are listed;
     ticked ones keep the current version. Edits made with "Edit book text" are ticked by default. Resolves to the ids to keep. */
  function reviewChanges(groups){const ch=[];groups.forEach(g=>{const cnt={};g.list.forEach(e=>{const id=idOf(e,g.book);cnt[id]=(cnt[id]||0)+1});
      g.list.forEach(e=>{const id=idOf(e,g.book),old=DATA[id];if(cnt[id]===1&&old&&!same(old.t,e.t))ch.push({id,n:e.n,book:g.book,edited:old.edited})})}); /* same-name entries (e.g. two "Improved Brutal Strike") can't be told apart, so they're skipped */
    if(!ch.length)return Promise.resolve(new Set());ch.sort((a,b)=>(b.edited?1:0)-(a.edited?1:0)||a.n.localeCompare(b.n));
    return new Promise(res=>{const w=modal(`<h2>Changed entries</h2><p>${ch.length} entr${ch.length>1?"ies":"y"} in this file ${ch.length>1?"differ":"differs"} from what's loaded now. <b>Ticked</b> ones keep the current version; unticked ones take the file's text. Your edits from "Edit book text" are ticked.</p>
      <div class="bk-chg">${ch.map((c,i)=>`<label class="bk-chrow"><input type="checkbox" data-i="${i}"${c.edited?" checked":""}> <span>${esc(c.n)}</span> <span class="muted">${esc(c.book)}${c.edited?` · edited in the app ${new Date(c.edited).toLocaleDateString()}`:""}</span></label>`).join("")}</div>
      <div class="actions"><button class="btn primary" data-bkgo>Continue loading</button></div>`,"cb-modal");let done=false;
      w.el.querySelector("[data-bkgo]").onclick=()=>{done=true;const keep=new Set([...w.el.querySelectorAll("[data-i]:checked")].map(x=>ch[+x.dataset.i].id));w.close();res(keep)};
      const t=setInterval(()=>{if(!document.body.contains(w.el)){clearInterval(t);if(!done)res(null)}},400)})}
  async function saveBooks(groups,prog){if(!PATH)throw new Error("Set a table password first (Settings → Live table)");
    const keep=await reviewChanges(groups);if(!keep)throw new Error("Loading cancelled: nothing was changed");
    const upd={},books=Object.assign({},META&&META.books||{});
    groups.forEach(g=>{for(const id in DATA)if(DATA[id].book===g.book)upd[id]=null;const ids=new Set();
      g.list.forEach(e=>{const id=idOf(e,g.book);ids.add(id);upd[id]=keep.has(id)?clean(Object.assign({},DATA[id])):clean(Object.assign({},e,{book:g.book,ed:e.ed||g.ed}))});
      books[fbKey(g.book)]={n:g.book,count:ids.size,ed:g.ed,at:Date.now()}});
    const ks=Object.keys(upd);for(let i=0;i<ks.length;i+=250){const part={};ks.slice(i,i+250).forEach(k=>part[k]=upd[k]);await Live.privUpdate(`book_${PATH}/rules`,part);prog&&prog(Math.min(ks.length,i+250),ks.length)}
    await Live.privSet(`book_${PATH}/meta`,{at:Date.now(),books})}
  async function removeBook(book){const upd={};for(const id in DATA)if(DATA[id].book===book)upd[id]=null;
    const ks=Object.keys(upd);for(let i=0;i<ks.length;i+=250){const part={};ks.slice(i,i+250).forEach(k=>part[k]=upd[k]);await Live.privUpdate(`book_${PATH}/rules`,part)}
    const books=Object.assign({},META&&META.books||{});delete books[fbKey(book)];await Live.privSet(`book_${PATH}/meta`,{at:Date.now(),books})}
  /* ---------- PDF reading (pdf.js, in this browser) ---------- */
  let pdfP=null;const PDFV="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  function loadPdf(){return pdfP||(pdfP=new Promise((res,rej)=>{if(window.pdfjsLib)return res(window.pdfjsLib);const s=document.createElement("script");s.src=PDFV+"pdf.min.js";
    s.onload=()=>{window.pdfjsLib.GlobalWorkerOptions.workerSrc=PDFV+"pdf.worker.min.js";res(window.pdfjsLib)};s.onerror=()=>{pdfP=null;rej(new Error("Couldn't load the PDF reader (offline?)"))};document.head.appendChild(s)}))}
  async function readPdf(file,prog){const lib=await loadPdf();const doc=await lib.getDocument({data:await file.arrayBuffer()}).promise;const out=[];
    for(let p=1;p<=doc.numPages;p++){prog(p,doc.numPages);const pg=await doc.getPage(p),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent();
      try{await pg.getOperatorList()}catch(e){}
      const FN={},fname=f=>{if(f in FN)return FN[f];let n="";try{if(pg.commonObjs.has(f))n=pg.commonObjs.get(f).name||""}catch(e){}return FN[f]=n};
      const W=vp.width,H=vp.height;
      const its=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>{const t=i.transform,fn=fname(i.fontName);return {s:i.str,x:t[4],y:t[5],w:i.width||0,sz:Math.round(Math.hypot(t[2],t[3])*2)/2,b:/bold|black|heavy|semibold|demi/i.test(fn)}})
        .filter(i=>i.y>H*.035&&i.y<H*.96&&i.sz>0);
      const mid=W/2,cross=its.filter(i=>i.x<mid-6&&i.x+i.w>mid+6).reduce((a,i)=>a+i.s.length,0),all=its.reduce((a,i)=>a+i.s.length,0)||1;
      const cols=cross/all>.15?[its]:[its.filter(i=>i.x<mid-4),its.filter(i=>i.x>=mid-4)];
      cols.forEach(C0=>{C0.sort((a,b)=>b.y-a.y||a.x-b.x);let prevY=null,prevSz=0;const lines=[];
        C0.forEach(i=>{const L=lines[lines.length-1];if(L&&Math.abs(L.y-i.y)<=Math.max(2,i.sz*.45))L.it.push(i);else lines.push({y:i.y,it:[i]})});
        lines.forEach(L=>{L.it.sort((a,b)=>a.x-b.x);let txt="",gaps=0,lead="",leadDone=false,boldChars=0,chars=0,szs={};
          L.it.forEach((i,k)=>{const prev=L.it[k-1];if(prev){const gap=i.x-(prev.x+prev.w);if(gap>i.sz*1.5){gaps++;txt+=" | "}else if(gap>i.sz*.12&&!/[\s-]$/.test(txt)&&!/^\s/.test(i.s))txt+=" "}
            txt+=i.s;const c=i.s.replace(/\s/g,"").length;chars+=c;if(i.b)boldChars+=c;szs[i.sz]=(szs[i.sz]||0)+c;
            if(!leadDone){if(i.b)lead+=(lead&&!/\s$/.test(lead)&&!/^\s/.test(i.s)?" ":"")+i.s;else leadDone=true}});
          const sz=+Object.entries(szs).sort((a,b)=>b[1]-a[1])[0][0];const br=prevY!=null&&(prevY-L.y)>Math.max(prevSz,sz)*1.55;
          out.push({p,text:txt.replace(/\s+/g," ").trim(),sz,b:chars>0&&boldChars/chars>.9,lead:leadDone&&/[.:]\s*$/.test(lead.trim())&&lead.trim().length<60?lead.trim():"",br,table:gaps>=2});prevY=L.y;prevSz=sz})})}
    return out}
  /* ---------- structure: headings by font size / boldness → entries ---------- */
  const GENERIC=/(class features|subclasses?|becoming an? |multiclass|spell list|options$|table|archetypes?$|traditions?$|origins?$|colleges?$|domains?$|circles?$|oaths?$|patrons?$|conclaves?$|disciplines?$|fighting styles?$|^chapter|^level \d+$|features$|^spells?$|^spell descriptions$)/i;
  const SPELLHEAD=/^(level \d+ \w+|\w+ cantrip|\d(st|nd|rd|th)-level \w+)\b/i;
  function headings(lines){const w={};lines.forEach(l=>{if(!l.b)w[l.sz]=(w[l.sz]||0)+l.text.length});const body=+Object.entries(w).sort((a,b)=>b[1]-a[1])[0]?.[0]||10;
    const isH=l=>l.text.length<=80&&!/^[\d\W]+$/.test(l.text)&&!l.table&&(l.sz>=body*1.12||l.b&&l.sz>=body-.5&&!/[,;]$/.test(l.text)&&!/\.$/.test(l.text)&&l.text.split(" ").length<=8&&!/^[a-z]/.test(l.text));
    const T=[];lines.forEach(l=>{if(isH(l)){const P=T[T.length-1];if(P&&P.h&&P.sz===l.sz&&P.b===l.b&&!l.br&&P.p===l.p&&l.sz>=body*1.12)P.text+=" "+l.text;else T.push({h:true,sz:l.sz,b:l.b,text:l.text,p:l.p})}else T.push(l)});
    const sizes=[...new Set(T.filter(t=>t.h&&t.sz>=body*1.12).map(t=>t.sz))].sort((a,b)=>b-a);
    T.forEach(t=>{if(t.h)t.lvl=t.sz>=body*1.12?sizes.indexOf(t.sz):sizes.length});return {T,body}}
  function joinLines(L){const out=[];L.forEach((l,i)=>{let t=l.text;if(l.lead&&t.startsWith(l.lead))t=`**${l.lead}** `+t.slice(l.lead.length).trim();if(/^[•●▪]/.test(t))t="- "+t.replace(/^[•●▪]\s*/,"");
      const prev=L[i-1],p=out[out.length-1];
      const brk=!p||l.br||l.table||prev.table||/^- /.test(t)||!!l.lead||prev.text.length<50&&/^[A-Z"“(*]/.test(t)||/^[A-Z][\w ’']{1,25}: /.test(prev.text)&&prev.text.length<70;
      if(brk)out.push(t);else out[out.length-1]=/[a-z]-$/.test(p)&&/^[a-z]/.test(t)?p.slice(0,-1)+t:/-$/.test(p)?p+t:p+" "+t});return out.join("\n").trim()}
  function structure(lines){const {T}=headings(lines),E=[],stack=[];let cur=null;
    T.forEach(t=>{if(t.h){while(stack.length&&stack[stack.length-1].lvl>=t.lvl)stack.pop();cur={n:t.text,p:t.p,ctx:stack.map(s=>s.text),L:[]};stack.push(t);E.push(cur)}else if(cur)cur.L.push(t)});
    const out=[];
    E.forEach(e=>{if(!e.L.length)return;let n=e.n.replace(/\s+/g," ").trim(),tag=(n.match(/\[([^\]]+)\]\s*$/)||[])[1];n=n.replace(/\s*\[[^\]]*\]\s*$/,"");
      const lv=n.match(/^level (\d+):\s*(.+)$/i);let lvl=null;if(lv){lvl=+lv[1];n=lv[2]}
      const first=e.L[0].text;
      let ci=-1,cls="";e.ctx.forEach((c,i)=>{const k=CLASSES.find(C=>new RegExp(`^(the )?${C}\\b`,"i").test(c)||new RegExp(`\\b${C}( class)?( features| subclasses)?$`,"i").test(c));if(k){ci=i;cls=k}});
      let sub="";if(ci>=0)for(let i=ci+1;i<e.ctx.length;i++){if(!GENERIC.test(e.ctx[i])&&!CLASSES.some(C=>C.toLowerCase()===e.ctx[i].toLowerCase())){sub=e.ctx[i];break}}
      if(SPELLHEAD.test(first)){const R=e.L.map(l=>l.text);let i=1;const F={};let lastK=null;
        for(;i<R.length;i++){const m=R[i].match(/^(Casting Time|Range|Components?|Duration):\s*(.*)$/i);if(m){lastK=m[1].toLowerCase().startsWith("comp")?"comp":m[1].toLowerCase().startsWith("cast")?"time":m[1].toLowerCase().startsWith("range")?"range":"dur";F[lastK]=m[2];if(lastK==="dur"){i++;break}}else if(lastK&&lastK!=="dur")F[lastK]+=" "+R[i];else break}
        const sl=first,lvm=sl.match(/level (\d)/i)||sl.match(/(\d)(st|nd|rd|th)-level/i),cl=((sl.match(/\(([^)]+)\)/)||[])[1]||"").split(/,\s*/).filter(Boolean);
        out.push({n,kind:"spell",lvl:/cantrip/i.test(sl)?0:lvm?+lvm[1]:1,school:(sl.match(/(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)/i)||[])[1]||"",rit:/ritual/i.test(sl),cl,
          time:F.time||"",range:F.range||"",comp:F.comp||"",dur:F.dur||"",t:joinLines(e.L.slice(i)),p:e.p});return}
      const t=joinLines(e.L);if(t.length<25)return;
      const isFeat=/^(origin|general|fighting style|epic boon) feat\b/i.test(first)||/^prerequisite/i.test(first)&&ci<0;
      const isSpecies=ci<0&&(/creature type:|ability score increase/i.test(t.slice(0,400))||/special traits/i.test(t)||e.ctx.some(c=>/^(species|races?|character origins|fantastical races)\b/i.test(c))&&/\*\*/.test(t));
      if(isSpecies){out.push({n,kind:"species",t,p:e.p});t.split("\n").forEach(par=>{const h=par.match(/^\*\*([^*]{2,50}?)\.\*\*\s*(.+)$/);if(h&&!/^(creature type|size|speed)$/i.test(h[1]))out.push({n:h[1],kind:"trait",sp:n,t:h[2],p:e.p})});return}
      if(/^becoming an? /i.test(n)){out.push({n,kind:"rule",cls,t,p:e.p});return}
      if(ci>=0){const lm=lvl||+(t.match(/(?:at|starting at|when you reach|beginning at) (\d+)(?:st|nd|rd|th) level/i)||[])[1]||null;out.push({n,kind:"feature",cls,sub,lvl:lm||undefined,t,p:e.p});return}
      out.push({n,kind:isFeat?"feat":tag&&/action|condition|hazard|area/i.test(tag)?"rule":"rule",t,p:e.p})});
    return out}
  function outline(lines){return headings(lines).T.filter(t=>t.h).map(t=>`${"  ".repeat(t.lvl)}${t.text}  [p${t.p} · ${t.sz}${t.b?" bold":""}]`).join("\n")}
  function partyNames(){const s=new Set();try{PCs.list().forEach(m=>{const K=Combat.K,p=K.P(m);
      String(p.features||"").split(/\n|;\s+/).forEach(l=>{const n=l.split(/[:(]/)[0].trim();if(n)s.add(key(n));(l.match(/[A-Z][a-z]+ Spell\b/g)||[]).forEach(x=>s.add(key(x)))});
      String(m.ancestry||"").split(/[\s(),]+/).forEach(w=>w&&s.add(key(w)));
      K.spells(m).forEach(e=>s.add(key(K.spellOf(e)?.name||e.name)));K.resList(m).forEach(r=>s.add(key(r.name)))})}catch(e){}return s}
  /* ---------- review screen (shared by PDF and paste) ---------- */
  function review(w,E,book,ed,onBack){const box=w.el.querySelector(".qs-box"),used=partyNames();let q="",kf="",onlyParty=false,sel=E.map(()=>true),shown=150;
    const KINDS=[["species","Species"],["trait","Species trait"],["feature","Class feature"],["spell","Spell"],["feat","Feat"],["rule","Other rule"]];
    const scope=e=>[e.cls,e.sub,e.sp,e.lvl?`level ${e.lvl}`:e.kind==="spell"?(e.lvl?`level ${e.lvl}`:"cantrip"):""].filter(Boolean).join(" · ");
    const draw=()=>{const cnt={};E.forEach((e,i)=>{if(sel[i])cnt[e.kind]=(cnt[e.kind]||0)+1});
      const L=E.map((e,i)=>({e,i})).filter(({e})=>(!kf||e.kind===kf)&&(!q||key(e.n).includes(key(q)))&&(!onlyParty||used.has(key(e.n))||e.sp&&used.has(key(e.sp))));
      box.innerHTML=`<h2>${esc(book)}: ${E.length} entries</h2><p class="muted">${KINDS.filter(k=>cnt[k[0]]).map(k=>`${cnt[k[0]]} ${k[1].toLowerCase()}${cnt[k[0]]>1&&!/species$/i.test(k[1])?"s":""}`).join(" · ")||"Nothing ticked"}</p>
        <div class="bk-filt"><input class="bk-q" placeholder="Search" value="${esc(q)}"><select data-kf><option value="">All kinds</option>${KINDS.map(([v,l])=>`<option value="${v}"${kf===v?" selected":""}>${l}</option>`).join("")}</select><label class="bk-chk"><input type="checkbox" data-op${onlyParty?" checked":""}> Party uses</label></div>
        <p class="muted">Everything is ticked. Spot-check a few, untick anything that isn't a rule, fix a name or kind if needed, then save.</p>
        <div class="bk-list">${L.slice(0,shown).map(({e,i})=>`<div class="bk-it${sel[i]?"":" off"}"><div class="bk-top"><input type="checkbox" data-sel="${i}"${sel[i]?" checked":""}><input class="bk-n" data-n="${i}" value="${esc(e.n)}"><select data-k="${i}">${KINDS.map(([v,l])=>`<option value="${v}"${e.kind===v?" selected":""}>${l}</option>`).join("")}</select>${used.has(key(e.n))?'<span class="bk-use">party</span>':""}</div><div class="muted bk-sc">${esc(scope(e))}${e.p?` · p. ${e.p}`:""}</div><details><summary class="muted">${esc(e.t.slice(0,120))}…</summary><div class="cb-rules">${rulesHTML(e.t)}</div></details></div>`).join("")}${L.length>shown?`<button class="btn" data-more>Show more (${L.length-shown} left)</button>`:""}</div>
        <div class="actions"><button class="btn primary" data-save>Save ${sel.filter(Boolean).length} entries</button>${onBack?'<button class="btn" data-back>← Back</button>':""}<button class="btn" data-close>Cancel</button></div><p class="muted bk-prog"></p>`;
      const qi=box.querySelector(".bk-q");qi.oninput=()=>{q=qi.value;const p=qi.selectionStart;draw();const n=box.querySelector(".bk-q");n.focus();n.setSelectionRange(p,p)}};
    draw();
    box.onchange=e=>{const t=e.target;if(t.dataset.kf!=null){kf=t.value;draw()}if(t.dataset.op!=null){onlyParty=t.checked;draw()}
      if(t.dataset.sel!=null){sel[+t.dataset.sel]=t.checked;t.closest(".bk-it").classList.toggle("off",!t.checked);box.querySelector("[data-save]").textContent=`Save ${sel.filter(Boolean).length} entries`}
      if(t.dataset.k!=null)E[+t.dataset.k].kind=t.value;if(t.dataset.n!=null)E[+t.dataset.n].n=t.value.trim()};
    box.onclick=e=>{const t=e.target;if(t.closest("[data-close]"))return w.close();if(t.closest("[data-back]"))return onBack();if(t.closest("[data-more]")){shown+=150;draw();return}
      if(t.closest("[data-save]")){const L=E.filter((x,i)=>sel[i]);if(!L.length)return toast("Nothing ticked");const pr=box.querySelector(".bk-prog"),btn=t.closest("[data-save]");btn.disabled=true;
        saveEntries(L,book,ed,!!onBack===false,(a,b)=>pr.textContent=`Saving ${a} of ${b}…`).then(()=>{toast(`${L.length} entries saved from ${book}`);w.close()}).catch(er=>{btn.disabled=false;toast("Couldn't save: "+er.message)})}}}
  /* ---------- PDF import ---------- */
  function pdfImport(){if(!PATH)return toast("Set a table password first");const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let lines=null,file=null;
    box.innerHTML=`<h2>Load a book</h2><p class="muted">Pick the PDF of a book you own. It's read here in this browser; the text goes straight to the private part of the live table.</p>
      <div class="grid"><label class="wide">PDF file <input type="file" accept="application/pdf,.pdf" data-f></label><label>Book name <input data-bn placeholder="Player's Handbook (2024)"></label><label>Rules edition <select data-ed><option>2024</option><option>2014</option></select></label></div>
      <div class="actions"><button class="btn primary" data-read>Read the book</button><button class="btn" data-close>Cancel</button></div><p class="muted bk-prog"></p>`;
    box.querySelector("[data-f]").onchange=e=>{file=e.target.files[0];const bn=box.querySelector("[data-bn]");if(file&&!bn.value)bn.value=file.name.replace(/\.pdf$/i,"").replace(/[_-]+/g," ")};
    box.onclick=async e=>{const t=e.target;if(t.closest("[data-close]"))return w.close();if(!t.closest("[data-read]"))return;if(!file)return toast("Choose the PDF first");
      const book=box.querySelector("[data-bn]").value.trim()||file.name,ed=box.querySelector("[data-ed]").value,pr=box.querySelector(".bk-prog");t.disabled=true;
      try{lines=await readPdf(file,(p,n)=>pr.textContent=`Reading page ${p} of ${n}…`);pr.textContent="Sorting entries…";await new Promise(r=>setTimeout(r,30));
        const E=structure(lines);if(!E.length){t.disabled=false;pr.textContent="";return toast("No text found: is this a scanned PDF?")}
        lastOutline=outline(lines);review(w,E,book,ed,null)}catch(er){t.disabled=false;pr.textContent="";toast("Couldn't read it: "+er.message)}}}
  let lastOutline="";
  /* ---------- paste one section ---------- */
  function importer(){if(!PATH)return toast("Set a table password first");const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let text="";
    const step1=()=>{box.innerHTML=`<h2>Paste a section</h2><p class="muted">For a book that isn't a PDF. Copy a section and paste it; each heading on its own line becomes an entry. To group class features, mark headings with # Class, ## Subclass, ### Level 3: Feature.</p>
      <label>Book name <input data-bn value="Pasted"></label><textarea class="bk-paste" rows="14" placeholder="Paste here">${esc(text)}</textarea>
      <div class="actions"><button class="btn primary" data-bkgo>Find entries</button><button class="btn" data-close>Cancel</button></div>`;
      box.onclick=e=>{if(e.target.closest("[data-close]"))return w.close();if(!e.target.closest("[data-bkgo]"))return;text=box.querySelector(".bk-paste").value;const book=box.querySelector("[data-bn]").value.trim()||"Pasted";
        const raw=text.replace(/\r/g,"").split("\n").map(s=>s.trim()).filter(Boolean),md=raw.some(s=>/^#{1,4}\s/.test(s));
        /* "# Class", "## Subclass", "### Level 3: Feature" set heading levels (so features get their class/subclass); without them, short capitalised lines are headings */
        const L=raw.map(s=>{const h=md&&s.match(/^(#{1,4})\s+(.+)$/),t=h?h[2].trim():s;return {p:0,text:t,sz:h?[19,17,15,13][h[1].length-1]:!md&&/^[A-Z][^.!?]{0,46}$/.test(s)&&s.split(" ").length<=7&&!/:/.test(s.replace(/^level \d+:/i,""))?13:10,b:false,lead:(t.match(/^([A-Z][\w'’ -]{1,45}\.)\s/)||[])[1]||"",br:false,table:false}});
        const E=structure(L);if(!E.length)return toast("No headings found: put each name on its own line");review(w,E,book,"2024",step1)}};
    step1()}
  /* one entry, from a pop-up (DM) */
  function addOne(name,done){if(!PATH)return toast("Set a table password first (Settings → Live table)");const ex=get(name);const w=modal(`<h2>Book text: ${esc(name)}</h2><p class="muted">Paste the text from your book. It's kept in the private part of the live table.</p>
      <label>Name <input data-f="n" value="${esc(ex?.n||name)}"></label><textarea data-f="t" rows="12" placeholder="Paste here">${esc(ex?.t||"")}</textarea>
      <div class="actions"><button class="btn primary" data-ok>Save</button>${ex?'<button class="btn danger" data-del>Delete</button>':""}<button class="btn" data-close>Cancel</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))return w.close();
      if(e.target.closest("[data-del]")){Live.privUpdate(`book_${PATH}/rules`,{[ex.id]:null}).then(()=>Live.privSet(`book_${PATH}/meta`,Object.assign({},META,{at:Date.now()}))).then(()=>{toast("Deleted");w.close();done&&done()}).catch(er=>toast(er.message));return}
      if(!e.target.closest("[data-ok]"))return;const n=w.el.querySelector('[data-f="n"]').value.trim(),t=joinLines(w.el.querySelector('[data-f="t"]').value.split("\n").map(s=>s.trim()).filter(Boolean).map(s=>({text:s,lead:"",br:false})));if(!n||!t)return toast("Name and text, please");
      const e0=Object.assign({},ex||{kind:"rule"},{n,t},ex?{edited:Date.now()}:{});delete e0.id;
      (ex?Live.privUpdate(`book_${PATH}/rules`,{[ex.id]:clean(e0)}).then(()=>Live.privSet(`book_${PATH}/meta`,Object.assign({},META||{},{at:Date.now()}))):saveEntries([e0],"Pasted","2024",false)).then(()=>{toast("Saved");w.close();done&&done()}).catch(er=>toast("Couldn't save: "+er.message))})}
  function manage(){const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let q="",bk="";
    const draw=()=>{const books=Object.values(META&&META.books||{});const L=Object.values(DATA).filter(x=>(!bk||x.book===bk)&&(!q||key(x.n).includes(key(q)))).sort((a,b)=>a.n.localeCompare(b.n));
      box.innerHTML=`<h2>Book text (${count()})</h2>${books.map(b=>`<div class="bk-row"><b>${esc(b.n)}</b><span class="muted">${b.count||""} entries · ${esc(b.ed||"")}</span><button class="btn small" data-rmb="${esc(b.n)}">Remove book</button></div>`).join("")}
        <div class="bk-filt"><input class="bk-q" placeholder="Search" value="${esc(q)}"><select data-bf><option value="">All books</option>${books.map(b=>`<option${bk===b.n?" selected":""}>${esc(b.n)}</option>`).join("")}</select></div>
        <div class="bk-list">${L.slice(0,300).map(x=>`<div class="bk-row"><b>${esc(x.n)}</b><span class="muted">${esc([x.kind,x.cls,x.sub,x.sp].filter(Boolean).join(" · "))}</span><button class="btn small" data-ed="${esc(x.id)}">Edit</button></div>`).join("")||'<p class="muted">Nothing yet.</p>'}</div>
        ${lastOutline?'<details><summary>Headings found in the last PDF (for fixing the reader)</summary><textarea rows="10" readonly class="bk-rules">'+esc(lastOutline)+'</textarea></details>':""}
        <div class="actions"><button class="btn" data-close>Close</button></div>`;
      const qi=box.querySelector(".bk-q");qi.oninput=()=>{q=qi.value;const p=qi.selectionStart;draw();const n=box.querySelector(".bk-q");n.focus();n.setSelectionRange(p,p)}};
    draw();box.onchange=e=>{if(e.target.dataset.bf!=null){bk=e.target.value;draw()}};
    box.onclick=e=>{if(e.target.closest("[data-close]"))return w.close();const ed=e.target.closest("[data-ed]");if(ed){const x=DATA[ed.dataset.ed];if(x)addOne(x.n,draw);return}
      const rb=e.target.closest("[data-rmb]");if(rb){if(!rb.dataset.sure){rb.dataset.sure=1;rb.textContent="Remove all its entries?";return}removeBook(rb.dataset.rmb).then(()=>{toast("Removed");draw()}).catch(er=>toast(er.message))}}}
  return {_t:{idOf,reviewChanges},get,label,count,key,items:()=>Object.values(DATA).filter(e=>e&&(e.kind==="item"||(e.kind==="feature"&&/infusion/i.test(e.opt||"")))).map(e=>e.n),infusion:n=>Object.values(DATA).some(e=>e&&e.kind==="feature"&&/infusion/i.test(e.opt||"")&&key(e.n)===key(n)),spellNames:()=>Object.values(DATA).filter(e=>e&&e.kind==="spell").map(e=>e.n),connect,saveBooks,hasPath:()=>!!PATH,books:()=>Object.values(META&&META.books||{}),playerHTML,playerClick,dmHTML,dmClick,addOne,importer,pdfImport,manage,structure,readPdf,outline,_set:v=>setData(v)}})();
