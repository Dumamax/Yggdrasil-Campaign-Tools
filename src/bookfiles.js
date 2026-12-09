/* Prepared book files (Dec 2026): reads the cleaned-up ".import.md" files (format: Books/marker/import/_Import_Format.md:
   "---\nbook: X\ned: 2014|2024\n---", then "## Name" + one "kind: … | p: N" field line + text per entry).
   Rules entries go to the private book store (Book.saveBooks); monsters are turned into Bestiary stat blocks here (no Claude)
   and stored in the DM-only private area (Live "monsters/<id>"), with only a page reference + table numbers in C.monsters,
   the same as a hand-made Book monster. Book text never goes into C or GitHub. */
const BookFiles=(()=>{
  const ABN=["STR","DEX","CON","INT","WIS","CHA"];
  const SEC={traits:"traits",actions:"actions","bonus actions":"bonus",reactions:"reactions","legendary actions":"legendary"};
  const SECN={traits:"Traits",actions:"Actions",bonus:"Bonus Actions",reactions:"Reactions",legendary:"Legendary Actions"};
  const LABEL={species:"species",trait:"species traits",feature:"class features",spell:"spells",feat:"feats",background:"backgrounds",item:"items",rule:"other rules",monster:"monsters"};
  function parse(text,fname){text=String(text).replace(/\r/g,"").replace(/^﻿/,"");let book=fname.replace(/\.import\.md$|\.md$/i,""),ed="2024";
    const fm=text.match(/^---\n([\s\S]*?)\n---\n/);
    if(fm){fm[1].split("\n").forEach(l=>{const m=l.match(/^(\w+):\s*(.+)$/);if(m&&m[1]==="book")book=m[2].trim();if(m&&m[1]==="ed")ed=m[2].trim()});text=text.slice(fm[0].length)}
    const rules=[],mons=[];
    ("\n"+text).split(/\n## /).slice(1).forEach(ch=>{const a=ch.indexOf("\n"),n=(a<0?ch:ch.slice(0,a)).trim(),rest=a<0?"":ch.slice(a+1),b=rest.indexOf("\n"),fl=b<0?rest:rest.slice(0,b),t=(b<0?"":rest.slice(b+1)).trim();
      const f={};fl.split("|").forEach(p=>{const m=p.match(/^\s*(\w+):\s*(.*?)\s*$/);if(m)f[m[1]]=m[2]});
      if(!f.kind||!n)return;
      if(f.kind==="monster"){mons.push({n,f,t});return}
      const e={n,t,kind:f.kind};["cls","sub","sp","opt","pre","cat","school","time","range","comp","dur","ed","type","cost","weight","rarity","attune"].forEach(k=>{if(f[k])e[k]=f[k]});
      if(f.lvl!=null&&f.lvl!=="")e.lvl=+f.lvl||0;if(f.p)e.p=+f.p||f.p;if(f.rit)e.rit=/^(yes|true|1)$/i.test(f.rit);if(f.cl)e.cl=f.cl.split(/,\s*/).filter(Boolean);
      rules.push(e)});
    return {file:fname,book,ed,rules,mons,on:true}}
  /* one stat block (2024 "AC / Initiative / HP" layout or 2014 "Armor Class / Hit Points / Challenge") → Bestiary shape */
  const pbOf=cr=>{const c=String(cr).includes("/")?0:+cr||0;return c<5?2:c<9?3:c<13?4:c<17?5:c<21?6:c<25?7:c<29?8:9};
  const num=s=>{const m=String(s||"").replace(/,/g,"").match(/[+−-]?\d+/);return m?+m[0].replace("−","-"):null};
  function monster(o){const {n,f,t}=o,m={name:n,cr:String(f.cr||"0").trim(),ab:[10,10,10,10,10,10],traits:[],actions:[],bonus:[],reactions:[],legendary:[]};
    const ty=String(f.type||""),ci=ty.lastIndexOf(", "),st=ci>0?ty.slice(0,ci):ty;if(ci>0)m.align=ty.slice(ci+2);
    const sm=st.match(/^((?:Tiny|Small|Medium|Large|Huge|Gargantuan)(?:(?:,? or |, | and )(?:Tiny|Small|Medium|Large|Huge|Gargantuan))*)\s+(.+)$/i);if(sm){m.size=sm[1];m.type=sm[2]}else if(st)m.type=st;
    let sec=null;const tbl=[],extra=[];
    const head=(k,v)=>{switch(k){
      case "AC":case "Armor Class":{m.ac=num(v)||10;const p=v.match(/\((.+)\)/);if(p)m.acn=p[1];return 1}
      case "Initiative":{const x=num(v);if(x!=null)m.init=x;return 1}
      case "HP":case "Hit Points":{m.hp=num(v)||1;const p=v.match(/\((.+)\)/);if(p)m.hd=p[1];return 1}
      case "Speed":m.speed=v;return 1;case "Skills":m.skills=v;return 1;case "Saving Throws":m.saves=v;return 1;
      case "Vulnerabilities":case "Damage Vulnerabilities":m.vuln=v;return 1;
      case "Resistances":case "Damage Resistances":m.resist=v;return 1;
      case "Immunities":case "Damage Immunities":m.immune=v;return 1;case "Condition Immunities":m.cimm=v;return 1;
      case "Gear":m.gear=v;return 1;case "Senses":m.senses=v;return 1;case "Languages":m.langs=v;return 1;
      case "CR":case "Challenge":{const x=v.replace(/,/g,"").match(/XP\s*(\d+)|(\d+)\s*XP/);if(x)m.xp=+(x[1]||x[2]);const p=v.match(/PB\s*\+?(\d+)/);if(p)m.pb=+p[1];return 1}
      case "Proficiency Bonus":m.pb=num(v)||m.pb;return 1}return 0};
    for(const b0 of t.split(/\n\s*\n/)){const b=b0.trim();if(!b)continue;
      const h=b.match(/^#{3,4}\s+(.+)$/);if(h){sec=SEC[h[1].trim().toLowerCase()]||"traits";continue}
      if(sec===null){if(/^\|/.test(b)){tbl.push(...b.split("\n"));continue}
        const kv=b.match(/^\*\*([^*]+)\*\*\s*([\s\S]*)$/);if(kv&&head(kv[1].trim(),kv[2].trim()))continue;
        if(kv&&!/^\*\*\*/.test(b)){extra.push([kv[1].trim(),kv[2].trim()]);continue}sec="traits"}
      const arr=m[sec],L=b.match(/^\*\*\*(.+?)\*\*\*\s*([\s\S]*)$/);
      if(L)arr.push([L[1].trim().replace(/\.$/,""),L[2].trim()]);
      else if(arr.length)arr[arr.length-1][1]+="\n"+b;
      else{const c=b.match(/^([A-Z][^.:\n]{2,40}):\s+([\s\S]*)$/);arr.push(c?[c[1],c[2]]:[SECN[sec],b])}}
    if(extra.length)m.traits.unshift(...extra);
    /* ability scores: 2024 rows "| STR | 10 | +0 | +0 |" (save differs from mod = proficient) or a 2014 header row + "14 (+2)" row */
    const rows=tbl.filter(l=>!/^\|?\s*:?-{3}/.test(l)).map(l=>l.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim()));const sv=[];
    rows.forEach(r=>{const i=ABN.indexOf(String(r[0]).toUpperCase());if(i>=0&&/^\d+$/.test(r[1]||"")){m.ab[i]=+r[1];if(r[3]&&r[2]&&r[3].replace("−","-")!==r[2].replace("−","-"))sv.push(`${r[0][0]}${r[0].slice(1).toLowerCase()} ${r[3]}`)}});
    const hi=rows.findIndex(r=>r.filter(c=>ABN.includes(c.toUpperCase())).length>=3);
    if(hi>=0){const hd=rows[hi].map(c=>c.toUpperCase()),dat=rows.slice(hi+1).find(r=>r.some(c=>/^\d+/.test(c)));if(dat)hd.forEach((c,j)=>{const i=ABN.indexOf(c),x=parseInt(dat[j]);if(i>=0&&!isNaN(x))m.ab[i]=x})}
    if(!m.saves&&sv.length)m.saves=sv.join(", ");
    if(!m.xp)m.xp=(Bestiary.XP||{})[m.cr]||0;if(!m.pb)m.pb=pbOf(m.cr);
    Object.keys(SECN).forEach(k=>{if(!m[k].length)delete m[k]});return m}
  /* save monsters: page reference in C (reuses an existing Book entry of the same name, so encounters keep working) + full block private */
  async function saveMonsters(groups,prog){const mine=Bestiary.mine(),done=new Set(),upd={};let n=0;
    groups.forEach(g=>g.mons.forEach(o=>{const sb=monster(o),nm=sb.name.toLowerCase(),books=groups.map(x=>x.book);
      let ref=mine.find(x=>x.src==="Book"&&!done.has(x.id)&&String(x.name).toLowerCase()===nm&&x.book===g.book)||mine.find(x=>x.src==="Book"&&!done.has(x.id)&&String(x.name).toLowerCase()===nm&&!books.includes(x.book));
      if(!ref){ref={id:uid(),src:"Book"};mine.unshift(ref)}done.add(ref.id);
      Object.assign(ref,{name:sb.name,cr:sb.cr,book:g.book,page:o.f.p?String(o.f.p):"",ac:sb.ac||"",hp:sb.hp||"",hd:sb.hd||"",speed:sb.speed||"",init:sb.init!=null?sb.init:Math.floor(((sb.ab||[])[1]-10)/2)||0,xp:sb.xp||0});
      upd[ref.id]=JSON.parse(JSON.stringify(sb));n++}));
    commit();const ks=Object.keys(upd);
    for(let i=0;i<ks.length;i+=100){const part={};ks.slice(i,i+100).forEach(k=>part[k]=upd[k]);await Live.privUpdate("monsters",part);prog&&prog(Math.min(ks.length,i+100),ks.length)}
    return n}
  function open(){if(!Live.ready())return toast("Sign in with a DM Google account first (Settings → Live table)");
    if(!Book.hasPath())return toast("Set a table password first (Settings → Live table)");
    const w=modal("","cb-modal bk-modal"),box=w.el.querySelector(".qs-box");let G=[];
    const had=new Set(Book.books().map(b=>b.n));
    const draw=()=>{const on=G.filter(g=>g.on),nr=on.reduce((a,g)=>a+g.rules.length,0),nm=on.reduce((a,g)=>a+g.mons.length,0);
      box.innerHTML=`<h2>Import prepared files</h2><p class="muted">Pick the cleaned-up <b>.import.md</b> files (you can pick several at once). Rules go to the private part of the live table; monsters get a private stat block in the Bestiary. Nothing goes to GitHub except each monster's name, page and table numbers. Importing a book again replaces its earlier entries.</p>
        <label class="btn">Choose files<input type="file" accept=".md,text/markdown,text/plain" multiple data-files hidden></label>
        ${G.length?`<div class="bk-list">${G.map((g,i)=>{const c={};g.rules.forEach(e=>c[e.kind]=(c[e.kind]||0)+1);if(g.mons.length)c.monster=g.mons.length;
          return `<div class="bk-it${g.on?"":" off"}"><div class="bk-top"><input type="checkbox" data-on="${i}"${g.on?" checked":""}><input class="bk-n" data-bn="${i}" value="${esc(g.book)}"><select data-ed="${i}">${["2024","2014"].map(v=>`<option${g.ed===v?" selected":""}>${v}</option>`).join("")}</select></div>
            <div class="muted bk-sc">${esc(g.file)} · ${Object.entries(c).map(([k,v])=>`${v} ${LABEL[k]||k}`).join(" · ")||"no entries found"}${had.has(g.book)?" · <b>replaces the copy already loaded</b>":""}</div></div>`}).join("")}</div>
          <div class="actions"><button class="btn primary" data-go${nr+nm?"":" disabled"}>Import ${nr} rules${nm?` and ${nm} monsters`:""}</button><button class="btn" data-close>Cancel</button></div><p class="muted bk-prog"></p>`
        :'<div class="actions"><button class="btn" data-close>Cancel</button></div>'}`};
    draw();
    box.onchange=async e=>{const t=e.target;
      if(t.dataset.files!=null){const fs=[...t.files];const got=await Promise.all(fs.map(f=>f.text().then(x=>parse(x,f.name))));
        got.forEach(g=>{const i=G.findIndex(x=>x.file===g.file);if(i>=0)G[i]=g;else G.push(g)});draw();return}
      if(t.dataset.on!=null){G[+t.dataset.on].on=t.checked;draw()}
      if(t.dataset.bn!=null){G[+t.dataset.bn].book=t.value.trim()||G[+t.dataset.bn].book;draw()}
      if(t.dataset.ed!=null){G[+t.dataset.ed].ed=t.value;draw()}};
    box.onclick=async e=>{if(e.target.closest("[data-close]"))return w.close();const go=e.target.closest("[data-go]");if(!go)return;
      const on=G.filter(g=>g.on),pr=box.querySelector(".bk-prog");go.disabled=true;
      try{const rg=on.filter(g=>g.rules.length).map(g=>({book:g.book,ed:g.ed,list:g.rules}));
        if(rg.length)await Book.saveBooks(rg,(a,b)=>pr.textContent=`Saving rules ${a} of ${b}…`);
        let nm=0;if(on.some(g=>g.mons.length))nm=await saveMonsters(on.filter(g=>g.mons.length),(a,b)=>pr.textContent=`Saving monsters ${a} of ${b}…`);
        const nr=rg.reduce((a,g)=>a+g.list.length,0);toast(`Imported ${nr} rules${nm?` and ${nm} monsters`:""}`);w.close()}
      catch(er){go.disabled=false;pr.textContent="";toast("Couldn't import: "+er.message)}}}
  return {open,parse,monster}})();
