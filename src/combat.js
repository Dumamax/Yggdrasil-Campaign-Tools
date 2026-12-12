/* ===== COMBAT: the player combat sheet (HP, mana, concentration, conditions, spells) + the DM's live Party status =====
   Mana = the DMG "Spell Points" variant: cost by spell level, max by caster level, spells of 6th level+ once each per long rest.
   Spell lists live on the PC: m.pc.spells = [{id:"s24:bless"} | {id:"c:<uid>",name,lvl,time,range,dur,conc,rit,desc}], m.pc.spellsAt (ms).
   m.pc.mana = max-mana override (blank = worked out from the class in m.ancestry and the level).
   Free rules text: data/srd-spells.json (SRD 5.2 + 5.1 spells, 2024 conditions; built by tools/srd-spells.py), cached in IDB kv "spells:1".
   Table state goes through Firebase (Live.put/sub), never into C:
     live/<KEY>/pc/<id>       = {hp,tmp,mxa,mp,conc,cond[],ds[s,f],big[],chk,at}   anyone can write (players aren't signed in); mxa = temporary max-HP change (Aid etc.; long rest clears)
     live/<KEY>/pcspells/<id> = {ver:2,list,res,inv[{id,n,q}],coins{cp,sp,ep,gp,pp},at}  the sheet edited at the table; DM devices adopt newer ones into C (m.pc.spells/res/inv/coins)
   Every write is also kept in localStorage (ygh.combat), so the sheet still works on one device if the live table is down. */
const Combat=(()=>{
  const COST=[0,2,3,5,6,7,9,10,11,13];
  const PTS=[0,4,6,14,17,27,32,38,44,57,64,73,73,83,83,94,94,107,114,123,133];
  const MAXLV=[0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,9,9];
  const ORD=["Cantrips","1st","2nd","3rd","4th","5th","6th","7th","8th","9th"];
  const SRC=["../data/srd-spells.json","https://raw.githubusercontent.com/Dumamax/Yggdrasil-Campaign-Tools/main/data/srd-spells.json"];
  const OTHER=["Hidden","Raging","Dodging","Hasted","Blessed","Inspired","Flying","Hexed","Marked","Slowed","Bardic Inspiration","Heavily obscured"];
  const CONDS=["Blinded","Charmed","Deafened","Exhaustion","Frightened","Grappled","Incapacitated","Invisible","Paralyzed","Petrified","Poisoned","Prone","Restrained","Stunned","Unconscious"];
  let SP=null,SPI={},CO={},LIC="",loading=null,live={},liveSp={},denied=false,subbed=false;
  const hosts=new Set();
  const local=lsGet("ygh.combat",{});const localSp=lsGet("ygh.combatSpells",{});
  const P=m=>m.pc||{};
  const byId=id=>C.roster.find(m=>m.id===id);
  const arr=x=>Array.isArray(x)?x:x&&typeof x==="object"?Object.values(x):[]; // Firebase can hand arrays back as objects

  /* ---------- rules data ---------- */
  function load(){if(SP)return Promise.resolve(SP);if(loading)return loading;
    loading=(async()=>{let txt=null;try{txt=await IDB.get("spells:1")}catch(e){}
      if(!txt)for(const u of SRC){try{const r=await fetch(u,{cache:"no-cache"});if(r.ok){txt=await r.text();break}}catch(e){}}
      if(!txt)throw new Error("Couldn't load the spell list (are you offline?)");
      const d=JSON.parse(txt);try{IDB.set("spells:1",txt)}catch(e){}
      SP=d.spells;tagArt(SP);LIC=d.license;SPI={};SP.forEach(s=>SPI[s.id]=s);bookSpells(BKS);CO={};(d.conditions||[]).forEach(c=>CO[c.name]=c.desc);refresh();return SP})().catch(e=>{loading=null;throw e});
    return loading}
  /* The SRD has no Artificer, so no SRD spell is tagged with it: add the tag to the Artificer cantrips and level 1 spells
     (Eberron: Forge of the Artificer list) so Prepare spells and + Add offer them. Tasha's-only spells (Absorb Elements,
     Catapult, Snare, Tasha's Caustic Brew, Booming Blade…) aren't in the SRD: add them per character as custom spells.
     TODO: level 2+ Artificer spells once the book list is checked. */
  const ART_SPELLS=new Set(["acid splash","dancing lights","elementalism","fire bolt","guidance","light","mage hand","mending","message","poison spray","prestidigitation","ray of frost","resistance","shocking grasp","spare the dying","thorn whip","thunderclap","true strike",
    "alarm","cure wounds","detect magic","disguise self","expeditious retreat","faerie fire","false life","feather fall","grease","identify","jump","longstrider","purify food and drink","sanctuary"]);
  function tagArt(L){(L||[]).forEach(s=>{if(ART_SPELLS.has(String(s.name).toLowerCase())&&!(s.cls||[]).includes("Artificer"))s.cls=[...(s.cls||[]),"Artificer"]})}
  /* spells loaded from the DM's books (Book): id "b:<entry id>", shown and searchable like SRD ones, unless an SRD spell of the same name and edition exists */
  let BKS=[];function bookSpells(L){BKS=L||[];if(!SP)return;SP=SP.filter(s=>!String(s.id).startsWith("b:"));const have=new Set(SP.map(s=>s.src+"|"+s.name.toLowerCase()));
    BKS.forEach(s=>{if(!have.has(s.src+"|"+s.name.toLowerCase()))SP.push(s)});SPI={};SP.forEach(s=>SPI[s.id]=s)}
  const spellOf=e=>!e?null:/^s(24|14):/.test(e.id)?SPI[e.id]||null:/^b:/.test(e.id)?SPI[e.id]||{id:e.id,name:e.name||String(e.id).split("|")[3]||"Book spell",lvl:e.lvl??1,desc:"(This spell's text comes from the DM's book: unlock book text in ⚙ to read it.)",src:"book"}:e;
  const md=t=>esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/\*\*/g,"").replace(/\n/g,"<br>");

  /* ---------- mana ---------- */
  function casterLevel(m){const t=String(m.ancestry||""),L=+m.level||1;
    if(/\b(bard|cleric|druid|sorcerer|wizard)\b/i.test(t))return L;
    if(/\b(artificer|paladin|ranger)\b/i.test(t))return Math.ceil(L/2);
    if(/eldritch knight|arcane trickster/i.test(t))return Math.floor(L/3);return 0}
  const manaMax=m=>{const o=P(m).mana;return o!=null&&o!==""?+o:PTS[Math.min(20,casterLevel(m))]||0};
  const maxLv=m=>{const cl=casterLevel(m);return cl?MAXLV[Math.min(20,cl)]:manaMax(m)?9:0};
  const cost=l=>COST[l]||0;

  /* ---------- state ---------- */
  const conBonus=m=>{const s=P(m).stats?.con,mod=Math.floor(((s==null||s===""?10:+s)-10)/2);return mod+((P(m).saves||[]).includes("con")?2+Math.floor(((+m.level||1)-1)/4):0)};
  function st(m){const a=live[m.id],b=local[m.id],s=(a&&(!b||Live.up()&&!denied||a.at>=b.at))?a:b||{};const mxa=+s.mxa||0,mx=Math.max(0,(+P(m).hp||0)+mxa);
    return {hp:s.hp??mx,tmp:s.tmp||0,mxa,mp:s.mp??manaMax(m),conc:s.conc||null,cond:arr(s.cond),ds:s.ds?arr(s.ds):[0,0],big:arr(s.big),used:s.used&&typeof s.used==="object"?s.used:{},rused:s.rused&&typeof s.rused==="object"?s.rused:{},chk:s.chk||null,rx:s.rx||null,at:s.at||0}}
  /* maximum HP right now (sheet max + any temporary change) */
  const maxOf=(m,s)=>Math.max(0,(+P(m).hp||0)+((s||st(m)).mxa||0));
  function save(m,patch){const s=Object.assign(st(m),patch,{at:Date.now()});local[m.id]=s;lsSet("ygh.combat",local);
    Live.put(`pc/${m.id}`,s).then(()=>{denied=false}).catch(()=>{denied=true;refresh()});refresh()}
  /* the sheet = spell list + resource trackers; the newest of the campaign copy, the live table and this device wins */
  /* ver:2 copies hold every key, so a missing one means empty (Firebase drops empty lists); older copies only count for the keys they have */
  const newest=(m,k)=>{const c={ver:2,list:P(m).spells||[],res:P(m).res||[],inv:P(m).inv||[],coins:P(m).coins||{},notes:P(m).notes||"",hide:P(m).resHide||[],acts:P(m).acts||{},at:P(m).spellsAt||0};return [c,liveSp[m.id],localSp[m.id]].filter(x=>x&&(x[k]||x.ver>=2)).sort((x,y)=>(y.at||0)-(x.at||0))[0]};
  function spells(m){return arr(newest(m,"list")?.list)}
  function resList(m){return arr(newest(m,"res")?.res)}
  function invList(m){return arr(newest(m,"inv")?.inv)}
  function coinsOf(m){const c=newest(m,"coins")?.coins||{};return Object.fromEntries(COINS.map(k=>[k,Math.max(0,Math.floor(+c[k]||0))]))}
  const notesOf=m=>String(newest(m,"notes")?.notes||"");
  const hideOf=m=>arr(newest(m,"hide")?.hide).map(x=>String(x).toLowerCase()); /* resource suggestions the player waved off */
  /* combat-screen choices: move = [{n,g}] (a feature put in action/bonus/reaction/hide), add = [{id,n,g,d}] (own entries) */
  const actsOf=m=>{const a=newest(m,"acts")?.acts||{};return Object.assign({move:arr(a.move),add:arr(a.add),ed:a.ed==="2014"?"2014":"2024"},a.ch&&typeof a.ch==="object"?{ch:a.ch}:{})};   /* ch = class choices (choices.js) */
  /* rules edition for this character (default 2024); swapEd moves SRD spells to the other edition's version where one exists */
  const edOf=m=>actsOf(m).ed;
  async function swapEd(m,ed){await load();const pre=ed==="2014"?"s14:":"s24:";let n=0;
    const L=spells(m).map(e=>{if(!/^s(14|24):/.test(e.id)||e.id.startsWith(pre))return e;const sp=spellOf(e);const alt=sp&&SP.find(x=>x.id.startsWith(pre)&&x.name.toLowerCase()===sp.name.toLowerCase());if(!alt)return e;n++;return Object.assign({},e,{id:alt.id})});
    if(n)setSpells(m,L);return n}
  const spellEd=m=>{const L=spells(m).filter(e=>/^s(14|24):/.test(e.id));return {s14:L.filter(e=>e.id.startsWith("s14:")).length,s24:L.filter(e=>e.id.startsWith("s24:")).length}};
  /* a player's own sheet edits ride along as edit = {at, level, pc:{…}, skills:[…]}: the newest one wins (by edit.at) */
  const editOf=m=>[liveSp[m.id],localSp[m.id]].map(x=>x&&x.edit).filter(Boolean).sort((a,b)=>(b.at||0)-(a.at||0))[0]||null;
  function setSheet(m,patch){const at=Date.now(),v={ver:2,list:patch.list||spells(m),res:patch.res||resList(m),inv:patch.inv||invList(m),coins:patch.coins||coinsOf(m),notes:patch.notes!=null?patch.notes:notesOf(m),hide:patch.hide||hideOf(m),acts:patch.acts||actsOf(m),at};
    const e=patch.edit||editOf(m);if(e)v.edit=e;
    if(isDM()){m.pc=m.pc||{};m.pc.spells=v.list;m.pc.res=v.res;m.pc.inv=v.inv;m.pc.coins=v.coins;m.pc.notes=v.notes;m.pc.resHide=v.hide;m.pc.acts=v.acts;m.pc.spellsAt=at;commit();Sync.soon()}
    localSp[m.id]=v;lsSet("ygh.combatSpells",localSp);
    Live.put(`pcspells/${m.id}`,v).catch(()=>{if(!isDM()){denied=true;toast("Saved on this phone only: the live table didn't accept it")}});refresh()}
  const setSpells=(m,list)=>setSheet(m,{list}),setRes=(m,res)=>setSheet(m,{res});
  /* DM devices make spell lists edited at the table permanent */
  function adopt(){if(!isDM())return;let ch=false;
    for(const id in liveSp){const v=liveSp[id],m=byId(id);if(m&&v&&(v.list||v.ver>=2)&&v.at>(P(m).spellsAt||0)){m.pc=m.pc||{};m.pc.spells=arr(v.list);if(v.res||v.ver>=2)m.pc.res=arr(v.res);if(v.ver>=2){m.pc.inv=arr(v.inv);m.pc.coins=v.coins||{};m.pc.notes=v.notes||"";m.pc.resHide=arr(v.hide);m.pc.acts=v.acts||{}}m.pc.spellsAt=v.at;ch=true}}
    if(ch){commit();Sync.soon()}}
  /* players' own sheet edits: laid over the campaign copy on every device; DM devices keep them and log what changed */
  const EDF={level:"Level",ac:"AC",hp:"Max HP",speed:"Speed",init:"Initiative",saves:"Saving throws",senses:"Senses",resist:"Resistances",langs:"Languages",attacks:"Attacks",features:"Features",spell:"Spellcasting ability",skills:"Skills & proficiencies",stats:"Ability scores"};
  const short=v=>{const t=typeof v==="string"?v:JSON.stringify(v??"");return t.length>60?t.slice(0,57)+"…":t};
  function applyEdit(m,e){m.pc=m.pc||{};const diffs=[],eq=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
    if(e.level!=null&&!eq(m.level,e.level)){diffs.push(`${EDF.level}: ${m.level??"?"} → ${e.level}`);m.level=e.level}
    Object.entries(e.pc||{}).forEach(([k,v])=>{if(!EDF[k]||eq(m.pc[k],v))return;
      if(k==="stats")Object.keys(v||{}).forEach(a=>{if(!eq(m.pc.stats?.[a],v[a]))diffs.push(`${a.toUpperCase()}: ${m.pc.stats?.[a]??"?"} → ${v[a]}`)});else diffs.push(`${EDF[k]}: ${short(m.pc[k])} → ${short(v)}`);
      m.pc[k]=v});
    if(e.skills&&!eq(m.skills,e.skills)){diffs.push(`${EDF.skills}: ${short((m.skills||[]).map(x=>x.s).join(", "))} → ${short(e.skills.map(x=>x.s).join(", "))}`);m.skills=e.skills}
    m.pc.editAt=e.at;return diffs}
  function overlay(){let ch=false;C.roster.forEach(m=>{if(!/^(Active|Inactive|Retired) PC$/.test(m.kind||""))return;const e=editOf(m);if(!e||!(e.at>(m.pc?.editAt||0)))return;
      const d=applyEdit(m,e);if(isDM()){if(d.length){C.charLog=C.charLog||[];C.charLog.unshift({at:e.at,id:m.id,name:m.name,what:d});C.charLog.length=Math.min(C.charLog.length,300)}ch=true}else if(d.length)ch=true});
    if(ch&&isDM()){commit();Sync.soon()}return ch}
  function start(){if(subbed)return;subbed=true;
    document.addEventListener("click",e=>{const a=e.target.closest("a.cond-l");if(!a)return;e.preventDefault();e.stopPropagation();condInfo(a.dataset.cond)},true);
    Live.sub("pc",v=>{live=v||{};refresh()});
    Live.sub("pcspells",v=>{liveSp=v||{};adopt();if(overlay()&&!isDM()&&UI.tab!=="p-char")App.render();refresh()})}

  /* ---------- actions ---------- */
  function damage(m,n){if(!(n>0))return;let s=st(m),tmp=s.tmp,hp=s.hp;const soak=Math.min(tmp,n);tmp-=soak;const rest=n-soak;
    const p={tmp};if(hp<=0&&rest>0){const f=Math.min(3,s.ds[1]+1);p.ds=[s.ds[0],f];toast(f>=3?"Third failed death save":"Damage at 0 HP counts as a failed death save (a critical hit counts as two)")}
    hp=Math.max(0,hp-rest);p.hp=hp;
    if(hp===0&&s.hp>0){p.cond=[...new Set([...s.cond,"Unconscious"])];p.ds=[0,0];if(s.conc){p.conc=null;p.chk=null;toast(`Dropped to 0 HP: concentration on ${s.conc} ends`)}}
    else if(s.conc&&n>0)p.chk={dc:Math.min(30,Math.max(10,Math.floor(n/2))),sp:s.conc};
    save(m,p)}
  function heal(m,n){if(!(n>0))return;const s=st(m),mx=maxOf(m,s)||s.hp+n;const p={hp:Math.min(mx,s.hp+n)};if(s.hp===0){p.ds=[0,0];p.cond=s.cond.filter(c=>c!=="Unconscious")}save(m,p)}
  function temp(m,n){if(n>=0)save(m,{tmp:Math.max(st(m).tmp,n)})}
  /* how a spell is cast: entry.use = undefined (mana) | {atwill:1} | {n: number|"pb", rest:"long"|"short", mana:bool (can also be cast with mana)} */
  const pbOf=m=>2+Math.floor(((+m.level||1)-1)/4);
  const useMax=(m,u)=>u&&u.n!=null?(u.n==="pb"?pbOf(m):+u.n||1):0;
  const useLeft=(m,e,s)=>e.use&&e.use.n!=null?Math.max(0,useMax(m,e.use)-(+s.used[e.id]||0)):0;
  const useLabel=(m,u)=>!u?"":u.atwill?"at will":`${u.n==="pb"?`${pbOf(m)} (prof. bonus)`:u.n}/${u.rest==="short"?"short or long rest":"long rest"}${u.mana?" + mana":""}`;
  /* read "Jump 1/Long Rest", "free 1/long rest", "PB times", "at will" next to the spell's name on the sheet */
  function useFromSheet(m,name){const lines=String([P(m).features,m.notes].join("\n")).split("\n"),k=name.toLowerCase();
    for(const l of lines){const i=l.toLowerCase().indexOf(k);if(i<0)continue;let seg=l.slice(i);
      if(SP&&SP.some(s=>s.name.toLowerCase()!==k&&s.name.length>3&&l.toLowerCase().includes(s.name.toLowerCase()))){const c=seg.search(/[,;]/);if(c>0)seg=seg.slice(0,c)}
      if(/at[- ]will/i.test(seg))return {atwill:1};
      const r=seg.match(/(\d+)\s*(?:\/|×|x|times?\s*(?:per|a|each)?)\s*(long|short)/i);if(r)return {n:+r[1],rest:r[2].toLowerCase(),mana:manaMax(m)>0};
      if(/proficiency bonus|\bPB\b/i.test(seg)&&/(long|short)/i.test(seg))return {n:"pb",rest:/short/i.test(seg)?"short":"long",mana:manaMax(m)>0};
      if(/\b(once|1)\b.*(per|a|each)?\s*(long|day)/i.test(seg))return {n:1,rest:"long",mana:manaMax(m)>0}}
    return null}
  function cast(m,sp,lvl,e){const s=st(m),c=cost(lvl),p={};
    if(e){if(e.use&&e.use.n!=null){const left=useLeft(m,e,s);if(!left)return toast(`No uses of ${sp.name} left until a ${e.use.rest==="short"?"short or long":"long"} rest`);
        p.used=Object.assign({},s.used,{[e.id]:(+s.used[e.id]||0)+1})}
      if(sp.conc){if(s.conc&&s.conc!==sp.name)toast(`Concentration on ${s.conc} ends`);p.conc=sp.name;p.chk=null}
      save(m,p);toast(`${sp.name}: ${e.use?.atwill?"at will":`free cast (${useLeft(m,e,s)-1} left)`}`);return}
    if(lvl>0){if(s.mp<c)return toast(`Not enough mana: ${c} needed, ${s.mp} left`);
      if(lvl>=6&&s.big.includes(lvl))return toast(`You've already cast a level ${lvl} spell since your last long rest`);
      p.mp=s.mp-c;if(lvl>=6)p.big=[...s.big,lvl]}
    if(sp.conc){if(s.conc&&s.conc!==sp.name)toast(`Concentration on ${s.conc} ends`);p.conc=sp.name;p.chk=null}
    save(m,p);toast(`${sp.name}${lvl>0?` (level ${lvl}): −${c} mana`:""}`)}
  async function longRest(m){if(await ask("Long rest",`Restore ${esc(m.name)}'s HP and mana, and clear concentration, conditions, death saves and any change to maximum HP?`,["Long rest","Cancel"]))return;
    save(m,{hp:+P(m).hp||0,tmp:0,mxa:0,mp:manaMax(m),conc:null,chk:null,cond:st(m).cond.filter(c=>c==="Exhaustion"),ds:[0,0],big:[],used:{},rused:{},rx:null});toast("Rested");Choices.afterRest(m,"long")}
  function shortRest(m){const s=st(m),L=spells(m),u={},R=resList(m),ru={};Object.entries(s.used).forEach(([k,v])=>{const e=L.find(x=>x.id===k);if(!e||!e.use||e.use.rest!=="short")u[k]=v});
    Object.entries(s.rused).forEach(([k,v])=>{const r=R.find(x=>x.id===k);if(!r)return;if(r.rest==="short")return;const back=+r.sr||0;if(v-back>0)ru[k]=v-back});
    save(m,{used:u,rused:ru,rx:null});toast("Short rest: short-rest uses are back. Spend Hit Dice with Heal.");Choices.afterRest(m,"short")}

  /* ---------- views ---------- */
  const pct=(a,b)=>b>0?Math.max(0,Math.min(100,a/b*100)):0;
  const pips=(n,k,cls)=>[0,1,2].map(i=>`<button class="cb-pip ${cls}${i<n?" on":""}" data-c="ds" data-v="${k}:${i}" aria-label="${cls==="ok"?"Success":"Failure"} ${i+1}"></button>`).join("");
  function hpBlock(m,s){const mx=maxOf(m,s),low=s.hp<=mx/2;
    return `<section class="cb-box cb-hp"><div class="cb-row"><h3>Hit points</h3>${s.tmp?`<span class="cb-tmp">+${s.tmp} temporary</span>`:""}${s.mxa?`<span class="cb-mxa" title="Maximum HP is changed by a spell or effect until a long rest">max ${sg(s.mxa)}</span>`:""}</div>
      <div class="cb-hprow"><button class="cb-step cb-dmg" data-c="hp1" data-v="-1" aria-label="Lose 1 HP">−</button><div class="cb-big${s.hp===0?" down":low?" low":""}"><b>${s.hp}</b><span>/ ${mx||"?"}</span></div><button class="cb-step cb-heal" data-c="hp1" data-v="1" aria-label="Gain 1 HP">+</button></div>
      <div class="cb-bar hp"><i style="width:${pct(s.hp,mx)}%"></i>${s.tmp?`<em style="width:${pct(s.tmp,mx)}%"></em>`:""}</div>
      <div class="cb-pad"><input type="number" inputmode="numeric" min="0" data-c="amt" placeholder="Amount" aria-label="Amount">
        <button class="btn cb-dmg" data-c="dmg">Damage</button><button class="btn cb-heal" data-c="heal">Heal</button><button class="btn" data-c="tmp" title="Temporary hit points don't stack: you keep the higher amount">Temp</button><button class="btn" data-c="maxadj" title="Raise or lower your maximum HP for a while (Aid, Heroes' Feast, Life Drain…)">Max ±</button></div>
      ${s.hp===0?`<div class="cb-ds"><span>Death saves</span><span class="muted">Successes</span>${pips(s.ds[0],0,"ok")}<span class="muted">Failures</span>${pips(s.ds[1],1,"bad")}</div>
        <p class="cb-hint">Roll a d20 at the start of each turn: 10 or higher is a success, a 20 brings you back with 1 HP, a 1 counts as two failures. Three successes and you're stable; three failures and you die. Any healing wakes you up.</p>`:""}</section>`}
  function manaBlock(m,s){const mx=manaMax(m);if(!mx)return "";const ml=maxLv(m);
    return `<section class="cb-box cb-mp"><div class="cb-row"><h3>Mana</h3><span class="muted">up to level ${ml} spells</span></div>
      <div class="cb-big mana"><b>${s.mp}</b><span>/ ${mx}</span></div><div class="cb-bar mp"><i style="width:${pct(s.mp,mx)}%"></i></div>
      <div class="cb-pad"><button class="btn" data-c="mp" data-v="-1" aria-label="One less mana">−1</button><button class="btn" data-c="mp" data-v="1" aria-label="One more mana">+1</button>
        <span class="cb-costs">${[1,2,3,4,5,6,7,8,9].filter(l=>l<=ml).map(l=>`<span>Lv ${l} <b>${cost(l)}</b></span>`).join("")}</span></div>
      ${ml>=6?`<p class="cb-hint">Level 6+ spells: once each per long rest${s.big.length?` (used: ${s.big.join(", ")})`:""}.</p>`:""}</section>`}
  function concBlock(m,s){
    return `<section class="cb-box cb-conc${s.conc?" on":""}"><div class="cb-row"><h3>Concentration</h3>${s.conc?`<button class="btn small ghost" data-c="endconc">End</button>`:""}</div>
      ${s.conc?`<div class="cb-concname">◉ ${esc(s.conc)}</div>`:'<div class="muted">Not concentrating. Casting a concentration spell fills this in.</div>'}
      ${s.chk?`<div class="cb-check"><b>Concentration check!</b> Constitution saving throw, DC ${s.chk.dc} <span class="muted">(your bonus ${conBonus(m)>=0?"+":""}${conBonus(m)})</span>
        <div class="actions"><button class="btn small primary" data-c="kept">Kept it</button><button class="btn small danger" data-c="lost">Lost it</button></div></div>`:""}</section>`}
  function condBlock(m,s){
    return `<section class="cb-box cb-cond"><div class="cb-row"><h3>Conditions</h3>
      <select data-c="addcond" aria-label="Add a condition"><option value="">＋ Add…</option>${CONDS.filter(c=>!s.cond.includes(c)).map(c=>`<option>${c}</option>`).join("")}<option value="__other">Other (type your own)…</option></select></div>
      ${s.cond.length?`<div class="cb-chips">${s.cond.map(c=>`<span class="cb-chip${CONDS.includes(c)?"":" own"}"><button class="cb-chipn" data-c="condinfo" data-v="${esc(c)}">${esc(c)}</button><button class="cb-x" data-c="rmcond" data-v="${esc(c)}" aria-label="Remove ${esc(c)}">✕</button></span>`).join("")}</div>`:'<div class="muted">None. Tap a condition to read what it does; “Other” tracks anything else, like Hidden.</div>'}</section>`}
  function spellRow(m,e,i,s){const sp=spellOf(e);if(!sp)return `<div class="cb-sp"><span class="muted">Loading…</span></div>`;
    const c=cost(sp.lvl),cant=sp.lvl===0,u=e.use,left=useLeft(m,e,s),manaOk=!u||u.mana,short=sp.lvl>0&&s.mp<c;
    const btn=u&&u.atwill?["Cast",false]:u&&u.n!=null?(left?[`Cast · ${left}/${useMax(m,u)}`,false]:manaOk&&sp.lvl>0&&manaMax(m)?[`Cast · ${c}`,short]:["Used",true]):[cant?"Cast":`Cast · ${c}`,short];
    return `<div class="cb-sp"><button class="cb-spn" data-c="spell" data-v="${i}">${esc(sp.name)}${sp.conc?' <i class="cb-tag" title="Concentration">C</i>':""}${sp.rit?' <i class="cb-tag" title="Ritual">R</i>':""}<span class="muted">${esc(String(sp.time||"").split(",")[0])}${sp.range?` · ${esc(sp.range)}`:""}${u?` · <span class="cb-use">${esc(useLabel(m,u))}</span>`:""}</span></button>
      <button class="btn small${btn[1]?" ghost":" primary"}" data-c="cast" data-v="${i}">${btn[0]}</button></div>`}
  /* caster types: "book" = Wizard (spellbook, prepare from it), "prep" = Cleric/Druid/Paladin/Artificer (prepare from the class list),
     "known" = everyone else (the list is what they know). Entries: prep:false = not prepared today; always:1 = always prepared
     (domain/subclass spells, don't count); entries with a free-use rule count as always prepared. Cantrips are always ready. */
  const PREP24={cleric:[4,5,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22],wizard:[4,5,6,7,9,10,11,12,14,15,16,16,17,18,19,21,22,23,24,25],paladin:[2,3,4,5,6,6,7,7,9,9,10,10,11,11,12,12,14,14,15,15]};PREP24.druid=PREP24.cleric;
  const clsOf=m=>((String(m.ancestry||"").match(/\b(Artificer|Bard|Cleric|Druid|Paladin|Ranger|Sorcerer|Warlock|Wizard)\b/i)||[])[1]||"").toLowerCase();
  const casterType=m=>{const c=clsOf(m);return c==="wizard"?"book":/^(cleric|druid|paladin|artificer)$/.test(c)?"prep":"known"};
  function prepMax(m){const c=clsOf(m),L=Math.max(1,Math.min(20,+m.level||1)),ab=P(m).spell?.ab,mod=ab?Math.floor(((+(P(m).stats?.[ab])||10)-10)/2):0;
    if(c==="artificer"&&edPref(m)!=="2014")return PREP24.paladin[L-1];   /* Forge of the Artificer table: 4 at level 3 (same column as the 2024 Paladin) */
    if(c==="artificer")return Math.max(1,mod+Math.ceil(L/2));   /* Tasha's */
    if(edPref(m)==="2014")return Math.max(1,mod+(c==="paladin"?Math.floor(L/2):L));return (PREP24[c]||[])[L-1]||0}
  const freeE=e=>!!(e.always||e.use);
  const ready=(m,e)=>{const sp=spellOf(e);return casterType(m)==="known"||!sp||sp.lvl===0||e.prep!==false||freeE(e)};
  const prepCount=m=>spells(m).filter(e=>{const sp=spellOf(e);return sp&&sp.lvl>0&&e.prep!==false&&!freeE(e)}).length;
  const lvGroups=(m,list,s,edit)=>{const mx=manaMax(m),g={};list.forEach(([e,i])=>{const sp=spellOf(e),l=sp?sp.lvl:0;(g[l]=g[l]||[]).push([e,i])});
    return Object.keys(g).sort((a,b)=>a-b).map(l=>`<div class="cb-lv"><h4>${l==0?"Cantrips":`${ORD[l]} level`}${l>0&&mx?` <span class="muted">· ${cost(+l)} mana</span>`:""}</h4>
      ${g[l].map(([e,i])=>edit?`<div class="cb-sp"><span class="cb-spn">${esc(spellOf(e)?.name||e.name||"?")}</span><button class="btn small danger" data-c="rmsp" data-v="${i}">Remove</button></div>`:spellRow(m,e,i,s)).join("")}</div>`).join("")};
  function spellsBlock(m,s,edit){const L=spells(m),T=casterType(m);
    if(!SP)load().catch(()=>{});
    const all=L.map((e,i)=>[e,i]),rdy=all.filter(([e])=>ready(m,e)),book=T==="book"?all.filter(([e])=>!ready(m,e)):[],pm=prepMax(m),pc=prepCount(m);
    const title=T==="known"?"Spells known":"Prepared spells";
    return `<section class="cb-box cb-spells"><div class="cb-row"><h3>${title}${T!=="known"&&pm?` <span class="cb-count${pc>pm?" over":""}" title="Prepared today (cantrips and always-prepared spells don't count)">${pc}/${pm}</span>`:""}</h3>
        <span>${T!=="known"?'<button class="btn small primary" data-c="prepsp">📖 Prepare spells</button>':""}<button class="btn small" data-c="addsp">${T==="book"?"＋ Spellbook":"＋ Add"}</button>${L.length?`<button class="btn small ghost${edit?" on":""}" data-c="editsp">${edit?"Done":"Remove…"}</button>`:""}</span></div>
      ${L.length?(edit?lvGroups(m,all,s,true):lvGroups(m,rdy,s)||'<p class="muted">Nothing prepared. Tap 📖 Prepare spells.</p>')
        :`<p class="muted">No spells yet. ${T==="prep"?"Tap 📖 Prepare spells to pick today's spells from your class list, or ＋ Add for spells from feats and features.":T==="book"?"Tap ＋ Spellbook to copy spells into the spellbook, then 📖 Prepare spells.":"Tap ＋ Add to pick them from the rules list (rules fill in automatically), or type your own."}</p>`}
      ${book.length&&!edit?`<details class="cb-book"><summary>Spellbook: ${book.length} more not prepared today</summary>${book.map(([e,i])=>{const sp=spellOf(e);return `<div class="cb-sp"><button class="cb-spn" data-c="spell" data-v="${i}">${esc(sp?.name||e.name||"?")} <span class="muted">${sp?(sp.lvl?ORD[sp.lvl]+" level":"cantrip"):""}</span></button></div>`}).join("")}</details>`:""}
      ${found(m).length&&!edit?`<p class="cb-hint">Spells mentioned on the sheet: ${found(m).map(x=>`<span class="cb-sug"><button class="btn small" data-c="addfound" data-v="${x.id}">＋ ${esc(x.name)}</button><button class="cb-sugx" data-c="foundx" data-v="${esc(x.name)}" title="Not a spell they have: don't suggest it again" aria-label="Don't suggest ${esc(x.name)}">✕</button></span>`).join(" ")} <button class="btn small ghost" data-c="addfound" data-v="*">Add all</button></p>`:""}</section>`}
  /* ---------- resources: Rage, Ki/Focus, Sorcery Points, Channel Divinity, Lucky… ----------
     m.pc.res = [{id,name,max: number | "pb" | "level" | "N×level", rest:"long"|"short"|"none", sr: uses regained on a short rest}];
     spent counts live in table state rused[id] (Long rest refills all; Short rest refills "short" ones and adds back sr) */
  const resMax=(m,r)=>{const L=+m.level||1,v=String(r.max??"").trim().toLowerCase();if(v==="pb")return pbOf(m);if(v==="level")return L;
    const k=v.match(/^(\d+)\s*[x×*]\s*level$/);if(k)return +k[1]*L;return Math.max(0,+v||0)};
  const restLabel=r=>r.rest==="short"?"short or long rest":r.rest==="none"?"no recharge":`long rest${r.sr?`, +${r.sr} on a short rest`:""}`;
  /* "Rage (3/Long Rest, regain 1 on Short Rest)", "Focus Points: 3, regained on a Short or Long Rest", "Sorcery Points 3/long rest" */
  function resFromSheet(m){const have=new Set([...resList(m).map(r=>r.name.toLowerCase()),...hideOf(m)]),spellNames=new Set((SP||[]).map(s=>s.name.toLowerCase()));const out=[];
    Choices.text(m,"features",P(m).features).split("\n").forEach(l=>{if(/spell slots?/i.test(l))return;const nm=(l.match(/^\s*([A-Za-z][A-Za-z' -]{1,28}?)\s*(?:[(:;,]|\d)/)||[])[1];if(!nm)return;const name=nm.trim();
      if(/^(spells?|cantrips?|spellcasting|features?|notes?)$/i.test(name)||spellNames.has(name.toLowerCase())||have.has(name.toLowerCase())||out.some(x=>x.name===name))return;
      const a=l.match(/(\d+)\s*\/\s*(short|long|day)/i)||l.match(/(\d+)\s*,?\s*(?:uses?\s*,?\s*)?(?:regained|recharg\w*)\b[^.;]*?(short|long)/i)||l.match(/:\s*(\d+)\b[^.;]{0,40}?\b(short|long)\s+rest/i);
      const pb=/proficiency bonus[^.;]{0,30}(per|\/)\s*(a\s*)?(long|short)/i.test(l);if(!a&&!pb)return;
      const sr=(l.match(/regain\s+(\d+)[^.;]{0,20}short/i)||[])[1],unit=a&&/^\d+\s*\/\s*(\w+)/.exec(a[0])?.[1];
      const short=!sr&&(/short or long|short\s*\/\s*long/i.test(l)||(unit?/short/i.test(unit):/short rest/i.test(l)));
      out.push({id:"r:"+uid(),name,max:pb?"pb":String(+a[1]),rest:short?"short":"long",...(sr?{sr:+sr}:{})})});return out}
  function resBlock(m,s,edit){const R=resList(m),F=resFromSheet(m);if(!R.length&&!F.length&&!edit)return `<section class="cb-box cb-resbox"><div class="cb-row"><h3>Resources</h3><button class="btn small" data-c="addres">＋ Add</button></div><p class="muted">Track Rage, Focus/Ki, Sorcery Points, Channel Divinity and the like here.</p></section>`;
    return `<section class="cb-box cb-resbox"><div class="cb-row"><h3>Resources</h3><span><button class="btn small" data-c="addres">＋ Add</button>${R.length?`<button class="btn small ghost${edit?" on":""}" data-c="editres">${edit?"Done":"Edit…"}</button>`:""}</span></div>
      ${R.map(r=>{const mx=resMax(m,r),left=Math.max(0,mx-(+s.rused[r.id]||0));
        return `<div class="cb-rrow"><div class="cb-rname"><button class="cb-rn" data-c="featinfo" data-n="${esc(r.name)}" title="What does it do?">${esc(r.name)}</button><small class="muted">${esc(restLabel(r))}</small></div>
          ${edit?`<button class="btn small" data-c="resedit" data-v="${r.id}">✎</button><button class="btn small danger" data-c="resrm" data-v="${r.id}">Remove</button>`
          :mx<=12?`<div class="cb-pips">${Array.from({length:mx},(_,i)=>`<button class="cb-rpip${i<left?" on":""}" data-c="respip" data-v="${r.id}" data-i="${i}" aria-label="${i<left?"Use one":"Get one back"}"></button>`).join("")}</div><b class="cb-rleft">${left}/${mx}</b>`
          :`<div class="cb-pad"><button class="btn small" data-c="resstep" data-v="${r.id}" data-d="1">−</button><b class="cb-rleft">${left}/${mx}</b><button class="btn small" data-c="resstep" data-v="${r.id}" data-d="-1">+</button></div>`}</div>`}).join("")}
      ${F.length&&!edit?`<p class="cb-hint">Found on the sheet: ${F.map((r,i)=>`<span class="cb-sug"><button class="btn small" data-c="addresfound" data-v="${i}">＋ ${esc(r.name)} (${esc(r.max==="pb"?"PB":r.max)}/${r.rest==="short"?"short":"long"})</button><button class="cb-sugx" data-c="resfoundx" data-v="${i}" title="Not a resource: don't suggest it again" aria-label="Don't suggest ${esc(r.name)}">✕</button></span>`).join(" ")}${F.length>1?' <button class="btn small ghost" data-c="addresfound" data-v="*">Add all</button>':""}</p>`:""}</section>`}
  /* resources in the PC editor: list with ✎/✕, ＋ Add, sheet suggestions (re-rendered by refresh via [data-reslist]) */
  function resEditHTML(m){const R=resList(m),F=resFromSheet(m);
    return `<div class="pc-resedit" data-reslist="${m.id}"><div class="actions"><b>Resources</b><button type="button" class="btn small" data-pcres="add">＋ Add</button><span class="muted">Rage, Focus Points, Sorcery Points…</span></div>
      ${R.map(r=>`<div class="cb-rrow"><div class="cb-rname"><b>${esc(r.name)}</b><small class="muted">${esc(String(r.max))} · ${esc(restLabel(r))}</small></div><button type="button" class="btn small" data-pcres="edit" data-v="${r.id}">✎</button><button type="button" class="pc-sprm" data-pcres="rm" data-v="${r.id}" aria-label="Remove">✕</button></div>`).join("")||'<p class="muted">None yet.</p>'}
      ${F.length?`<p class="cb-hint">Found on the sheet: ${F.map((r,i)=>`<span class="cb-sug"><button type="button" class="btn small" data-pcres="found" data-v="${i}">＋ ${esc(r.name)}</button><button type="button" class="cb-sugx" data-pcres="foundx" data-v="${i}" title="Don't suggest it again" aria-label="Don't suggest ${esc(r.name)}">✕</button></span>`).join(" ")}</p>`:""}</div>`}
  function resEditAct(m,a,v){const R=resList(m);if(a==="add")return resForm(m);if(a==="edit"){const r=R.find(x=>x.id===v);return r&&resForm(m,r)}
    if(a==="rm")return setRes(m,R.filter(x=>x.id!==v));if(a==="found"){const r=resFromSheet(m)[+v];if(r){setRes(m,[...R,r]);toast(`${r.name} added`)}}if(a==="foundx")return hideSug(m,+v)}
  function hideSug(m,i){const r=resFromSheet(m)[i];if(!r)return;setSheet(m,{hide:[...hideOf(m),r.name.toLowerCase()]});toast(`${r.name} won't be suggested again`)}
  function resForm(m,r0){const r=Object.assign({name:"",max:"1",rest:"long",sr:0},r0||{});
    const w=modal(`<h2>${r0?"Edit":"Add"} a resource</h2><div class="grid cb-resform"><label class="wide">Name <input data-f="name" value="${esc(r.name)}" placeholder="Rage, Focus Points, Sorcery Points…"></label>
      <label>Uses <input data-f="max" value="${esc(r.max)}" placeholder="3"><small class="muted">a number, "pb" (proficiency bonus), "level" or "5×level"</small></label>
      <label>Comes back on <select data-f="rest"><option value="long"${r.rest==="long"?" selected":""}>a long rest</option><option value="short"${r.rest==="short"?" selected":""}>a short or long rest</option><option value="none"${r.rest==="none"?" selected":""}>never (manual)</option></select></label>
      <label>Uses back on a short rest <input type="number" min="0" data-f="sr" value="${+r.sr||0}"><small class="muted">e.g. Rage regains 1 (2024)</small></label></div>
      <div class="actions"><button class="btn primary" data-k="ok">Save</button><button class="btn" data-close>Cancel</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))return w.close();if(!e.target.closest('[data-k="ok"]'))return;const f=k=>w.el.querySelector(`[data-f="${k}"]`).value.trim();
      if(!f("name"))return toast("Give it a name");const n={id:r0?.id||"r:"+uid(),name:f("name"),max:f("max")||"1",rest:f("rest"),...(+f("sr")>0&&f("rest")==="long"?{sr:+f("sr")}:{})};
      const L=resList(m).slice(),i=L.findIndex(x=>x.id===n.id);if(i>=0)L[i]=n;else L.push(n);setRes(m,L);w.close();toast(`${n.name} saved`)})}
  function resAct(m,a,b){const s=st(m),R=resList(m),id=b.dataset.v,r=R.find(x=>x.id===id);
    if(a==="addres")return resForm(m);if(a==="resedit")return r&&resForm(m,r);
    if(a==="resrm"){setRes(m,R.filter(x=>x.id!==id));return}
    if(a==="resfoundx")return hideSug(m,+b.dataset.v);
    if(a==="addresfound"){const F=resFromSheet(m),add=b.dataset.v==="*"?F:[F[+b.dataset.v]].filter(Boolean);setRes(m,[...R,...add]);toast(`${add.map(x=>x.name).join(", ")} added`);return}
    if(!r)return;const mx=resMax(m,r),used=+s.rused[id]||0,left=mx-used;
    let nu=used;if(a==="respip")nu=+b.dataset.i<left?used+1:used-1;else if(a==="resstep")nu=used+ +b.dataset.d;nu=Math.max(0,Math.min(mx,nu));
    save(m,{rused:Object.assign({},s.rused,{[id]:nu})})}
  /* full spell list for the character card (PCs.bigHTML): everything on the list, grouped by level, tap to read */
  function listHTML(m,rm){if(!m)return "";const L=spells(m),T=casterType(m);if(!L.length&&!P(m).spell?.ab)return "";if(!SP&&L.length)load().catch(()=>{});
    const g={};L.forEach((e,i)=>{const sp=spellOf(e),l=sp?sp.lvl:-1;(g[l]=g[l]||[]).push([e,i,sp])});
    const tag=(e,sp)=>[e.always?"★ always prepared":"",T!=="known"&&sp&&sp.lvl>0&&!freeE(e)?(e.prep!==false?"prepared":T==="book"?"in spellbook":"not prepared"):"",e.use?useLabel(m,e.use):""].filter(Boolean).join(" · ");
    return `<section class="pc-spells" data-splist="${m.id}"${rm?' data-sprmlist="1"':""}><h3>${T==="book"?"Spellbook":T==="prep"?"Spells":"Spells known"}${T!=="known"&&prepMax(m)?` <span class="muted">(${prepCount(m)}/${prepMax(m)} prepared)</span>`:""}</h3>
      ${L.length?Object.keys(g).sort((a,b)=>a-b).map(l=>`<h4>${l==-1?"Loading…":l==0?"Cantrips":ORD[l]+" level"}</h4><div class="pc-splist">${g[l].map(([e,i,sp])=>`<button class="pc-sp${T!=="known"&&sp&&sp.lvl>0&&e.prep===false&&!freeE(e)?" off":""}" data-spinfo="${i}">${esc(sp?.name||e.name||"…")}${sp?.conc?' <i class="cb-tag">C</i>':""}${sp?.rit?' <i class="cb-tag">R</i>':""}${tag(e,sp||{})?`<small>${esc(tag(e,sp||{}))}</small>`:""}</button>${rm?`<button class="pc-sprm" data-sprm="${i}" title="Remove ${esc(sp?.name||e.name||"")}" aria-label="Remove">✕</button>`:""}`).join("")}</div>`).join("")
        :'<p class="muted">No spells on the list yet: add them on the ⚔ Combat sheet.</p>'}</section>`}
  /* daily preparation: tick today's spells (from the spellbook, or the whole class list), ★ marks always-prepared ones */
  async function prepModal(m){try{await load()}catch(e){return toast(e.message)}const T=casterType(m),C0=clsOf(m),Cls=C0[0].toUpperCase()+C0.slice(1),ml=maxLv(m)||1,ed=edPref(m);let q="";
    const w=modal(`<h2>Prepare spells</h2><p class="muted">${T==="book"?"Pick today's spells from your spellbook.":`Pick today's spells from the ${Cls} list.`} You can change them after a long rest. ★ = always prepared (domain or subclass spells; they don't count).</p>
      <div class="cb-addbar"><b class="cb-pc"></b>${T==="prep"?'<input type="search" data-k="q" placeholder="Filter…" autocomplete="off">':""}</div><div class="cb-results cb-prep"></div><div class="actions"><button class="btn primary" data-close>Done</button></div>`,"cb-modal cb-addm");
    const R=w.el.querySelector(".cb-prep");
    const pool=()=>{const L=spells(m),have=new Map(L.map(e=>[e.id,e]));let P0;
      if(T==="book")P0=L.filter(e=>{const sp=spellOf(e);return sp&&sp.lvl>0}).map(e=>spellOf(e));
      else{P0=SP.filter(sp=>sp.src===ed&&sp.lvl>0&&sp.lvl<=ml&&(sp.cls||[]).includes(Cls));L.forEach(e=>{const sp=spellOf(e);if(sp&&sp.lvl>0&&!P0.some(x=>x.id===e.id))P0.push(Object.assign({},sp,{id:e.id}))})}
      return P0.filter(sp=>!q||sp.name.toLowerCase().includes(q)).sort((a,b)=>a.lvl-b.lvl||a.name.localeCompare(b.name)).map(sp=>({sp,e:have.get(sp.id)}))};
    const draw=()=>{const pc=prepCount(m),pm=prepMax(m);w.el.querySelector(".cb-pc").innerHTML=`Prepared: <span class="cb-count${pc>pm?" over":""}">${pc} / ${pm}</span>`;
      let last=-1;R.innerHTML=pool().map(({sp,e})=>{const on=e&&e.prep!==false,al=e&&freeE(e);const h=sp.lvl!==last?`<h4>${ORD[last=sp.lvl]} level</h4>`:"";
        return `${h}<div class="cb-res"><label class="inline cb-pchk"><input type="checkbox" data-p="${sp.id}"${on||al?" checked":""}${al?" disabled":""}></label><button class="cb-spn" data-info="${sp.id}">${esc(sp.name)}${sp.conc?' <i class="cb-tag">C</i>':""}${sp.rit?' <i class="cb-tag">R</i>':""}</button><button class="cb-star${e&&e.always?" on":""}" data-al="${sp.id}" title="Always prepared">★</button></div>`}).join("")||`<p class="muted">${T==="book"?"The spellbook is empty: add spells with ＋ Spellbook.":"No spells match."}</p>`};
    const upd=(id,f)=>{const L=spells(m).slice(),i=L.findIndex(e=>e.id===id);const e=i>=0?Object.assign({},L[i]):{id};f(e);
      const keep=T==="book"||e.prep!==false||freeE(e)||/^c:/.test(id);if(i>=0){if(keep)L[i]=e;else L.splice(i,1)}else if(keep)L.push(e);setSpells(m,L);draw()};
    load().then(draw);
    w.el.addEventListener("input",e=>{if(e.target.dataset.k==="q"){q=e.target.value.toLowerCase();draw()}});
    w.el.addEventListener("change",e=>{const id=e.target.dataset.p;if(id)upd(id,x=>{x.prep=e.target.checked})});
    w.el.addEventListener("click",e=>{const t=e.target.closest("[data-close],[data-info],[data-al]");if(!t)return;if(t.dataset.close!=null)return w.close();
      if(t.dataset.al)return upd(t.dataset.al,x=>{x.always=x.always?0:1;if(x.always)x.prep=true});
      const sp=SPI[t.dataset.info]||spellOf(spells(m).find(x=>x.id===t.dataset.info));if(sp){const v=modal(spellCard(sp)+'<div class="actions"><button class="btn" data-close>Back</button></div>',"cb-modal");v.el.addEventListener("click",ev=>{if(ev.target.closest("[data-close]"))v.close()})}})}
  function attacksBlock(m){const L=String(P(m).attacks||"").split("\n").map(x=>x.trim()).filter(Boolean);if(!L.length)return "";
    return `<section class="cb-box"><h3>Attacks</h3><table class="cb-att">${L.map(l=>{const [n,h,d]=l.split("|").map(x=>x.trim());return `<tr><td><b>${esc(n)}</b></td><td>${esc(h||"")}</td><td>${esc(d||"")}</td></tr>`}).join("")}</table></section>`}
  function sheetHTML(m,o={}){if(o.char)return Sheet.html(m,o,st(m));const s=st(m),p=P(m),sp=p.spell?.ab?p.spell:null,ab=sp&&+(p.stats?.[sp.ab]??10),pb=2+Math.floor(((+m.level||1)-1)/4),mod=ab!=null?Math.floor((ab-10)/2):0;
    const img=p.portrait?`<img class="cb-pic" src="${esc(p.portrait)}" alt="">`:"";
    return `<div class="cb" data-cb="${m.id}">
      <div class="cb-head">${img}<div><h2>${esc(m.name)}</h2><div class="muted">Level ${m.level||"?"} ${esc(m.ancestry||"")}</div>
        <div class="cb-chipsrow"><span><b>${p.ac||"—"}</b> AC</span>${sp?`<span><b>${sp.dc||8+pb+mod}</b> Spell save DC</span><span><b>${sg(sp.atk!=null&&sp.atk!==""?+sp.atk:pb+mod)}</b> Spell attack</span>`:""}</div></div>
        ${o.switch?'<button class="btn small ghost cb-switch" data-c="switch">Switch</button>':""}${o.close?'<button class="btn ghost cb-switch" data-close aria-label="Close">✕</button>':""}</div>
      <div class="cb-grid">${hpBlock(m,s)}${manaBlock(m,s)}${concBlock(m,s)}${condBlock(m,s)}</div>
      ${resBlock(m,s,o.redit)}${spellsBlock(m,s,o.edit)}${attacksBlock(m)}${invBlock(m,o)}
      <div class="cb-foot"><span><button class="btn" data-c="srest">☕ Short rest</button> <button class="btn" data-c="rest">🌙 Long rest</button></span><span class="muted">${Live.up()&&!denied?"● Shared live with the DM":denied?"Saved on this device only: the live table isn't accepting player updates yet":"Saved on this device (live table offline)"}</span></div></div>`}
  const sg=n=>(n>=0?"+":"")+n;
  /* ---------- inventory & coins (travel with the spell list in pcspells/<id>; DM devices keep them in m.pc.inv / m.pc.coins) ---------- */
  const COINS=["cp","sp","gp","pp"],COINN={cp:"Copper",sp:"Silver",gp:"Gold",pp:"Platinum"},GPV={cp:.01,sp:.1,gp:1,pp:10}; /* no electrum in this campaign */
  /* inventory reads as a list (tap an item for its rules and notes); ✎ Edit turns on quantities, renaming, removing and coin fields */
  const invEditing=new Set();
  function invBlock(m,o){const I=invList(m),c=coinsOf(m),tot=COINS.reduce((a,k)=>a+c[k]*GPV[k],0),ed=invEditing.has(m.id);
    const coinTxt=COINS.filter(k=>c[k]).map(k=>`<span class="cb-c-${k}">${fmt(c[k])} ${k}</span>`).join(" · ")||'<span class="muted">No coins</span>';
    return `<details class="cb-box cb-inv${ed?" editing":""}" data-inv${o.inv?" open":""}><summary><h3>Inventory &amp; coins</h3><span class="muted">${I.length} item${I.length===1?"":"s"} · ${fmt(Math.round(tot*100)/100)} gp in coins</span></summary>
      <div class="cb-invbar">${ed?'<span class="muted">Editing: change amounts, rename or remove</span><button class="btn small primary" data-c="iedit">Done</button>':`<div class="cb-coinline">${coinTxt}</div><button class="btn small" data-c="iedit">✎ Edit</button>`}</div>
      ${ed?`<div class="cb-coins">${COINS.map(k=>`<label class="cb-coin cb-c-${k}"><span>${COINN[k]}</span><input type="number" inputmode="numeric" min="0" data-c="coin" data-v="${k}" value="${c[k]}" aria-label="${COINN[k]} pieces"></label>`).join("")}</div>`:""}
      <div class="cb-items">${ed?I.map((x,i)=>`<div class="cb-item"><button class="btn small" data-c="iq" data-v="${i}:-1" aria-label="One less">−</button><input type="number" inputmode="numeric" min="0" class="cb-iq" data-c="iqty" data-v="${i}" value="${+x.q||0}" aria-label="How many"><button class="btn small" data-c="iq" data-v="${i}:1" aria-label="One more">+</button>
        <input class="cb-iname" data-c="iname" data-v="${i}" value="${esc(x.n||"")}" aria-label="Item"><button class="btn small ghost" data-c="irm" data-v="${i}" aria-label="Remove ${esc(x.n||"item")}">✕</button></div>`).join("")
        :I.map((x,i)=>`<button class="cb-ivrow${+x.q?"":" none"}" data-c="iinfo" data-v="${i}"><span class="cb-ivn">${esc(x.n||"Item")}</span>${x.note?'<span class="cb-ivnote muted">notes</span>':""}<span class="cb-ivq">${+x.q===1?"":"× "+(+x.q||0)}</span></button>`).join("")}${I.length?"":'<p class="muted">Nothing yet. Add what you carry below, or paste the Equipment list from your character sheet.</p>'}</div>
      <div class="cb-additem"><input data-c="inew" placeholder="Add an item (e.g. Rope, 50 ft)" aria-label="New item"><input type="number" inputmode="numeric" min="1" data-c="inewq" value="1" aria-label="How many"><button class="btn small primary" data-c="iadd">＋ Add</button></div>
      <div class="cb-invtools">${weaponsToAdd(m).length?`<button class="btn small" data-c="iweap">Add my weapons (${esc(weaponsToAdd(m).join(", "))})</button>`:""}<button class="btn small" data-c="ipaste">Paste a list</button></div></details>`}
  const norm=x=>String(x||"").toLowerCase().replace(/[’']/g,"'").replace(/\s+/g," ").trim();
  /* weapons named in the character's attacks that aren't in the inventory yet */
  function weaponsToAdd(m){const have=new Set(invList(m).map(x=>norm(x.n||"").replace(/s$/,"")));
    return [...new Set(PCs.calc.attacks(m).map(a=>Sheet.weaponOf(a.n)?.n).filter(Boolean))].filter(n=>!have.has(norm(n).replace(/s$/,"")))}
  /* "Greataxe, 2 Handaxes, Explorer's Pack, 15 gp" → items with counts + coins */
  function parseGear(t){const items=[],coins={};const ep=x=>x.replace(/^(?:a|an|some)\s+/i,"").trim();
    String(t||"").split(/\n|;|,(?![^(]*\))/).map(x=>x.replace(/^[-•*\s]+/,"").trim()).filter(Boolean).forEach(x=>{
      const c=x.match(/^(\d[\d,]*)\s*(cp|sp|ep|gp|pp)\b\.?$/i)||x.match(/^(\d[\d,]*)\s*(copper|silver|electrum|gold|platinum)(?:\s+pieces?)?$/i);
      if(c){const n=+c[1].replace(/,/g,""),k={copper:"cp",silver:"sp",electrum:"ep",gold:"gp",platinum:"pp"}[c[2].toLowerCase()]||c[2].toLowerCase();
        if(k==="ep")coins.sp=(coins.sp||0)+n*5;else coins[k]=(coins[k]||0)+n;return}
      let q=1,n=x,r;if(r=n.match(/^(\d+)\s*[x×]?\s+(.+)$/i)){q=+r[1];n=r[2]}else if(r=n.match(/^(.+?)\s*(?:[x×]\s*(\d+)|\((\d+)\))$/i)){n=r[1];q=+(r[2]||r[3])}
      n=ep(n);if(n)items.push({n:n.charAt(0).toUpperCase()+n.slice(1),q:Math.max(1,q)})});return {items,coins}}
  function addGear(m,list){const I=invList(m).map(x=>Object.assign({},x));list.forEach(g=>{const ex=I.find(x=>norm(x.n||"").replace(/s$/,"")===norm(g.n).replace(/s$/,""));if(ex)ex.q=(+ex.q||0)+g.q;else I.push({id:uid(),n:g.n,q:g.q})});return I}
  function setInv(m,inv){setSheet(m,{inv})}
  function invAct(m,a,v,host){const I=invList(m).map(x=>Object.assign({},x));
    if(a==="iadd"){const n=host.querySelector('[data-c="inew"]'),q=host.querySelector('[data-c="inewq"]'),name=n.value.trim();if(!name){toast("Type the item first");n.focus();return}
      const k=Math.max(1,Math.floor(+q.value)||1),put=nm=>{const J=invList(m).map(x=>Object.assign({},x)),ex=J.find(x=>(x.n||"").toLowerCase()===nm.toLowerCase());if(ex)ex.q=(+ex.q||0)+k;else J.push({id:uid(),n:nm,q:k});setInv(m,J);n.value="";q.value=1;setTimeout(()=>host.querySelector('[data-c="inew"]')?.focus(),0)};
      if(I.some(x=>(x.n||"").toLowerCase()===name.toLowerCase()))put(name);else Sheet.meanItem(m,name,put);return}
    if(a==="iq"){const [i,d]=v.split(":").map(Number);if(!I[i])return;I[i].q=Math.max(0,(+I[i].q||0)+d);setInv(m,I);return}
    if(a==="irm"){I.splice(+v,1);setInv(m,I);return}
    if(a==="iweap"){const L=weaponsToAdd(m);if(!L.length)return;setInv(m,addGear(m,L.map(n=>({n,q:1}))));toast(`Added ${L.join(", ")}`);return}
    if(a==="ipaste"){const w=modal(`<h2>Paste your gear</h2><p class="muted">Copy the Equipment box from your character sheet (or type a list). One item per line or separated by commas. Counts like "2 Handaxes" and coins like "15 gp" are understood.</p>
        <textarea data-g rows="7" style="width:100%" placeholder="Greataxe, 2 Handaxes, Explorer's Pack, 15 gp"></textarea><div class="cb-row" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>Add to my gear</button></div>`,"cb-modal");
      const ta=w.el.querySelector("[data-g]");setTimeout(()=>ta.focus(),0);w.el.querySelector("[data-x]").onclick=w.close;
      w.el.querySelector("[data-ok]").onclick=()=>{const g=parseGear(ta.value);if(!g.items.length&&!Object.keys(g.coins).length){toast("Nothing to add yet");return}
        const c=coinsOf(m);for(const k in g.coins)c[k]=(c[k]||0)+g.coins[k];setSheet(m,{inv:addGear(m,g.items),coins:c});w.close();
        toast(`Added ${g.items.length} item${g.items.length===1?"":"s"}${Object.keys(g.coins).length?" and coins":""}`)}}}
  function invChange(m,t){const c=t.dataset.c,v=t.dataset.v;
    if(c==="coin"){const k=coinsOf(m);k[v]=Math.max(0,Math.floor(+t.value)||0);setSheet(m,{coins:k});return true}
    if(c==="iqty"||c==="iname"){const I=invList(m).map(x=>Object.assign({},x)),x=I[+v];if(!x)return true;if(c==="iqty")x.q=Math.max(0,Math.floor(+t.value)||0);else{const n=t.value.trim();if(!n){I.splice(+v,1)}else x.n=n}setInv(m,I);return true}
    return false}
  /* temporary change to maximum HP (Aid, Heroes' Feast, Life Drain…) */
  function maxAdj(m){const s=st(m),base=+P(m).hp||0;
    const w=modal(`<h2>Change maximum HP</h2><p class="muted">For spells and effects that raise or lower your hit point maximum for a while, like Aid, Heroes' Feast or a wraith's Life Drain. A long rest puts it back to normal.</p>
      <p>Normal maximum <b>${base}</b>${s.mxa?`, changed by <b>${sg(s.mxa)}</b> right now (<b>${maxOf(m,s)}</b>)`:""}.</p>
      <div class="cb-pad"><input type="number" data-f="n" placeholder="5 or -5" aria-label="Change by"><span class="muted">positive raises it, negative lowers it</span></div>
      <label class="inline" style="margin-top:8px"><input type="checkbox" data-f="cur" checked> Also change current HP by the same amount <span class="muted">(Aid does this)</span></label>
      <div class="actions"><button class="btn primary" data-k="ok">Apply</button>${s.mxa?'<button class="btn" data-k="reset">Back to normal</button>':""}<button class="btn ghost" data-close>Cancel</button></div>`,"cb-modal");
    const f=k=>w.el.querySelector(`[data-f="${k}"]`);f("n").addEventListener("input",()=>{f("cur").checked=+f("n").value>0});
    f("n").addEventListener("keydown",e=>{if(e.key==="Enter")w.el.querySelector('[data-k="ok"]').click()});
    w.el.addEventListener("click",e=>{const k=e.target.closest("[data-k],[data-close]");if(!k)return;if(k.hasAttribute("data-close"))return w.close();const s=st(m);
      if(k.dataset.k==="reset"){save(m,{mxa:0,hp:Math.min(s.hp,base)});w.close();return toast("Maximum HP back to normal")}
      const n=Math.trunc(+f("n").value);if(!n){toast("Type how much to change it by");return f("n").focus()}
      const mxa=s.mxa+n,mx=Math.max(1,base+mxa),hp=Math.max(0,Math.min(mx,s.hp+(f("cur").checked?n:0)));save(m,{mxa:mx-base,hp});w.close();toast(`Maximum HP is now ${mx}`)})}
  /* any condition, even ones that aren't official (Hidden, Raging…) */
  async function addOther(m){const s=st(m),v=await askText("Track something else",`A state that matters in this fight but isn't an official condition.`,OTHER.filter(x=>!s.cond.includes(x)),"e.g. Hidden");
    if(v&&!st(m).cond.includes(v))save(m,{cond:[...st(m).cond,v]})}
  /* compact live line for the party cards everyone can see */
  function liveHTML(m){const s=st(m),mx=maxOf(m,s),mm=manaMax(m);
    return `<div class="cb-pline"><span class="cb-pl">HP</span><div class="cb-bar hp"><i style="width:${pct(s.hp,mx)}%"></i></div><b>${s.hp}/${mx||"?"}</b>${s.tmp?`<span class="cb-tmp">+${s.tmp}</span>`:""}</div>
      ${mm?`<div class="cb-pline"><span class="cb-pl">MP</span><div class="cb-bar mp"><i style="width:${pct(s.mp,mm)}%"></i></div><b>${s.mp}/${mm}</b></div>`:""}
      ${s.conc||s.cond.length||s.hp===0?`<div class="cb-ptags">${s.conc?`<span class="badge gold">◉ ${esc(s.conc)}</span>`:""}${s.cond.map(c=>`<span class="badge red">${esc(c)}</span>`).join("")}${s.hp===0?'<span class="badge red">Down</span>':""}</div>`:""}`}

  /* mount: renders the sheet into host and keeps it updated */
  /* redraws keep whatever box is being typed in (another player's update must never wipe it) and the scroll position */
  function mount(host,m,o={}){const h={el:host,id:m.id,o,last:"",draw(){const mm=byId(h.id);if(!mm)return;
      /* never swap the page out from under a finger: wait until the tap/click has finished, then draw */
      if(h.down&&Date.now()-h.downAt<4000){h.pending=true;setTimeout(()=>h.pending&&h.draw(),4100);return}h.down=false;h.pending=false;const f=document.activeElement,typing=f&&host.contains(f)&&/^(INPUT|TEXTAREA)$/.test(f.tagName)&&f.dataset.c&&f.type!=="checkbox";
      const sel=typing?`${f.tagName.toLowerCase()}[data-c="${f.dataset.c}"]${f.dataset.v!=null?`[data-v="${f.dataset.v}"]`:""}`:null,val=typing?f.value:null;let ss=null;try{ss=typing&&f.selectionStart}catch(e){}
      const sc=host.scrollTop,wy=window.scrollY;const html=sheetHTML(mm,h.o);if(html===h.last&&host.firstChild)return;h.last=html;host.innerHTML=html;host.scrollTop=sc;if(h.o.char)Sheet.after(host,h);if(window.scrollY!==wy)window.scrollTo(0,wy);
      if(sel){const i=host.querySelector(sel);if(i){i.value=val;i.focus({preventScroll:true});try{if(ss!=null)i.setSelectionRange(ss,ss)}catch(e){}}}}};
    host.addEventListener("pointerdown",()=>{h.down=true;h.downAt=Date.now()},true);
    const up=()=>{if(!h.down)return;h.down=false;if(h.pending)setTimeout(()=>{if(!h.down&&h.pending)h.draw()},60)};
    addEventListener("pointerup",up,true);addEventListener("pointercancel",up,true);
    hosts.add(h);h.draw();
    host.addEventListener("toggle",e=>{if(e.target.matches?.("[data-inv]"))h.o.inv=e.target.open},true);
    host.onkeydown=e=>{if(e.key!=="Enter")return;const c=e.target.dataset?.c;if(c==="inew"||c==="inewq"){e.preventDefault();host.querySelector('[data-c="iadd"]')?.click()}else if(c==="iname"||c==="iqty"||c==="coin")e.target.blur()};
    host.oninput=e=>{const mm=byId(h.id);if(mm&&h.o.char)Sheet.input(mm,e.target,h)};
    host.onchange=e=>{const t=e.target,mm=byId(h.id);if(!mm)return;
      if(h.o.char&&Sheet.change(mm,t,h))return;
      if(invChange(mm,t))return;
      if(t.dataset.c==="addcond"&&t.value==="__other"){t.value="";addOther(mm);return}
      if(t.dataset.c==="addcond"&&t.value){const s=st(mm);save(mm,{cond:[...s.cond,t.value]})}};
    host.onclick=e=>{const b=e.target.closest("[data-c]");if(!b)return;const a=b.dataset.c,v=b.dataset.v,mm=byId(h.id);if(!mm)return;if(h.o.char&&Sheet.act(mm,a,v,b,h))return;const s=st(mm);
      const amt=()=>{const i=host.querySelector('[data-c="amt"]'),n=Math.floor(+i.value);if(!(n>0)){toast("Type an amount first");i.focus();return 0}i.value="";return n};
      if(a==="hp1"){+v<0?damage(mm,1):heal(mm,1)}else if(a==="dmg"){const n=amt();if(n)damage(mm,n)}else if(a==="heal"){const n=amt();if(n)heal(mm,n)}else if(a==="tmp"){const n=amt();if(n)temp(mm,n)}else if(a==="maxadj")maxAdj(mm)
      else if(a==="iedit"){invEditing.has(mm.id)?invEditing.delete(mm.id):invEditing.add(mm.id);refresh()}else if(a==="iinfo")Sheet.itemInfo(mm,+v);else if(/^(iadd|iq|irm|iweap|ipaste)$/.test(a))invAct(mm,a,v,host)
      else if(a==="mp")save(mm,{mp:Math.max(0,Math.min(manaMax(mm),s.mp+ +v))})
      else if(a==="ds"){const [k,i]=v.split(":").map(Number),d=[...s.ds];d[k]=d[k]>i?i:i+1;save(mm,{ds:d})}
      else if(a==="endconc")save(mm,{conc:null,chk:null});else if(a==="kept")save(mm,{chk:null});else if(a==="lost"){toast(`Concentration on ${s.conc} ends`);save(mm,{conc:null,chk:null})}
      else if(a==="rmcond")save(mm,{cond:s.cond.filter(c=>c!==v)});else if(a==="condinfo")condInfo(v)
      else if(a==="spell")spellView(mm,+v);else if(a==="cast")castPick(mm,+v)
      else if(a==="addsp")addSpell(mm);else if(a==="prepsp")prepModal(mm);else if(a==="editsp"){h.o.edit=!h.o.edit;h.draw()}
      else if(a==="rmsp"){const L=spells(mm).slice();L.splice(+v,1);setSpells(mm,L)}
      else if(a==="foundx"){setSheet(mm,{hide:[...hideOf(mm),"spell:"+String(v).toLowerCase()]});toast(`${v} won't be suggested again`)}
      else if(a==="addfound"){const F=found(mm),pick=v==="*"?F:F.filter(x=>x.id===v);setSpells(mm,[...spells(mm),...pick.map(x=>{const u=x.lvl>0&&useFromSheet(mm,x.name);return u?{id:x.id,use:u}:{id:x.id}})])}
      else if(/^(addres|resedit|resrm|addresfound|resfoundx|respip|resstep)$/.test(a))resAct(mm,a,b);else if(a==="editres"){h.o.redit=!h.o.redit;h.draw()}
      else if(a==="rest")longRest(mm);else if(a==="srest")shortRest(mm);else if(a==="switch"){lsSet("ygh.myPc","");App.render()}};
    return h}
  function unmountGone(){hosts.forEach(h=>{if(!h.el.isConnected)hosts.delete(h)})}
  function refresh(){document.querySelectorAll("[data-pclive]").forEach(el=>{const m=byId(el.dataset.pclive);if(m)el.innerHTML=liveHTML(m)});document.querySelectorAll("[data-reslist]").forEach(el=>{const m=byId(el.dataset.reslist);if(m)el.outerHTML=resEditHTML(m)});document.querySelectorAll("[data-splist]").forEach(el=>{const m=byId(el.dataset.splist);if(m)el.outerHTML=listHTML(m,!!el.dataset.sprmlist)});unmountGone();hosts.forEach(h=>h.draw());widgets.forEach(w=>{if(!w.isConnected)widgets.delete(w);else drawWidget(w)})}

  /* pickers / modals */
  function condInfo(c){const d=CO[c];if(!d&&!SP)load().then(()=>condInfo(c)).catch(e=>toast(e.message));
    else modal(`<h2>${esc(c)}</h2><div class="cb-rules">${d?rulesHTML(d):CONDS.includes(c)?'<p class="muted">No rules text for this one.</p>':'<p class="muted">Not an official condition: it\'s something you\'re tracking yourself. Ask the DM how it works in this fight.</p>'}</div><p class="cb-lic muted">${esc(LIC)}</p><div class="actions"><button class="btn" data-close>Close</button></div>`,"cb-modal").el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))e.currentTarget.remove()})}
  function spellCard(sp){const tags=[sp.lvl?`${ORD[sp.lvl]}-level ${sp.school||""}`:`${sp.school||""} cantrip`,sp.conc&&"Concentration",sp.rit&&"Ritual"].filter(Boolean);
    return `<h2>${esc(sp.name)}</h2><div class="muted">${esc(tags.join(" · "))}${sp.src?` · ${esc(sp.src==="2024"||sp.src==="2014"?sp.src+" rules":sp.src)}`:" · custom"}</div>
      <div class="cb-spstats">${[["Casting time",sp.time],["Range",sp.range],["Components",[sp.comp,sp.mat&&`(${sp.mat})`].filter(Boolean).join(" ")],["Duration",sp.dur]].filter(x=>x[1]).map(([k,v])=>`<div><b>${k}</b>${esc(v)}</div>`).join("")}</div>
      ${(()=>{const bk=Book.get(sp.name,null,"spell");return bk?`<div class="cb-rules">${rulesHTML(bk.t)}</div><p class="cb-lic muted">${esc(Book.label(bk))}</p>`:""})()||`<div class="cb-rules">${rulesHTML(sp.desc||"")}${sp.hi?`<div class="rb-sec"><div class="rb-h">${sp.src==="2014"?"At Higher Levels":"Using a Higher-Level Spell Slot"}</div>${rulesHTML(sp.hi,{nolead:1})}</div>`:""}</div>${sp.src?`<p class="cb-lic muted">${esc(LIC)}</p>`:""}`}`}
  function spellView(m,i){const e0=spells(m)[i],sp=spellOf(e0);if(!sp)return;const u=e0.use||{},mode=u.atwill?"atwill":u.n!=null?"uses":"mana";
    const w=modal(`${spellCard(sp)}
      <details class="cb-how"><summary><b>How ${esc(m.name)} casts it:</b> ${esc(e0.use?useLabel(m,e0.use):sp.lvl?"with mana":"at will (cantrip)")}</summary>
        <p class="muted">For spells from a feat, species or class feature (Magic Initiate, Fey Touched, an Aarakocra's Gust of Wind…) that are cast for free a few times per rest.</p>
        <div class="cb-howrow"><select data-h="mode"><option value="mana"${mode==="mana"?" selected":""}>${sp.lvl?"Mana (normal)":"At will (cantrip)"}</option><option value="uses"${mode==="uses"?" selected":""}>Free, limited uses</option><option value="atwill"${mode==="atwill"?" selected":""}>Free, at will</option></select>
          <span data-h="usebox"${mode==="uses"?"":" hidden"}><select data-h="n">${[1,2,3,4,5,6].map(n=>`<option${u.n===n?" selected":""}>${n}</option>`).join("")}<option value="pb"${u.n==="pb"?" selected":""}>Proficiency bonus (${pbOf(m)})</option></select> per
            <select data-h="rest"><option value="long">long rest</option><option value="short"${u.rest==="short"?" selected":""}>short or long rest</option></select>
            ${manaMax(m)&&sp.lvl?`<label class="inline"><input type="checkbox" data-h="mana"${u.mana?" checked":""}> can also use mana</label>`:""}</span>
          <button class="btn small primary" data-k="how">Save</button></div></details>
      <div class="actions"><button class="btn primary" data-k="cast">Cast</button><button class="btn" data-close>Close</button></div>`,"cb-modal");
    {const bk=Book.get(sp.name,null,"spell"),cr=w.el.querySelector(".cb-rules");if(cr)Review.add(cr,bk?{key:Review.bk(bk),src:"book",what:"Spell",label:Book.label(bk),ctx:"Spell: "+sp.name,text:bk.t}:sp.src==="2024"||sp.src==="2014"?{key:`srd:spell|${sp.name}|${sp.src}`,src:"srd",what:"Spell",label:sp.src+" free rules",ctx:"Spell: "+sp.name,text:[sp.time,sp.range,sp.comp,sp.dur,sp.desc,sp.hi].join("|")}:{key:`sheet:${m.id}|spell|${sp.name}`,src:"sheet",what:"Custom spell",label:m.name+"'s spell list",ctx:`${m.name}: ${sp.name}`,text:[sp.time,sp.range,sp.dur,sp.desc].join("|")},"afterend")}
    const q=k=>w.el.querySelector(`[data-h="${k}"]`);q("mode").onchange=()=>{q("usebox").hidden=q("mode").value!=="uses"};
    w.el.addEventListener("click",ev=>{if(ev.target.closest("[data-close]"))w.close();else if(ev.target.closest('[data-k="cast"]')){w.close();castPick(m,i)}
      else if(ev.target.closest('[data-k="how"]')){const L=spells(m).slice(),e=Object.assign({},L[i]),md0=q("mode").value;
        if(md0==="mana")delete e.use;else if(md0==="atwill")e.use={atwill:1};else e.use={n:q("n").value==="pb"?"pb":+q("n").value,rest:q("rest").value,mana:!!q("mana")?.checked};
        L[i]=e;setSpells(m,L);w.close();toast(`${sp.name}: ${e.use?useLabel(m,e.use):"cast with mana"}`)}})}
  function castPick(m,i){const e=spells(m)[i],sp=spellOf(e);if(!sp)return;const ml=maxLv(m),s=st(m),u=e.use;
    if(u&&u.atwill)return cast(m,sp,sp.lvl,e);
    const free=u&&u.n!=null&&useLeft(m,e,s)>0,manaOk=(!u||u.mana)&&sp.lvl>0&&manaMax(m);
    if(u&&u.n!=null&&!manaOk)return cast(m,sp,sp.lvl,e);
    if(!free&&(sp.lvl===0||sp.lvl>=ml||!manaMax(m)))return cast(m,sp,sp.lvl);
    const w=modal(`<h2>Cast ${esc(sp.name)}</h2><p class="muted">${free?`Use a free cast (${useLeft(m,e,s)} left), or pick a level to pay with mana.`:"Pick the spell level."} You have ${s.mp} mana.</p><div class="cb-lvpick">${free?`<button class="btn primary" data-free>Free cast<br><small>${useLeft(m,e,s)} left</small></button>`:""}${Array.from({length:ml-sp.lvl+1},(_,k)=>sp.lvl+k).map(l=>`<button class="btn${s.mp<cost(l)?" ghost":" primary"}" data-l="${l}">Level ${l}<br><small>${cost(l)} mana</small></button>`).join("")}</div>${sp.hi?`<p class="cb-hint">${md(sp.hi)}</p>`:""}<div class="actions"><button class="btn" data-close>Cancel</button></div>`,"cb-modal");
    w.el.addEventListener("click",ev=>{const b=ev.target.closest("[data-l]");if(b){w.close();cast(m,sp,+b.dataset.l)}else if(ev.target.closest("[data-free]")){w.close();cast(m,sp,sp.lvl,e)}else if(ev.target.closest("[data-close]"))w.close()})}
  /* spell names found in the sheet's features / notes / import that aren't on the list yet */
  function found(m){if(!SP)return [];const have=new Set([...spells(m).map(e=>(spellOf(e)?.name||e.name||"").toLowerCase()),...hideOf(m).filter(x=>x.startsWith("spell:")).map(x=>x.slice(6))]);const txt=" "+[Choices.text(m,"features",P(m).features),String(P(m).attacks||"").split("\n").map(l=>l.split("|")[0]).join(", "),m.notes,(P(m).importSpells||[]).join(", ")].join(" ")+" ";
    const pref=edPref(m),out=[],seen=new Set();
    SP.forEach(s=>{const k=s.name.toLowerCase();if(have.has(k)||seen.has(k)||k.length<4)return;
      if(new RegExp(`[^\\p{L}]${s.name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?![\\p{L}])${/\s/.test(s.name)?"":"(?! [a-z])"}`,"u").test(txt)){seen.add(k);out.push(SP.find(x=>x.name===s.name&&x.src===pref)||s)}});return out}
  const edPref=m=>edOf(m);
  /* "Fire Bolt, Shield\n1st level: Magic Missile (prepared)…" → SRD matches (edition preferred) + names it couldn't find */
  function parseList(m,txt,ed){const have=new Set(spells(m).map(e=>e.id)),out=[],miss=[],seen=new Set();
    String(txt||"").split(/[\n,;•·]+/).map(x=>x.replace(/^\s*[-*•\d.)]+\s*/,"").replace(/^[^:]{0,24}(level|cantrips?|spells?)[^:]{0,12}:\s*/i,"").replace(/\(.*?\)|\[.*?\]/g,"").replace(/\s+/g," ").trim())
      .filter(x=>x&&x.length>1&&!/^(cantrips?|\d+(st|nd|rd|th)[- ]level( spells)?|level \d+|spells?( known| prepared)?)$/i.test(x)).forEach(x=>{const k=x.toLowerCase().replace(/[’']/g,"'");if(seen.has(k))return;seen.add(k);
        const look=n=>SP.filter(s=>s.name.toLowerCase().replace(/[’']/g,"'")===n);let L=look(k);if(!L.length)L=look(k.replace(/^\w+'s\s+/,"")); /* SRD drops the wizard's name: Tasha's Hideous Laughter → Hideous Laughter */
        const s=L.find(z=>z.src===ed)||L[0];if(!s){miss.push(x);return}if(!have.has(s.id)){have.add(s.id);out.push(s)}});return {out,miss}}
  function addSpell(m,pasteOpen){let q="",ed=edPref(m),mine=true;const cls=(String(m.ancestry||"").match(/\b(Artificer|Bard|Cleric|Druid|Paladin|Ranger|Sorcerer|Warlock|Wizard)\b/i)||[])[1];const Cls=cls&&cls[0].toUpperCase()+cls.slice(1).toLowerCase();
    const w=modal(`<h2>Add a spell to ${esc(m.name)}</h2><div class="cb-addbar"><input type="search" data-k="q" placeholder="Search spells…" autocomplete="off">
      <div class="seg">${["2024","2014"].map(e=>`<button class="btn small${e===ed?" on":""}" data-ed="${e}">${e} rules</button>`).join("")}</div>${Cls?`<label class="inline"><input type="checkbox" data-k="mine" checked> ${esc(Cls)} spells only</label>`:""}</div>
      <div class="cb-results"><p class="muted">Loading the spell list…</p></div>
      <details class="cb-custom cb-paste"${pasteOpen?" open":""}><summary>📋 Paste a list of spells</summary><p class="muted">One per line or separated by commas; level headings and notes in brackets are ignored. Rules fill in automatically.</p>
        <textarea data-k="list" rows="6" style="width:100%" placeholder="Fire Bolt, Mage Hand&#10;1st level: Shield, Magic Missile, Detect Magic"></textarea><div class="actions"><button class="btn primary" data-k="paste">Add these spells</button></div><div class="cb-pres"></div></details>
      <details class="cb-custom"><summary>Not on the list? Type it in</summary><div class="grid">
        <label class="wide">Name <input data-f="name"></label><label>Level <input type="number" min="0" max="9" data-f="lvl" value="1"></label><label>Casting time <input data-f="time" placeholder="Action"></label>
        <label>Range <input data-f="range" placeholder="60 feet"></label><label>Duration <input data-f="dur" placeholder="Instantaneous"></label>
        <label class="inline"><input type="checkbox" data-f="conc"> Concentration</label><label class="inline"><input type="checkbox" data-f="rit"> Ritual</label></div>
        <label>What it does <span class="muted">(your own short summary)</span><textarea data-f="desc" rows="4"></textarea></label><div class="actions"><button class="btn primary" data-k="custom">Add this spell</button></div></details>
      <div class="actions"><button class="btn" data-close>Done</button></div>`,"cb-modal cb-addm");
    const R=w.el.querySelector(".cb-results");
    const draw=()=>{if(!SP){R.innerHTML='<p class="muted">Loading the spell list…</p>';return}const have=new Set(spells(m).map(e=>e.id)),qq=q.toLowerCase();
      const L=SP.filter(s=>s.src===ed&&(!qq||s.name.toLowerCase().includes(qq))&&(!mine||!Cls||(s.cls||[]).includes(Cls))).sort((a,b)=>a.lvl-b.lvl||a.name.localeCompare(b.name)).slice(0,60);
      R.innerHTML=L.length?L.map(s=>`<div class="cb-res"><button class="cb-spn" data-info="${s.id}">${esc(s.name)} <span class="muted">${s.lvl?ORD[s.lvl]:"cantrip"}${s.conc?" · C":""}</span></button>${have.has(s.id)?'<span class="badge leaf">Added</span>':`<button class="btn small primary" data-add="${s.id}">＋ Add</button>`}</div>`).join(""):'<p class="muted">No spells match. You can type it in below.</p>'};
    load().then(draw).catch(e=>{R.innerHTML=`<p class="muted">${esc(e.message)}</p>`});
    w.el.addEventListener("input",e=>{if(e.target.dataset.k==="q"){q=e.target.value;draw()}});
    w.el.addEventListener("change",e=>{if(e.target.dataset.k==="mine"){mine=e.target.checked;draw()}});
    w.el.addEventListener("click",e=>{const t=e.target.closest("[data-close],[data-ed],[data-add],[data-info],[data-k]");if(!t)return;
      if(t.dataset.close!=null)w.close();else if(t.dataset.ed){ed=t.dataset.ed;w.el.querySelectorAll("[data-ed]").forEach(b=>b.classList.toggle("on",b===t));draw()}
      else if(t.dataset.add){const s0=SPI[t.dataset.add],u=s0.lvl>0&&useFromSheet(m,s0.name);setSpells(m,[...spells(m),Object.assign({id:t.dataset.add},u?{use:u}:{},casterType(m)==="book"&&s0.lvl>0&&!u?{prep:false}:{})]);draw();toast(`${SPI[t.dataset.add].name} added`)}
      else if(t.dataset.info){const v=modal(spellCard(SPI[t.dataset.info])+'<div class="actions"><button class="btn" data-close>Back</button></div>',"cb-modal");v.el.addEventListener("click",ev=>{if(ev.target.closest("[data-close]"))v.close()})}
      else if(t.dataset.k==="paste"){if(!SP)return toast("The spell list is still loading");const {out,miss}=parseList(m,w.el.querySelector('[data-k="list"]').value,ed);
        const book=casterType(m)==="book";setSpells(m,[...spells(m),...out.map(s=>{const u=s.lvl>0&&useFromSheet(m,s.name);return Object.assign({id:s.id},u?{use:u}:{},book&&s.lvl>0&&!u?{prep:false}:{})})]);draw();
        w.el.querySelector(".cb-pres").innerHTML=`<p>${out.length?`<b>Added ${out.length}:</b> ${esc(out.map(s=>s.name).join(", "))}.`:"Nothing new to add."}</p>${miss.length?`<p class="muted">Not in the free rules (type these in below, with your own short summary): ${miss.map(x=>`<button class="btn small" data-k="fill" data-v="${esc(x)}">＋ ${esc(x)}</button>`).join(" ")}</p>`:""}`;
        if(out.length)toast(`${out.length} spell${out.length>1?"s":""} added`)}
      else if(t.dataset.k==="fill"){const d=w.el.querySelectorAll("details.cb-custom")[1];d.open=true;d.querySelector('[data-f="name"]').value=t.dataset.v;d.querySelector('[data-f="lvl"]').focus();d.scrollIntoView({block:"nearest"})}
      else if(t.dataset.k==="custom"){const f=k=>w.el.querySelector(`[data-f="${k}"]`),name=f("name").value.trim();if(!name)return toast("Give it a name");
        const sp={id:"c:"+uid(),name,lvl:Math.max(0,Math.min(9,+f("lvl").value||0)),time:f("time").value.trim(),range:f("range").value.trim(),dur:f("dur").value.trim(),conc:f("conc").checked?1:0,rit:f("rit").checked?1:0,desc:f("desc").value.trim()};
        setSpells(m,[...spells(m),sp]);["name","time","range","dur","desc"].forEach(k=>f(k).value="");toast(`${name} added`)}})}

  /* ---------- player tab ---------- */
  function playerTab(el){const L=PCs.list(),id=lsGet("ygh.myPc",""),m=id&&L.find(x=>x.id===id);
    if(!m){el.innerHTML=`<div class="cb-who"><h2>Who are you playing?</h2><p class="muted">Pick once; this device remembers it.</p><div class="cb-whos">${L.map(x=>`<button class="cb-whob" data-who="${x.id}">${x.pc?.portrait?`<img src="${esc(x.pc.portrait)}" alt="">`:""}<b>${esc(x.name)}</b><span class="muted">${esc(x.ancestry||"")}</span></button>`).join("")||'<p class="muted">The party hasn\'t been entered yet.</p>'}</div></div>`;
      el.onclick=e=>{const b=e.target.closest("[data-who]");if(b){lsSet("ygh.myPc",b.dataset.who);App.render()}};return}
    el.onclick=null;const host=document.createElement("div");el.append(host);mount(host,m,{switch:true})}
  /* full sheet as a pop-up (DM, or from a party card) */
  /* DM: the same Character screen the player sees (modes, rules pop-ups, gear, notes…), in a pop-up */
  function openSheet(m){const w=modal("","pc-modal cb-sheetm ch-modal");const host=w.el.querySelector(".qs-box");mount(host,m,{char:true,inv:true,close:true,ro:!isDM()&&m.id!==lsGet("ygh.myPc","")});
    host.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()})}

  /* ---------- DM: Party status (Home widget) ---------- */
  const widgets=new Set();
  function partyEl(){const d=document.createElement("div");d.className="cb-party";widgets.add(d);drawWidget(d);
    d.addEventListener("click",e=>{const b=e.target.closest("[data-pw]");if(!b)return;const m=byId(b.closest("[data-pcrow]").dataset.pcrow);if(!m)return;
      if(b.dataset.pw==="open")return openSheet(m);const i=b.closest("[data-pcrow]").querySelector("input"),n=Math.floor(+i.value)||1;
      i.value="";(b.dataset.pw==="dmg"?damage:heal)(m,n)});
    return d}
  function drawWidget(d){const L=PCs.list();if(d.contains(document.activeElement)&&document.activeElement.tagName==="INPUT")return; // don't wipe a number mid-typing
    d.innerHTML=L.length?L.map(m=>{const s=st(m),mx=maxOf(m,s),mm=manaMax(m);
      return `<div class="cb-prow${s.hp===0?" down":""}" data-pcrow="${m.id}"><button class="cb-pname" data-pw="open" title="Open the combat sheet">${esc(m.name)}</button>
        <div class="cb-pstat"><div class="cb-pline"><span class="cb-pl">HP</span><div class="cb-bar hp"><i style="width:${pct(s.hp,mx)}%"></i></div><b>${s.hp}/${mx||"?"}</b>${s.tmp?`<span class="cb-tmp">+${s.tmp}</span>`:""}</div>
          ${mm?`<div class="cb-pline"><span class="cb-pl">MP</span><div class="cb-bar mp"><i style="width:${pct(s.mp,mm)}%"></i></div><b>${s.mp}/${mm}</b></div>`:""}
          <div class="cb-ptags">${resList(m).map(r=>{const mx=resMax(m,r),l=Math.max(0,mx-(+s.rused[r.id]||0));return `<span class="badge${l?"":" red"}">${esc(r.name)} ${l}/${mx}</span>`}).join("")}${s.conc?`<span class="badge gold">◉ ${esc(s.conc)}</span>`:""}${s.chk?`<span class="badge red">Con save DC ${s.chk.dc}</span>`:""}${s.cond.map(c=>`<span class="badge red">${esc(c)}</span>`).join("")}${s.hp===0?`<span class="badge">Death saves ✔${s.ds[0]} ✖${s.ds[1]}</span>`:""}</div></div>
        <div class="cb-pq"><input type="number" inputmode="numeric" min="1" placeholder="1" aria-label="Amount (blank = 1)" title="Blank = 1"><button class="btn small cb-dmg" data-pw="dmg" title="Damage">−</button><button class="btn small cb-heal" data-pw="heal" title="Heal">+</button></div></div>`}).join("")
      :'<p class="muted">Add the party in Guild → Members (type Active PC).</p>'}

  /* internals for the player character screen (charsheet.js) */
  const K={invList,coinsOf,actsOf,edOf,swapEd,spellEd,hpBlock,manaBlock,condBlock,st,save,maxOf,manaMax,maxLv,cost,spells,spellOf,spellRow,ready,resList,resMax,resBlock,spellsBlock,invBlock,concBlock,setSheet,notesOf,applyEdit,damage,heal,temp,maxAdj,addOther,condInfo,longRest,shortRest,load,pips,liveHTML,CONDS,mount,byId,P,overlay,refresh};
  return {spellCard,bookSpells,K,overlay,notesOf,setSheet,liveHTML,invList,coinsOf,resEditHTML,resEditAct,resList,setRes,resForm,resFromSheet,resMax,casterType,addSpell,prepModal,listHTML,spellView,condInfo,start,load,spells,setSpells,manaMax,casterLevel,playerTab,openSheet,partyEl,found,refresh,_st:st,_sim:{pc:v=>{live=v||{};refresh()},sp:v=>{liveSp=v||{};adopt();overlay();refresh()}}};
})();
