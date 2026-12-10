/* ================= CORE: helpers, campaign state, files, AI, print ================= */
const APP_ID="yggdrasil-guild-hall", SCHEMA=9;
const TIERS=["Iron","Bronze","Silver","Gold","Platinum"];
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const rnd=n=>Math.floor(Math.random()*n);
const pick=a=>a[rnd(a.length)];
function wpick(entries){const tot=entries.reduce((s,e)=>s+Math.max(0,e[1]),0);let r=Math.random()*tot;for(const [k,w] of entries){r-=Math.max(0,w);if(r<0)return k}return entries[entries.length-1][0]}
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
/* rules text (spells, features, conditions) → readable blocks: lead paragraph, "Label." sub-headings, bullet lists, bold dice */
function rulesHTML(t,o={}){const inl=s=>esc(String(s).replace(/([a-z])-(?=(?:with|and|which|or|that|such|either|including|whether)\s)/g,"$1 — ").replace(/(\s(?:either|with|and)\s[^.;\n]{2,60}?)-(?=[a-z])/g,"$1 — ")).replace(/\*\*\*(.+?)\*\*\*/g,"<b>$1</b>").replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/(^|[^*])\*([^*\n]+?)\*/g,"$1<i>$2</i>").replace(/\*/g,"")
    .replace(/\b(\d*d\d+(?:\s*[+−-]\s*\d+)?|DC \d+)\b/g,'<span class="rb-dice">$1</span>');
  const SPLIT=/\s(?=(?:Using a Higher-Level Spell Slot|Cantrip Upgrade|At Higher Levels)\.\s)/g;
  const lines=String(t||"").replace(SPLIT,"\n").split(/\n+/).map(x=>x.trim()).filter(Boolean);let out="",ul=[],first=true;
  const flush=()=>{if(ul.length){out+=`<ul class="rb-ul">${ul.map(x=>`<li>${inl(x)}</li>`).join("")}</ul>`;ul=[]}};
  /* markdown tables ("| a | b |" rows) and "#### Heading" lines, as written by the book import files */
  let tb=[];const flushT=()=>{if(!tb.length)return;const rows=tb.filter(r=>!/^\|?\s*:?-{3}/.test(r)).map(r=>r.replace(/^\||\|$/g,"").split("|").map(c=>c.trim()));
    out+=`<div class="rb-tw"><table class="rb-t">${rows.map((r,i)=>`<tr>${r.map(c=>i?`<td>${inl(c)}</td>`:`<th>${inl(c)}</th>`).join("")}</tr>`).join("")}</table></div>`;tb=[];first=false};
  /* group headings: a "**Name.**" label (two stars) in text that also has "***Sub.***" labels, e.g. the three Armor Models,
     each with its own features; the following sections sit inside the group until the next one */
  let sec=false,secList=false;const endS=()=>{if(sec){flush();out+="</div>";sec=false;secList=false}};
  const has3=lines.some(l=>/^\*\*\*[^*]/.test(l));let grp=false;const endG=()=>{endS();if(grp){flush();flushT();out+="</div>";grp=false}};
  for(const l of lines){if(/^\|.*\|$/.test(l)){flush();endS();tb.push(l);continue}flushT();
    const g=has3&&l.match(/^\*\*(?!\*)([^*:]{2,60}?)(?:\.\*\*|\*\*\.?)\s*(.*)$/);
    if(g&&(/\.\*\*/.test(l)||!g[2]||/^·/.test(g[2]))){flush();endG();out+=`<div class="rb-grp"><div class="rb-gh">${esc(g[1])}</div>${g[2]?`<p>${inl(g[2])}</p>`:""}`;grp=true;first=false;continue}
    const hd=l.match(/^#{3,4}\s+(.+)$/);if(hd){flush();endS();out+=`<div class="rb-h rb-hh">${esc(hd[1])}</div>`;first=false;continue}
    const b=l.match(/^(?:[-•*]\s+|\d+\.\s+(?=\D))(.*)$/);if(b&&!/^\*\*/.test(l)){ul.push(b[1]);if(sec)secList=true;continue}flush();
    const h=l.match(/^\*{2,3}([^*]{2,60}?)\.?\*{2,3}\.?\s*(.*)$/)||l.match(/^((?:Using a Higher-Level Spell Slot|Cantrip Upgrade|At Higher Levels))\.\s*(.*)$/);
    if(h){endS();out+=`<div class="rb-sec"><div class="rb-h">${esc(h[1].replace(/\.$/,""))}</div>${h[2]?`<p>${inl(h[2])}</p>`:""}`;sec=true;first=false;continue}
    if(sec&&!secList)endS();else if(sec)secList=false;
    out+=`<p${first&&!o.nolead?' class="rb-lead"':""}>${inl(l)}</p>`;first=false}
  flush();flushT();endG();endS();return out}
const cap=s=>String(s).charAt(0).toUpperCase()+String(s).slice(1);
const fmt=n=>Number(n||0).toLocaleString();
const uid=()=>Math.random().toString(36).slice(2,10);
const clone=o=>JSON.parse(JSON.stringify(o));
/* pickFresh: random pick that avoids recently used entries (memory saved in the campaign, so it spans sessions) */
function pickFresh(list,key,exclude){
  if(!list||!list.length)return undefined;
  const R=(C.recent=C.recent||{}),r=(R[key]=R[key]||[]),id=x=>typeof x==="string"?x:(x&&(x.name||x.arch))||JSON.stringify(x);
  const mem=Math.min(Math.floor(list.length*0.7),150);
  let pool=list.filter(x=>!r.includes(id(x))&&!(exclude&&exclude.has(id(x))));if(!pool.length)pool=list.filter(x=>!r.slice(-Math.ceil(mem/3)).includes(id(x)));if(!pool.length)pool=list;
  const v=pick(pool);r.push(id(v));while(r.length>mem)r.shift();return v}
/* mergeNew: add default content a customized table set is missing (keeps the DM's edits) */
function mergeNew(cur,def){
  if(Array.isArray(def)&&Array.isArray(cur)){const key=x=>typeof x==="string"?x:(x&&(x.id||x.name||x.arch))||JSON.stringify(x);const have=new Set(cur.map(key));def.forEach(x=>{if(!have.has(key(x)))cur.push(clone(x))});return cur}
  if(def&&typeof def==="object"&&cur&&typeof cur==="object"){Object.keys(def).forEach(k=>{if(!(k in cur))cur[k]=clone(def[k]);else if(typeof def[k]==="object")mergeNew(cur[k],def[k])});if("version" in def)cur.version=def.version;return cur}
  return cur}
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove("show"),2000)}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast("Copied")}catch(e){toast("Copy blocked: select and copy manually")}}
function lsGet(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
/* campaigns with map images outgrow localStorage (~5 MB): fall back to IndexedDB, flagged by ygh.store */
let persistT=null;function persist(){clearTimeout(persistT);persistT=setTimeout(persistNow,400)}
function persistNow(){clearTimeout(persistT);persistT=null;if(lsSet("ygh.campaign",C)){lsSet("ygh.store","ls");IDB.del("campaign").catch(()=>{});return}
  try{localStorage.removeItem("ygh.campaign")}catch(e){}lsSet("ygh.store","idb");IDB.set("campaign",JSON.stringify(C)).catch(()=>toast("This browser couldn't store the campaign: save to GitHub or a file"))}
const FRAMED=(()=>{try{return window.self!==window.top}catch(e){return true}})();

/* ---------- campaign state (the thing that gets saved to file) ---------- */
const DEFAULT_CP={name:"Contribution Points",short:"pts",
  stepJobs:{Iron:1.5,Bronze:2.5,Silver:4,Gold:5,Platinum:7},
  deeds:{Minor:0.5,Notable:1,Major:3,Legendary:8},
  councilBonus:50,failPct:0};
const DEFAULT_SETTINGS={cp:null,tierRank:0,partyLevel:3,partySize:4,
  mapping:{Iron:[3,5],Bronze:[6,8],Silver:[9,12],Gold:[13,16],Platinum:[17,20]},
  jobComp:30,hMin:6,hMax:8,feePct:25,offerCount:3,buildComp:10,revive:50};
function newCampaign(){return {app:APP_ID,schema:SCHEMA,savedAt:null,settings:clone(DEFAULT_SETTINGS),
  tables:{jobs:null,upgrades:null,prices:null,shops:null,npcs:null},jobs:[],shops:[],
  guild:{treasury:null,owned:{},addons:{},offers:[],uniques:[],cp:{pts:0,log:[]}},
  roster:[{id:"mordecai",name:"Mordecai",kind:"Founder",status:"In the hall",level:null,ancestry:"Changeling (currently Rat Folk)",player:"",role:"Guild founder",skills:[{s:"Guild Administration",g:"Expert"}],assign:"",notes:"Gruff, sarcastic, world-weary; care hidden under complaints. Skills are placeholders."}],
  expanded:{},recent:{},home:{items:[]},feedback:[],usage:{},monsters:[],encounters:[]}}
/* v3: "The Trunk" was renamed "The Roots" */
function renameTrunk(c){if(!c||(c.schema||1)>=3)return c;try{return JSON.parse(JSON.stringify(c).replace(/Trunk Guides/g,"Root Guides").replace(/Trunk ferry/g,"Roots ferry").replace(/the Trunk's/g,"the Roots'").replace(/([Tt])he Trunk/g,"$1he Roots"))}catch(e){return c}}
function normalize(c){c=renameTrunk(c);const n=newCampaign();const o=Object.assign(n,c||{});
  /* stray spaces around names break name links and look-ups ("Dante Oscura ") */
  if(Array.isArray(o.roster))o.roster.forEach(m=>{if(m&&typeof m.name==="string")m.name=m.name.trim().replace(/\s+/g," ")});
  o.settings=Object.assign(clone(DEFAULT_SETTINGS),o.settings||{});o.tables=Object.assign({jobs:null,upgrades:null,prices:null,shops:null,npcs:null,places:null},o.tables||{});o.shops=o.shops||[];o.maps=o.maps||[];o.worlds=o.worlds||[]; /* v7: worlds registry */ /* v6: maps shown in Player View */o.schema=SCHEMA;
  o.guild=Object.assign({treasury:null,owned:{},addons:{},offers:[],uniques:[]},o.guild||{});
  /* v5: guild standing (points toward the next rank) */
  o.guild.cp=Object.assign({pts:0,log:[]},o.guild.cp||{});const sc=o.settings.cp||{};o.settings.cp=Object.assign(clone(DEFAULT_CP),sc,{stepJobs:Object.assign(clone(DEFAULT_CP.stepJobs),sc.stepJobs||{}),deeds:Object.assign(clone(DEFAULT_CP.deeds),sc.deeds||{})});
  {const s=o.settings.cp.stepJobs;if(s.Iron===4&&s.Bronze===5&&s.Silver===6&&s.Gold===7&&s.Platinum===8)o.settings.cp.stepJobs=clone(DEFAULT_CP.stepJobs)} /* old v1 pacing → new default */
  o.jobs=o.jobs||[];o.roster=o.roster||[];o.expanded=o.expanded||{};o.recent=o.recent||{};
  /* v8: pinned Home page, DM feedback notes, per-device usage counts */
  o.home=Object.assign({items:[]},o.home||{});o.feedback=o.feedback||[];o.usage=o.usage||{};
  /* v9: bestiary (own monsters) + encounters */
  o.monsters=o.monsters||[];o.monsterImg=o.monsterImg||{};o.encounters=o.encounters||[];return o}
let C=normalize(lsGet("ygh.campaign",null));
let S=C.settings;
let UI=Object.assign({tab:"jobs",tableMode:false,jobView:"dm",shopView:"dm",shopCat:"All",model:"claude-sonnet-5-5",print:{notices:true,ledger:true,full:false,offers:true,cards:true,roster:false,shops:true,npcs:false,council:false}},lsGet("ygh.ui",{}));
let dirty=lsGet("ygh.dirty",false);
function saveUI(){lsSet("ygh.ui",UI)}
/* undo: snapshots of C before each commit (session only) */
const UNDO=[],BIGS=new Map(),BIGL=[];
const snap=()=>JSON.stringify(C,(k,v)=>{if(typeof v!=="string"||v.length<20000)return v;let i=BIGS.get(v);if(i==null){i=BIGL.length;BIGL.push(v);BIGS.set(v,i)}return "\u0000big:"+i});
const unsnap=s=>JSON.parse(s,(k,v)=>typeof v==="string"&&v.startsWith("\u0000big:")?BIGL[+v.slice(5)]:v);
let lastSnap=snap();
function commit(){if(typeof Sync!=="undefined")Sync.imagesSoon();if(!commit.open){commit.open=true;UNDO.push(lastSnap);if(UNDO.length>40)UNDO.shift();setTimeout(()=>{commit.open=false;lastSnap=snap()},0)}persist();if(!dirty)lsSet("ygh.dirtyAt",Date.now());dirty=true;lsSet("ygh.dirty",true);banner();undoBtn()}
function undoBtn(){const b=$("#undoBtn");if(b)b.disabled=!UNDO.length}
function undo(){if(!UNDO.length){toast("Nothing to undo");return}const s=UNDO.pop();C=normalize(unsnap(s));S=C.settings;lastSnap=s;persist();dirty=true;lsSet("ygh.dirty",true);banner();undoBtn();App.reloadAll();toast("Undone")}
function replaceCampaign(c,reason){backup(reason||"Before loading a file");C=normalize(c);S=C.settings;persist();UNDO.length=0;BIGS.clear();BIGL.length=0;lastSnap=snap();undoBtn();App.reloadAll()}

/* tiers */
const tierOf=r=>Math.floor(r/3);
const subOf=r=>3-(r%3);
const rankName=r=>`${TIERS[tierOf(r)]} ${subOf(r)}`;
function recLevel(r){const [a,b]=S.mapping[TIERS[tierOf(r)]];return Math.round(a+(b-a)*(r%3)/2)}
function tierMidLevel(t){const [a,b]=S.mapping[TIERS[t]]||[3,5];return Math.max(1,Math.min(20,Math.round((a+b)/2)))}

/* ---------- files ---------- */
let downloads=null;
async function saveFile(filename,data,mime){
  if(FRAMED){
    if(!downloads){copyText(data);toast("Download isn't available here, so the file contents were copied instead");return false}
    try{await downloads.save({filename,data});return true}catch(e){toast("Download declined or failed");return false}
  }
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type:mime||"application/json"}));a.download=filename;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);return true;
}
function stamp(){const d=new Date(),p=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`}
/* IndexedDB: linked file handle + rolling backups (this browser only) */
const IDB=(()=>{let dbp;const db=()=>dbp||(dbp=new Promise((res,rej)=>{const r=indexedDB.open("ygh",1);
    r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore("kv");d.createObjectStore("backups",{keyPath:"t"})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
  const tx=async(st,mode,fn)=>{const d=await db();return new Promise((res,rej)=>{const t=d.transaction(st,mode),r=fn(t.objectStore(st));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error)})};
  return {get:k=>tx("kv","readonly",s=>s.get(k)),set:(k,v)=>tx("kv","readwrite",s=>s.put(v,k)),del:k=>tx("kv","readwrite",s=>s.delete(k)),
    list:()=>tx("backups","readonly",s=>s.getAll()),keys:()=>tx("backups","readonly",s=>s.getAllKeys()),put:b=>tx("backups","readwrite",s=>s.put(b)),drop:t=>tx("backups","readwrite",s=>s.delete(t))}})();
const BACKUP_KEEP=25;
const qhash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return s.length+":"+(h>>>0)};
async function backupData(b){return b.data!=null?b.data:await IDB.get("bk:"+b.t)}
async function backup(reason){if(!isDM())return;try{const data=JSON.stringify(C),h=qhash(data),p=C.roster.filter(m=>m.kind!=="NPC").length,n=C.roster.length-p,
    summary=`${C.jobs.length} jobs · ${p} members · ${n} NPCs · ${C.shops.length} shops · treasury ${C.guild.treasury==null?"—":fmt(C.guild.treasury)+" gp"}`;
  if(lsGet("ygh.backupHash",null)===h)return;const t=Date.now();
  await IDB.set("bk:"+t,data);await IDB.put({t,reason,summary,h});lsSet("ygh.backupHash",h);
  const K=(await IDB.keys()).sort((a,b)=>a-b);for(const k of K.slice(0,Math.max(0,K.length-BACKUP_KEEP))){await IDB.drop(k);await IDB.del("bk:"+k)}}catch(e){}}
let backupAt=lsGet("ygh.backupAt",0);
setInterval(()=>{if(dirty&&Date.now()-backupAt>5*60e3){backupAt=Date.now();lsSet("ygh.backupAt",backupAt);backup("Auto (every 5 min of changes)")}},60e3);
/* linked campaign file (Chrome / Edge): pick once, then Save overwrites it */
const FS_OK=!FRAMED&&!!window.showSaveFilePicker;
let fileHandle=null;
const FILE_TYPES=[{description:"Guild Hall campaign",accept:{"application/json":[".json"]}}];
async function linkHandle(h){fileHandle=h;try{await IDB.set("fileHandle",h)}catch(e){}banner()}
async function unlinkFile(){fileHandle=null;try{await IDB.del("fileHandle")}catch(e){}banner();App.render();toast("Unlinked: Save will ask where to save next time")}
async function writeHandle(h,text){if((await h.queryPermission({mode:"readwrite"}))!=="granted"&&(await h.requestPermission({mode:"readwrite"}))!=="granted")throw new Error("permission");
  const w=await h.createWritable();await w.write(text);await w.close()}
function markSaved(msg){Alerts.clear("save");Alerts.clear("stale");dirty=false;lsSet("ygh.dirty",false);persist();banner();toast(msg);backup("Saved to file");if(typeof App!=="undefined")App.render()}
/* show that a save is in progress (GitHub saves can take a while) and ignore repeat presses meanwhile */
let saving=false;
function savingUI(on,ok=true){saving=on;if(on)Progress.set(0.02,"Saving to GitHub…");else if(Progress.active())Progress.done(ok,"Saved to GitHub");document.body.classList.toggle("saving",on);["#saveCamp","#bannerSave"].forEach(q=>{const b=$(q);if(b)b.disabled=on});if(on&&typeof Sync!=="undefined")Sync.setStatus("Saving to GitHub…");banner()}
async function saveCampaign(asNew){
  if(!isDM())return;
  if(saving){toast("Still saving…");return}
  C.savedAt=new Date().toISOString();if(typeof Usage!=="undefined")Usage.merge();
  if(Sync.canPush()&&asNew!==true&&asNew!=="file"){let ok=false,err=null;savingUI(true);try{ok=await Sync.push()}catch(e){err=e}finally{savingUI(false,!err&&ok)}if(!err){if(ok)markSaved("Saved to GitHub");return}{const e=err;Sync.setStatus("GitHub save failed");Alerts.set("save",`Couldn't save to GitHub: ${e.message}. Your changes are safe in this browser; try again in a moment.`);if(await ask("Could not save to GitHub",esc(e.message)+". Your changes are still safe in this browser. Settings → GitHub saves → <b>Check my token</b> shows the cause.",["Save a file instead","Cancel"])!==0)return}}
  const text=JSON.stringify(C,null,1);
  if(FS_OK){
    try{if(fileHandle&&!asNew){await writeHandle(fileHandle,text);markSaved(`Saved to ${fileHandle.name}`);return}}
    catch(e){toast(`Couldn't write ${fileHandle.name}; choose where to save`)}
    try{const h=await showSaveFilePicker({suggestedName:"yggdrasil-campaign.json",types:FILE_TYPES});await writeHandle(h,text);await linkHandle(h);markSaved(`Saved to ${h.name}. Ctrl+S updates this file from now on`)}
    catch(e){if(e.name!=="AbortError"){toast("Save failed: "+e.message);Alerts.set("save","Couldn't save the campaign file: "+e.message)}}
    return}
  const ok=await saveFile(`yggdrasil-campaign-${stamp()}.json`,text);
  if(ok)markSaved("Campaign saved to file");
}
async function openCampaign(){
  if(!FS_OK){$("#fileIn").click();return}
  try{const [h]=await showOpenFilePicker({types:FILE_TYPES});const d=JSON.parse(await (await h.getFile()).text());
    importData(d);if(d&&d.app===APP_ID){await linkHandle(h);toast(`Loaded ${h.name}. Save updates this file`)}}
  catch(e){if(e.name!=="AbortError")toast(e instanceof SyntaxError?"That file isn't valid JSON":"Couldn't open: "+e.message)}}
(async()=>{if(FS_OK)try{fileHandle=(await IDB.get("fileHandle"))||null;banner()}catch(e){}})();
function loadCampaignFile(file){
  const r=new FileReader();
  r.onload=()=>{try{importData(JSON.parse(r.result))}catch(e){toast("That file isn't valid JSON")}};
  r.readAsText(file);
}
function importData(d){
  if(d&&d.app===APP_ID){if(fileHandle){fileHandle=null;IDB.del("fileHandle").catch(()=>{})}replaceCampaign(d);dirty=false;lsSet("ygh.dirty",false);banner();toast("Campaign loaded");return}
  if(d&&d.source==="job-board"){ // export from the old standalone Job Board
    const have=new Set(C.jobs.map(h=>h.id));(d.hooks||[]).forEach(h=>{if(!have.has(h.id))C.jobs.push(h)});
    if(d.settings){["tierRank","partyLevel","partySize","mapping","hMin","hMax"].forEach(k=>{if(d.settings[k]!=null)S[k]=d.settings[k]});if(d.settings.compChance!=null)S.jobComp=d.settings.compChance}
    if(d.tables&&JSON.stringify(d.tables)!==JSON.stringify(DEFAULT_JOB_TABLES))C.tables.jobs=d.tables;
    commit();App.reloadAll();toast(`Imported ${(d.hooks||[]).length} Job Board hooks`);return}
  if(d&&(d.guild||d.roster)){ // export from the old Upgrade Chart
    if(d.guild)C.guild=Object.assign(C.guild,d.guild);
    if(Array.isArray(d.roster)){const ids=new Set(C.roster.map(m=>m.id));d.roster.forEach(m=>{if(!ids.has(m.id))C.roster.push(m)})}
    commit();App.reloadAll();toast("Imported Upgrade Chart data");return}
  toast("Didn't recognize that file");
}
/* ---- progress bar for GitHub saves and picture uploads: a thin bar under the header with step, percent, elapsed time and a rough time left ---- */
const Progress=(()=>{let t0=0,f=0,label="",tick=null,hideT=null;
  function el(){let b=$("#progBar");if(!b){b=document.createElement("div");b.id="progBar";b.className="progbar";b.hidden=true;b.innerHTML="<i></i><span></span>";$(".topbar")?.appendChild(b)}return b}
  const secs=ms=>{const s=Math.round(ms/1000);return s<60?`${s} s`:`${Math.floor(s/60)} min ${s%60} s`};
  function draw(){const b=el(),el2=Date.now()-t0,pct=Math.round(f*100);b.querySelector("i").style.width=pct+"%";
    const left=f>0.15&&f<1&&el2>3000?` · about ${secs(el2*(1-f)/f)} left`:"";b.querySelector("span").textContent=`${label} · ${pct}% · ${secs(el2)}${left}`}
  function set(fr,lab){clearTimeout(hideT);if(!tick){t0=Date.now();tick=setInterval(draw,1000)}f=Math.max(0,Math.min(1,fr));if(lab)label=lab;const b=el();b.hidden=false;b.classList.remove("fail");draw();banner()}
  function done(ok=true,msg="Done"){if(!tick)return;clearInterval(tick);tick=null;const b=el();if(ok){f=1;label=msg;draw()}else{b.classList.add("fail");b.querySelector("span").textContent=`${label} · stopped`}
    hideT=setTimeout(()=>{b.hidden=true;banner()},ok?1500:4000);banner()}
  return {set,done,active:()=>!!tick,pct:()=>Math.round(f*100)}})();
/* ---- problems the DM must notice (failed saves, GitHub unreachable, long-unsaved work).
   Shown as a red banner; Minimize hides it until a *different* problem appears, and the header keeps a red ⚠ until it's fixed. ---- */
const Alerts=(()=>{const L={};let min=new Set(lsGet("ygh.alertMin",[]));
  const keyOf=(k,m)=>k+"|"+m.replace(/\d+/g,"#");
  function set(k,msg,act){if(L[k]&&L[k].msg===msg)return;L[k]={msg,act,t:Date.now()};banner()}
  function clear(k){if(!L[k])return;delete L[k];banner()}
  function top(){return Object.entries(L).sort((a,b)=>b[1].t-a[1].t)[0]}
  function minimize(){Object.entries(L).forEach(([k,v])=>min.add(keyOf(k,v.msg)));lsSet("ygh.alertMin",[...min].slice(-30));banner()}
  function expand(){min=new Set();lsSet("ygh.alertMin",[]);banner()}
  const open=()=>Object.entries(L).filter(([k,v])=>!min.has(keyOf(k,v.msg)));
  return {set,clear,top,minimize,expand,open,any:()=>!!top()}})();
setInterval(()=>{if(!isDM())return;const at=lsGet("ygh.dirtyAt",0);if(dirty&&at&&Date.now()-at>30*60e3)Alerts.set("stale",`You have changes from over ${Math.floor((Date.now()-at)/60e3/10)*10} minutes ago that aren't saved yet.`,"save");else Alerts.clear("stale")},60e3);
function banner(){
  const b=$("#banner");if(!b)return;const dm=typeof isDM==="function"&&isDM();
  const o=dm?Alerts.open():[],t=dm&&Alerts.top();
  b.classList.toggle("show",!!o.length);b.classList.add("err");
  if(o.length){const [k,v]=o.sort((x,y)=>y[1].t-x[1].t)[0];$("#bannerText").textContent="⚠ "+v.msg+(o.length>1?` (+${o.length-1} more)`:"");
    const a=$("#bannerAct");a.textContent=v.act==="sync"?"Check again":"Save now";a.dataset.act=v.act||"save"}
  const st=$("#saveState");if(st){const off=typeof Sync!=="undefined"&&/Offline|Can't reach/.test(Sync.status()||"");
    const [cls,lbl,tip]=!dm?["","",""]:t?["bad","⚠ "+(t[0]==="stale"?"Not saved":t[0]==="sync"?(off?"Offline":"GitHub"):t[0]==="img"?"Pictures":"Not saved"),t[1].msg+" (click for details)"]:
      saving||Progress.active()?["busy",`Saving ${Progress.pct()}%`,"Saving now (see the bar under the header)"]:dirty?["warn","Unsaved","You have changes that aren't saved yet. Ctrl+S saves them."]:["ok","Saved ✓",C.savedAt?`Last saved ${new Date(C.savedAt).toLocaleString()}`:"Saved"];
    st.className="btn ghost hb state "+cls;st.querySelector(".st-lbl").textContent=lbl;st.title=tip;st.hidden=!dm}
  const s=$("#saveCamp");if(s)s.title=fileHandle?`Save to ${fileHandle.name} (Ctrl+S)`:"Save Campaign (Ctrl+S)";
}
document.addEventListener("click",e=>$$("details.more[open]").forEach(d=>{if(!d.contains(e.target))d.open=false}));
/* ⋯ menus open to the left of their button; flip them when that would run off the screen (e.g. a ⋯ that wrapped to the start of a row) */
document.addEventListener("toggle",e=>{const d=e.target;if(!d.matches||!d.matches("details.more")||!d.open)return;const m=d.querySelector(".menu");if(!m)return;m.classList.remove("flip");const r=m.getBoundingClientRect();if(r.left<4)m.classList.add("flip")},true);
window.addEventListener("keydown",e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||!isDM())return;const k=e.key.toLowerCase();
  if(k==="s"){e.preventDefault();saveCampaign()}
  else if(k==="z"&&!e.shiftKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||"")){e.preventDefault();undo()}});
["pagehide","visibilitychange"].forEach(ev=>window.addEventListener(ev,()=>{if(persistT&&(ev==="pagehide"||document.hidden))persistNow()}));
window.addEventListener("beforeunload",e=>{if(persistT)persistNow();if(dirty&&!FRAMED){e.preventDefault();e.returnValue=""}});

/* ---------- AI: Claude-in-artifact, API key, or copy/paste ---------- */
const AI={
  sample:null,
  key(){return lsGet("ygh.apikey","")},
  mode(){return this.sample?"claude":this.key()?"api":"none"},
  label(){return {claude:"Claude: built in",api:"Claude: API key",none:"Claude: copy/paste"}[this.mode()]},
  parse(text){let t=String(text).trim().replace(/^```(?:json)?\s*/i,"").replace(/```\s*$/,"");const a=t.search(/[\[{]/),b=a>=0?t.lastIndexOf(t[a]==="["?"]":"}"):-1;if(a<0||b<a)throw new Error("No JSON found");return JSON.parse(t.slice(a,b+1))},
  async json(prompt,pdfBase64){
    if(this.sample&&!pdfBase64)return await this.sample.json(prompt,{modelTier:"default"});
    const key=this.key(); if(!key){const e=new Error("no-ai");e.noai=true;throw e}
    const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
      body:JSON.stringify({model:UI.model||"claude-sonnet-5-5",max_tokens:4000,system:"You write prep material for a D&D 5e campaign. Reply with only valid JSON, no prose or code fences.",messages:[{role:"user",content:pdfBase64?[{type:"document",source:{type:"base64",media_type:"application/pdf",data:pdfBase64}},{type:"text",text:prompt}]:prompt}]})});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data?.error?.message||`API error ${res.status}`);
    return this.parse((data.content||[]).filter(b=>b.type==="text").map(b=>b.text).join(""));
  }
};
/* run(): try AI; on no AI or failure, apply the fallback and keep the prompt so the DM can copy/paste it */
async function aiRun({prompt,fallback,apply,btn}){
  if(btn){btn.innerHTML='<span class="spin">✦</span> Writing…';btn.disabled=true}
  try{const r=await AI.json(prompt);apply(Object.assign({ai:true},r))}
  catch(e){apply(Object.assign(fallback,{prompt,note:e.noai?"Basic card from the tables. Copy the Claude prompt, run it in Claude, and paste the result to upgrade it.":`Claude couldn't write this one (${e.message}). Basic card filled in; you can copy the prompt and paste a result.`}))}
}
/* Suggest edits: plain-language request -> Claude revises something, keeping its shape.
   aiEditModal({title,sub,placeholder,prompt:req=>string,apply:(result,req)=>void}); editPrompt(what,data,context,req); mergeShape(old,new) */
function mergeShape(o,n){if(n===undefined||n===null)return o;
  if(Array.isArray(o))return Array.isArray(n)?n.map(x=>o.length&&o[0]&&typeof o[0]==="object"&&x&&typeof x==="object"?mergeShape(Object.fromEntries(Object.keys(o[0]).map(k=>[k,typeof o[0][k]==="number"?0:Array.isArray(o[0][k])?[]:""])),x):x):o;
  if(o&&typeof o==="object"){const r={};Object.keys(o).forEach(k=>r[k]=k in n?mergeShape(o[k],n[k]):o[k]);return r}
  if(typeof o==="number")return isFinite(+n)?+n:o;
  return typeof n==="object"?o:String(n)}
function editPrompt(what,data,context,req){return `You are helping a DM revise ${what} for a D&D 5e (2024 rules preferred) guild campaign set around one universal World Tree (Yggdrasil) whose city sits at its base; branches lead to worlds of every genre. Tone: whimsical and strange with a hopeful heart.
${context?context+"\n":""}
CURRENT ${what.toUpperCase()} (JSON):
${JSON.stringify(data,null,1)}

THE DM'S REQUESTED CHANGES:
${req}

Apply the requested changes and keep everything else as close to the current version as possible, while keeping the whole thing consistent with the change. Use real official D&D names for items, spells and monsters.
Return ONLY JSON: {"data": the revised version with exactly the same keys and shape as CURRENT (lists may change length), "changes": one short sentence describing what you changed}`}
function aiEditModal({title,sub,placeholder,prompt,apply}){
  const m=modal(`<h2>Suggest edits</h2><p class="muted">${esc(title)}. ${esc(sub||"Describe what to change in plain words; Claude rewrites it and keeps the rest.")}</p>
    <textarea class="ae-req" rows="4" style="width:100%" placeholder="${esc(placeholder||"")}"></textarea>
    <div class="actions"><button class="btn primary" data-a="go">${AI.mode()==="none"?"Make Claude prompt":"✦ Rewrite with Claude"}</button><button class="btn" data-a="x">Cancel</button></div><div class="ae-fb"></div>`);
  const ta=m.el.querySelector(".ae-req"),go=m.el.querySelector('[data-a="go"]'),fb=m.el.querySelector(".ae-fb");setTimeout(()=>ta.focus(),40);
  m.el.querySelector('[data-a="x"]').onclick=m.close;
  const done=r=>{const req=ta.value.trim();m.close();apply(r,req);toast((r.changes?r.changes+" · ":"Updated · ")+"Ctrl+Z to undo")};
  const manual=(pr,msg)=>{fb.innerHTML=`<p class="muted">${esc(msg)}</p><div class="actions"><button class="btn small">Copy Claude prompt</button></div>`;fb.querySelector("button").onclick=()=>copyText(pr);
    fb.appendChild(pasteBox(done));go.disabled=false;go.textContent="✦ Try again"};
  go.onclick=async()=>{const req=ta.value.trim();if(!req){ta.focus();return}const pr=prompt(req);
    if(AI.mode()==="none"){manual(pr,"No Claude connection: copy the prompt into Claude, then paste its reply here.");return}
    go.disabled=true;go.innerHTML='<span class="spin">✦</span> Rewriting…';
    try{done(await AI.json(pr))}catch(e){manual(pr,`Claude couldn't do this one (${e.message}). You can copy the prompt and paste a result.`)}};
  ta.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))go.click()});
  return m}
/* small paste box used by cards; calls onApply(obj) */
function pasteBox(onApply){
  const d=document.createElement("div");d.className="paste";
  d.innerHTML=`<textarea placeholder="Paste Claude's JSON reply here"></textarea><div class="actions"><button class="btn small primary">Apply</button><button class="btn small">Cancel</button></div>`;
  const [ok,cancel]=d.querySelectorAll("button");
  ok.onclick=()=>{try{onApply(Object.assign({ai:true},AI.parse(d.querySelector("textarea").value)))}catch(e){toast("Couldn't read that: "+e.message)}};
  cancel.onclick=()=>d.remove();
  return d;
}
function aiButtons(x,onApply){ // returns element with Copy prompt / Paste result when x has a prompt
  const w=document.createElement("span");if(!x||!x.prompt)return w;
  w.innerHTML=`<button class="btn small">Copy Claude prompt</button> <button class="btn small">Paste result</button>`;
  const [cp,ps]=w.querySelectorAll("button");
  cp.onclick=()=>copyText(x.prompt);
  ps.onclick=()=>{const card=w.closest(".card");if(card.querySelector(".paste"))return;card.appendChild(pasteBox(onApply))};
  return w;
}

/* ---------- printing ---------- */
const FONT_LINK=`<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Crimson+Pro:ital,wght@0,400;0,600;1,400&family=IM+Fell+English:ital@0;1&family=IM+Fell+English+SC&display=swap" rel="stylesheet">`;
async function printHTML(title,body,css){
  if(FRAMED){ // sandboxed (artifact): browser print is blocked, so hand over a print-ready file
    const doc=`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${FONT_LINK}<style>body{margin:18px;background:#fff}@page{margin:12mm}${css}</style></head><body>${body}<script>window.onload=()=>setTimeout(()=>print(),600)<\/script></body></html>`;
    if(await saveFile(title.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".html",doc,"text/html"))toast("Saved a printable page: open it to print");
    return;
  }
  const pa=$("#printArea");pa.innerHTML=`<style>${css}</style>${body}`;
  document.body.classList.add("printing");
  const done=()=>{document.body.classList.remove("printing");pa.innerHTML="";window.removeEventListener("afterprint",done)};
  window.addEventListener("afterprint",done);
  setTimeout(()=>{window.print();setTimeout(done,1500)},150);
}
