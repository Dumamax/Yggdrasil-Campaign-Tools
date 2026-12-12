/* Rules check (Dec 2026): each PC has a sources record (m.build) and an approved-exceptions list; the check compares the
   sheet with what those sources give (data/rules-index.json, names/levels/numbers built from the SRD + the DM's books by
   tools/rules-index.py). Anything approved is never raised again unless the finding changes. DM only. */
const RulesCheck=(()=>{
  const SRC=["../data/rules-index.json","https://raw.githubusercontent.com/Dumamax/Yggdrasil-Campaign-Tools/main/data/rules-index.json"];
  const SKILLS=["acrobatics","animal handling","arcana","athletics","deception","history","insight","intimidation","investigation","medicine","nature","perception","performance","persuasion","religion","sleight of hand","stealth","survival"];
  const CLASSES=["Artificer","Barbarian","Bard","Cleric","Druid","Fighter","Monk","Paladin","Ranger","Rogue","Sorcerer","Warlock","Wizard"];
  const ABN={str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"};
  /* skill proficiencies beyond class + background (rule, where it comes from) */
  const EXTRA=[{cls:"Barbarian",ed:"2024",lvl:3,n:1,why:"Primal Knowledge (Barbarian 3)"},{sub:/knowledge/i,n:2,why:"Blessings of Knowledge"},{sub:/lore/i,lvl:3,n:3,why:"Bonus Proficiencies (College of Lore)"},
    {sp:/^human$/i,ed:"2024",n:1,why:"Skillful (Human)"},{sp:/elf$/i,not:/half/i,n:1,why:"Keen Senses (Elf)"},{sp:/^half-elf$/i,n:2,why:"Skill Versatility (Half-Elf)"},
    {sp:/^(tabaxi|kenku|changeling|lizardfolk|satyr)$/i,n:2,why:"species skills"},{sp:/^(half-orc|bugbear|owlin|centaur|tortle)$/i,n:1,why:"species skill"},{sp:/^goliath$/i,ed:"2014",n:1,why:"Natural Athlete (Goliath)"},
    {feat:/^skilled$/i,n:3,why:"Skilled feat"},{feat:/^(prodigy|skill expert)$/i,n:1,why:"feat skill"}];
  let IX=null,loading=null;
  function load(){if(IX)return Promise.resolve(IX);if(loading)return loading;
    loading=(async()=>{let t=null;try{t=await IDB.get("rules:1")}catch(e){}
      if(!t)for(const u of SRC){try{const r=await fetch(u,{cache:"no-cache"});if(r.ok){t=await r.text();break}}catch(e){}}
      if(!t)throw new Error("Couldn't load the rules index (offline?)");try{IDB.set("rules:1",t)}catch(e){}IX=JSON.parse(t);return IX})().catch(e=>{loading=null;throw e});return loading}
  const K=()=>Combat.K,isPC=m=>/^(Active|Inactive|Retired) PC$/.test(m&&m.kind||"");
  const low=s=>String(s||"").toLowerCase();
  /* records for the current party, confirmed with Max on Dec 9 2026 (applied once, only when a PC has no record yet) */
  const SEED={"Rowan Sorrel":{ed:"2024",cls:"Barbarian",sub:"Path of the World Tree",sp:"Human|Player's Handbook 2024",bg:"Guild Assistant (custom, Farmer skills)",feats:"Lucky, Magic Initiate (Druid)",ok:{skills:{note:"6 skills is right (Primal Knowledge)"}}},
    "Vrekka Copperquill":{ed:"2014",cls:"Cleric",sub:"Knowledge Domain",sp:"Goblin|Monsters of the Multiverse",bg:"",feats:"",ok:{"ed-spells":{note:"2014 cleric with 2024 spells: intended"}}},
    "Tigress":{ed:"2024",cls:"Monk",sub:"Warrior of the Open Hand",sp:"Tabaxi|Monsters of the Multiverse",bg:"",feats:"Tavern Brawler"},
    "Dante Oscura":{ed:"2014",cls:"Sorcerer",sub:"Storm Sorcery",sp:"Air Genasi|Monsters of the Multiverse",bg:"Sailor|2014",feats:""},
    "Dirgen Ironmaul":{ed:"2024",cls:"Artificer",sub:"Armorer",sp:"Gnome|Player's Handbook 2024",bg:"",feats:""},
    "Silas Evermere":{ed:"2024",cls:"Wizard",sub:"Abjurer",sp:"Human|Player's Handbook 2024",bg:"",feats:"Alert, Magic Initiate (Wizard)"},
    "Birdy":{ed:"2024",cls:"Barbarian",sub:"Path of the Berserker",sp:"Aarakocra|Monsters of the Multiverse",bg:"",feats:"Tough",ok:{speed:{note:"No fly speed: decided with the DM"}}}};
  function guess(m){const a=String(m.ancestry||""),cls=CLASSES.find(c=>new RegExp("\\b"+c+"\\b","i").test(a))||"",sub=(a.match(/\(([^)]+)\)/)||[])[1]||"",sp=a.split(new RegExp("\\b"+cls+"\\b","i"))[0].trim();
    let ed="2024";try{ed=K().edOf(m)}catch(e){}return {ed,cls,sub,sp,bg:"",feats:"",ok:{}}}
  function rec(m,create){if(m.build)return m.build;const s=SEED[m.name];const b=s?Object.assign(guess(m),JSON.parse(JSON.stringify(s))):guess(m);
    Object.values(b.ok||{}).forEach(o=>o.at=o.at||Date.now());if(create){m.build=b;commit()}return b}
  const spKey=(b,ix)=>{if(ix.species[b.sp])return b.sp;const n=low(String(b.sp).split("|")[0]).replace(/^(rock|forest|hill|mountain|high|wood|dark) /,"");
    const ks=Object.keys(ix.species).filter(k=>low(k.split("|")[0])===n);return ks.find(k=>ix.species[k].ed===b.ed&&!/^SRD/.test(k.split("|")[1]))||ks.find(k=>!/\|SRD/.test(k))||ks[0]||""};
  const subKey=(ix,ed,cls,sub)=>{if(!sub)return "";const keys=Object.keys(ix.features).filter(k=>k.startsWith(ed+"|"+cls+"|")&&k.split("|")[2]);const s=low(sub);
    return keys.find(k=>low(k.split("|")[2])===s)||keys.find(k=>low(k.split("|")[2]).includes(s)||s.includes(low(k.split("|")[2])))||""};
  /* the sheet's own words, to look feature names up in */
  function sheetText(m){const p=m.pc||{};let sp="";try{sp=K().spells(m).map(e=>(K().spellOf(e)||{}).name||e.name||"").join("\n")}catch(e){}
    let res="";try{res=(K().resList(m)||[]).map(r=>r.name).join("\n")}catch(e){}
    return low([m.ancestry,Choices.text(m,"features",p.features),Choices.text(m,"attacks",p.attacks),p.notes,p.speed,p.senses,p.resist&&p.resist+" resistance",sp,res,m.notes].join("\n"))}
  const STOP=new Set(["of","the","and","a","an","your","to","with","from","for","on","in"]);
  function onSheet(name,txt){const n=low(name).replace(/\(.*?\)/g,"").replace(/^channel divinity:\s*/,"").trim();if(!n)return true;if(txt.includes(n))return true;
    const w=n.split(/[^a-z']+/).filter(x=>x.length>3&&!STOP.has(x)).map(x=>x.replace(/'s$/,""));return w.length>0&&w.every(x=>txt.includes(x))}
  /* ---------- the check ---------- */
  async function run(m){const ix=await load();try{await K().load()}catch(e){}const b=rec(m),out=[],L=+m.level||1,p=m.pc||{},ok=b.ok||{};
    const add=(key,msg,o={})=>out.push(Object.assign({key,msg,ok:ok[key]||null},o));
    if(!b.cls){add("setup","Fill in this character's class, subclass and species so the check knows what to expect.",{setup:true});return out}
    const core=ix.classes[b.cls+"|"+b.ed]||ix.classes[b.cls+"|2014"];
    /* edition: the app's rules pop-ups and the spells */
    let appEd="2024";try{appEd=K().edOf(m)}catch(e){}
    if(appEd!==b.ed)add("ed-app",`Rules pop-ups and new spells use ${appEd} rules, but this character is built on ${b.ed} rules.`,{fix:"ed-app"});
    let L2=[];try{L2=K().spells(m)}catch(e){}const other=b.ed==="2014"?"s24:":"s14:",wrong=L2.filter(e=>String(e.id).startsWith(other));
    if(wrong.length)add("ed-spells",`${wrong.length} spell${wrong.length>1?"s use the":" uses the"} ${b.ed==="2014"?"2024":"2014"} version (${wrong.map(e=>(K().spellOf(e)||{}).name||e.id).join(", ")}).`,{fix:"ed-spells",vary:wrong.length});
    /* saving throws */
    if(core){const have=(p.saves||[]).slice().sort().join(","),want=core.saves.slice().sort().join(",");
      if(have!==want)add("saves",`Saving throw proficiencies are ${(p.saves||[]).map(a=>ABN[a]).join(" and ")||"none"}; a ${b.cls} has ${core.saves.map(a=>ABN[a]).join(" and ")}.`,{vary:have})}
    /* hit points (fixed average per level) */
    if(core&&p.hp){const con=Math.floor(((p.stats||{}).con-10)/2)||0,feats=low(b.feats);let hp=core.hd+con+(L-1)*(core.hd/2+1+con),why=[`d${core.hd}, Con ${con>=0?"+":""}${con}`];
      if(/\btough\b/.test(feats)){hp+=2*L;why.push("Tough +"+2*L)}if(/dwarf/i.test(b.sp)){hp+=L;why.push("Dwarven Toughness +"+L)}if(/draconic/i.test(b.sub)){hp+=L;why.push("Draconic Resilience +"+L)}
      if(+p.hp!==hp)add("hp",`Max HP is ${p.hp}; the average for level ${L} is ${hp} (${why.join(", ")}).`,{vary:p.hp})}
    /* skill count */
    if(core){const have=(m.skills||[]).filter(s=>SKILLS.includes(low(s.s))),feats=low(b.feats).split(/\s*,\s*/),spn=low(String(b.sp).split("|")[0]);let n=core.skills+2;const why=[`${core.skills} from ${b.cls}`,"2 from background"];
      EXTRA.forEach(x=>{if(x.ed&&x.ed!==b.ed)return;if(x.lvl&&L<x.lvl)return;if(x.cls&&x.cls!==b.cls)return;if(x.sub&&!x.sub.test(b.sub))return;if(x.sp&&(!x.sp.test(spn)||(x.not&&x.not.test(spn))))return;if(x.feat&&!feats.some(f=>x.feat.test(f)))return;n+=x.n;why.push(`${x.n} from ${x.why}`)});
      if(have.length!==n)add("skills",`${have.length} skill proficiencies; ${n} expected (${why.join(", ")}).`,{vary:have.length})}
    /* always-prepared subclass spells */
    const ss=ix.subSpells[`${b.cls}|${(subKey(ix,b.ed,b.cls,b.sub)||"||").split("|")[2]}|${b.ed}`]||ix.subSpells[`${b.cls}|${(subKey(ix,b.ed==="2024"?"2014":"2024",b.cls,b.sub)||"||").split("|")[2]}|${b.ed==="2024"?"2014":"2024"}`];
    if(ss){const names=new Set(L2.map(e=>low((K().spellOf(e)||{}).name||e.name)));Object.entries(ss).filter(([lv])=>+lv<=L).forEach(([,list])=>list.forEach(s=>{if(!names.has(low(s)))add("spell:"+low(s),`${cap(s)} is always prepared for a ${b.sub} ${b.cls} at this level, but it isn't in the spell list.`,{fix:"spell",spell:s})}))}
    /* features and species traits */
    const txt=sheetText(m),miss=[],grab=(key,src)=>(ix.features[key]||[]).filter(([n,lv])=>lv<=L).forEach(([n])=>{if(!onSheet(n,txt))miss.push([n,src])});
    grab(`${b.ed}|${b.cls}|`,b.cls);const sk=subKey(ix,b.ed,b.cls,b.sub)||subKey(ix,b.ed==="2024"?"2014":"2024",b.cls,b.sub);if(sk)grab(sk,b.sub);
    const spk=spKey(b,ix),spx=spk&&ix.species[spk];
    if(spx){const spName=low(String(b.sp).split("|")[0]).split(" ").pop();spx.traits.filter(t=>!/darkvision|languages?|creature type|size|lineage$|legacy$|ancestry$/i.test(t)&&low(t).split(" ").pop()!==spName).forEach(t=>{if(!onSheet(t,txt))miss.push([t,String(b.sp).split("|")[0]])});
      const walk=+(String(p.speed||"").match(/\d+/)||[])[0];if(spx.speed&&walk&&walk<spx.speed)add("speed",`Speed is ${walk} ft; ${spx.book} gives a ${String(b.sp).split("|")[0]} ${spx.speed} ft.`,{vary:walk});
      if(spx.fly&&!/fly/i.test(p.speed||""))add("speed",`${String(b.sp).split("|")[0]} has a flying speed, and the sheet doesn't list one.`,{vary:"fly"})}
    else if(b.sp)add("species?",`"${String(b.sp).split("|")[0]}" isn't in the rules index, so its traits can't be checked.`,{vary:b.sp});
    miss.forEach(([n,src])=>add("feat:"+low(n),`${n} (${src}) isn't mentioned on the sheet.`,{minor:true,feat:n}));
    return out}
  const cap=s=>String(s).replace(/\b\w/g,c=>c.toUpperCase());
  const open_=(L)=>L.filter(f=>!f.ok||(f.ok.vary!=null&&f.vary!=null&&String(f.ok.vary)!==String(f.vary)));
  async function count(m){try{return open_(await run(m)).length}catch(e){return 0}}
  /* ---------- fixes ---------- */
  async function fix(m,f){const b=rec(m,true);
    if(f.fix==="ed-app"){K().setSheet(m,{acts:Object.assign(K().actsOf(m),{ed:b.ed})});return "Rules edition updated"}
    if(f.fix==="ed-spells"){K().setSheet(m,{acts:Object.assign(K().actsOf(m),{ed:b.ed})});const n=await K().swapEd(m,b.ed);return n?`${n} spell${n>1?"s":""} switched`:"No matching versions found"}
    if(f.fix==="spell"){await K().load();const slug=low(f.spell).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),pre=b.ed==="2014"?["s14:","s24:"]:["s24:","s14:"];
      const id=pre.map(x=>x+slug).find(id=>K().spellOf({id}));const L=K().spells(m).slice();
      if(id)L.push({id,always:1});else L.push({id:"c:"+Date.now().toString(36),name:cap(f.spell),lvl:1,always:1});K().setSheet(m,{list:L});return id?`${cap(f.spell)} added (always prepared)`:`${cap(f.spell)} added as a custom spell: fill in its details on the sheet`}}
  /* ---------- level-up helpers (LevelUp) ---------- */
  /* what reaching level L brings: class + subclass feature names, always-prepared spells, hit die (names only, no rules text) */
  async function levelInfo(m,L){const ix=await load();try{await K().load()}catch(e){}const b=rec(m),alt=b.ed==="2024"?"2014":"2024",txt=sheetText(m);
    const fk=[`${b.ed}|${b.cls}|`,`${alt}|${b.cls}|`].find(k=>ix.features[k])||"",sk=subKey(ix,b.ed,b.cls,b.sub)||subKey(ix,alt,b.cls,b.sub);
    const at=(key,src)=>(ix.features[key]||[]).filter(([,lv])=>lv===L).map(([n])=>({n,src,have:onSheet(n,txt)}));
    const ss=ix.subSpells[`${b.cls}|${(sk||"||").split("|")[2]}|${(sk||"").split("|")[0]}`]||{};let L2=[];try{L2=K().spells(m)}catch(e){}
    const names=new Set(L2.map(e=>low((K().spellOf(e)||{}).name||e.name)));
    const subs=b.sub?[]:[...new Set(Object.keys(ix.features).filter(k=>k.split("|")[1]===b.cls&&k.split("|")[2]).map(k=>k.split("|")[2]))];
    const core=ix.classes[b.cls+"|"+b.ed]||ix.classes[b.cls+"|"+alt];
    return {b,feats:[...(fk?at(fk,b.cls):[]),...(sk?at(sk,b.sub):[])],spells:(ss[L]||[]).filter(n=>!names.has(low(n))).map(cap),hd:core&&core.hd,subs}}
  /* a spell-list entry for a spell name in this character's edition (custom entry when the free rules lack it) */
  function spellEntry(m,name){const b=rec(m),slug=low(name).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),pre=b.ed==="2014"?["s14:","s24:"]:["s24:","s14:"];
    const id=pre.map(x=>x+slug).find(id=>K().spellOf({id}));return id?{id,always:1}:{id:"c:"+Date.now().toString(36)+slug.slice(0,6),name:cap(name),lvl:1,always:1}}
  /* ---------- UI ---------- */
  const fld=(k,label,val,list)=>`<label class="rc-f"><span>${label}</span><input data-rb="${k}" value="${esc(val||"")}"${list?` list="rc-${k}"`:""}></label>`;
  function formHTML(m,b,ix){const cls=b.cls,subs=[...new Set(Object.keys(ix.features).filter(k=>k.split("|")[1]===cls&&k.split("|")[2]).map(k=>k.split("|")[2]))],
      sps=Object.keys(ix.species).filter(k=>!/\|SRD/.test(k)).sort(),bgs=Object.keys(ix.backgrounds).sort();
    return `<div class="seg ch-seg">${["2024","2014"].map(v=>`<button class="btn${b.ed===v?" on":""}" data-red="${v}">${v} rules</button>`).join("")}</div>
      <div class="rc-grid">${fld("cls","Class",b.cls,1)}${fld("sub","Subclass",b.sub,1)}${fld("sp","Species (book)",b.sp,1)}${fld("bg","Background",b.bg,1)}${fld("feats","Feats (comma-separated)",b.feats)}</div>
      <datalist id="rc-cls">${CLASSES.map(c=>`<option value="${c}">`).join("")}</datalist><datalist id="rc-sub">${subs.map(s=>`<option value="${esc(s)}">`).join("")}</datalist>
      <datalist id="rc-sp">${sps.map(s=>`<option value="${esc(s)}">`).join("")}</datalist><datalist id="rc-bg">${bgs.map(s=>`<option value="${esc(s)}">`).join("")}</datalist>`}
  function itemHTML(f,i,done){const btn=done?`<button class="btn" data-rundo="${i}">Undo</button>`:`${f.feat?`<button class="btn primary" data-radd="${i}" title="Adds a line with this name to the character's features, so it shows on their sheet and opens its rules when tapped">＋ Add to sheet</button>`:""}${f.fix?`<button class="btn primary" data-rfix="${i}">Fix</button>`:""}<button class="btn" data-rok="${i}">✓ Intended</button>`;
    return `<div class="rc-item${f.minor?" rc-minor":""}${done?" rc-done":""}" data-nolink><div>${esc(f.msg)}${done&&f.ok.note?`<div class="muted">Approved: ${esc(f.ok.note)}</div>`:""}${!done&&f.ok?`<div class="muted">Approved before, but this has changed since: recheck.</div>`:""}</div><div class="actions">${btn}</div></div>`}
  const save=()=>{commit();if(typeof Sync!=="undefined"&&Sync.soon)Sync.soon()};
  async function open(m){const w=modal(`<h2>Rules check: ${esc(m.name)}</h2><div class="rc-body"><p class="muted">Loading…</p></div>`,"cb-modal rc-modal"),box=w.el.querySelector(".rc-body");let F=[],ix;
    const draw=async()=>{try{ix=await load();F=await run(m)}catch(e){box.innerHTML=`<p>${esc(e.message)}</p>`;return}const b=rec(m),open=open_(F),done=F.filter(f=>!open.includes(f)),maj=open.filter(f=>!f.minor),min=open.filter(f=>f.minor);
      box.innerHTML=`<h3 class="ch-seth">Sources</h3><p class="muted">What this character is built from. The check compares the sheet with what these give, using the free rules and the books loaded with tools/rules-index.py (${ix.books.map(esc).join(", ")}).</p>${formHTML(m,b,ix)}
        <h3 class="ch-seth">${open.length?`${open.length} thing${open.length>1?"s":""} to look at`:"Everything matches ✓"}</h3>
        ${maj.map(f=>itemHTML(f,F.indexOf(f))).join("")}
        ${min.length?`<details class="rc-more"${maj.length?"":" open"}><summary>${min.length} feature${min.length>1?"s":""} not mentioned on the sheet <span class="muted">(often just worded differently)</span></summary>${min.length>1?`<p class="actions"><button class="btn" data-raddall>＋ Add all to sheet</button><button class="btn" data-rokall>✓ All intended</button></p>`:""}${min.map(f=>itemHTML(f,F.indexOf(f))).join("")}</details>`:""}
        ${done.length?`<details class="rc-more"><summary>${done.length} approved</summary>${done.map(f=>itemHTML(f,F.indexOf(f),true)).join("")}</details>`:""}
        <div class="actions"><button class="btn primary" data-close>Done</button></div>`};
    const okIt=(f,note)=>{const b=rec(m,true);b.ok=b.ok||{};b.ok[f.key]={note:note||"",at:Date.now(),...(f.vary!=null?{vary:f.vary}:{})}};
    /* put feature names on the sheet as their own lines (tapping one opens its rules) */
    const addFeats=names=>{m.pc=m.pc||{};const cur=String(m.pc.features||"").replace(/\s+$/,"");m.pc.features=(cur?cur+"\n":"")+names.join("\n");save();try{K().refresh()}catch(e){}
      toast(names.length>1?`${names.length} features added to the sheet`:`${names[0]} added to the sheet`)};
    w.el.addEventListener("change",e=>{const i=e.target.closest("[data-rb]");if(!i)return;const b=rec(m,true);b[i.dataset.rb]=i.value.trim();save();draw()});
    w.el.addEventListener("click",async e=>{const t=e.target;
      if(t.closest("[data-close]")){w.close();return}
      const ed=t.closest("[data-red]");if(ed){rec(m,true).ed=ed.dataset.red;save();draw();return}
      const fx=t.closest("[data-rfix]");if(fx){fx.disabled=true;try{toast(await fix(m,F[+fx.dataset.rfix]))}catch(err){toast(err.message)}setTimeout(draw,300);return}
      const o=t.closest("[data-rok]");if(o){const f=F[+o.dataset.rok];const note=await askText("Intended?",`${esc(f.msg)}<br><br>Add a short note on why (optional). It won't be raised again unless it changes.`,[],"e.g. DM-approved custom background");if(note===null)return;okIt(f,note);save();draw();return}
      if(t.closest("[data-rokall]")){const note=await askText("All intended?","Approve every feature listed as not mentioned. Add a note (optional).",[],"e.g. on the sheet under other names");if(note===null)return;open_(F).filter(f=>f.minor).forEach(f=>okIt(f,note));save();draw();return}
      const ad=t.closest("[data-radd]");if(ad){addFeats([F[+ad.dataset.radd].feat]);draw();return}
      if(t.closest("[data-raddall]")){addFeats(open_(F).filter(f=>f.minor&&f.feat).map(f=>f.feat));draw();return}
      const u=t.closest("[data-rundo]");if(u){const f=F[+u.dataset.rundo];delete rec(m,true).ok[f.key];save();draw()}});
    draw()}
  /* after an import or edit: a short heads-up when something new needs a look */
  const seen={};
  function after(m){if(!isDM()||!isPC(m))return;const fresh=!m.build;if(fresh)rec(m,true);count(m).then(n=>{const was=fresh?0:seen[m.id];seen[m.id]=n;if(was!=null&&n>was)toast(`Rules check: ${n} thing${n>1?"s":""} to look at for ${m.name} (⚙ on their sheet)`)})}
  function settingsHTML(){const L=(C.roster||[]).filter(m=>/^(Active|Inactive) PC$/.test(m.kind));
    return L.length?`<p class="hint">Compares each character with what their class, subclass, species and background give. Approved exceptions aren't raised again.</p><div class="rc-list">${L.map(m=>`<div class="rc-row"><span>${esc(m.name)}</span><span class="muted" data-rcn="${esc(m.id)}">…</span><button class="btn" data-rco="${esc(m.id)}">Open</button></div>`).join("")}</div>`:`<p class="muted">No player characters yet.</p>`}
  function bindSettings(el){const fill=()=>el.querySelectorAll("[data-rcn]").forEach(s=>{const m=C.roster.find(x=>x.id===s.dataset.rcn);if(m)count(m).then(n=>{s.textContent=n?`${n} to look at`:"all good ✓"})});
    el.addEventListener("click",e=>{const b=e.target.closest("[data-rco]");if(!b)return;const m=C.roster.find(x=>x.id===b.dataset.rco);if(m){open(m);const t=setInterval(()=>{if(!document.querySelector(".rc-modal")){clearInterval(t);fill()}},700)}});fill()}
  /* seed records for the current party on a DM device */
  function ensure(){if(!isDM())return;let n=0;(C.roster||[]).forEach(m=>{if(isPC(m)&&!m.build&&SEED[m.name]){m.build=rec(m);n++}});if(n)commit();
    (C.roster||[]).filter(isPC).forEach(m=>count(m).then(k=>{if(seen[m.id]==null)seen[m.id]=k}))}
  return {load,run,count,open,after,levelInfo,spellEntry,settingsHTML,bindSettings,ensure,_rec:rec,_open:async m=>open_(await run(m))}})();
