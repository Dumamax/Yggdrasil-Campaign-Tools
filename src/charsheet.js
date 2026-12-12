/* ===== SHEET: the player's Character tab (p-char) =====
   One screen that changes with the table: EXPLORING (stats, skills, features, gear, spells, notes) and COMBAT (damage pad, saves,
   everything you can do grouped by Action / Bonus action / Reaction, the party). It switches to Combat when the DM starts round 1
   on the Home initiative tracker (Live.initOn) and back when they end it; busy players get a banner instead (Attn). The player's
   pill flips it by hand. Always on top: the strip (name, mode, AC, HP/mana bars, concentration, conditions); the portrait only
   shows on wide screens. Per-device choices in ygh.sheet: group "action"|"kind" (combat layout), nav "page"|"tabs" (exploring),
   tab (open tab in tabs mode). Rendering + all HP/spell/resource actions go through Combat.K (combat.js); this file adds the
   layouts, the who-are-you picker, player editing (edits ride in pcspells/<id>.edit; DM devices keep + log them: Combat.overlay)
   and private notes (pcspells/<id>.notes; the DM reads/edits them on the PC's full card). */
const Sheet=(()=>{
  const K=()=>Combat.K,PC=()=>PCs.calc;
  const feats=m=>Choices.text(m,"features",K().P(m).features);   /* features as shown: class choices swapped in (choices.js) */
  const pref=Object.assign({group:"action",nav:"page",tab:"skills",words:"short"},lsGet("ygh.sheet",{}));
  const savePref=()=>lsSet("ygh.sheet",pref);
  /* sheet rows keep the short sheet wording unless this device chose "Spelled out"; pop-ups always spell it out */
  const pl=t=>pref.words==="plain"?PCs.plain(t):String(t||"");
  const SECS0=[["skills","Skills"],["features","Features"],["gear","Gear"],["spells","Spells"],["notes","Notes"]];let SECS=SECS0;
  /* the standard actions anyone can take (2024 rules, summarised in our own words) */
  const STD={Attack:"Make one attack with a weapon or an Unarmed Strike. Features like Extra Attack let you make more than one.",
    Dash:"Gain extra movement this turn equal to your Speed.",
    Disengage:"Your movement doesn't provoke Opportunity Attacks for the rest of the turn.",
    Dodge:"Until the start of your next turn, attack rolls against you have Disadvantage if you can see the attacker, and you make Dexterity saving throws with Advantage. You lose this if you're Incapacitated or your Speed is 0.",
    Help:"Give an ally Advantage on their next ability check with a skill or tool you're proficient in, or distract an enemy within 5 feet of you so the next attack roll an ally makes against it has Advantage. Either benefit is lost if not used before the start of your next turn.",
    Hide:"While heavily obscured or behind three-quarters or total cover, and out of any enemy's line of sight, make a DC 15 Dexterity (Stealth) check. On a success you have the Invisible condition until you make noise, attack, cast a spell with a Verbal component, or someone finds you.",
    Influence:"Try to sway a creature's attitude: a Charisma check (Deception, Intimidation, Performance or Persuasion) or Wisdom (Animal Handling) for a beast. The DM decides what's possible.",
    Magic:"Cast a spell that takes an action, use a magic item, or use a magical feature that needs the Magic action.",
    Ready:"Pick a trigger you can perceive and an action (or your movement) to take when it happens. When it does, you may use your Reaction to do it. A readied spell must be cast now and held with Concentration.",
    Search:"Make a Wisdom check to notice something: Insight, Medicine, Perception or Survival.",
    Study:"Make an Intelligence check to recall or work something out: Arcana, History, Investigation, Nature or Religion.",
    Utilize:"Use a nonmagical object: open a door, pull a lever, drink a potion…",
    "Opportunity attack":"When a creature you can see leaves your reach, you can use your Reaction to make one melee attack against it, just before it leaves.",
    "Unarmed Strike":"Choose one: Damage (attack roll with Strength + proficiency; 1 + Strength modifier bludgeoning), Grapple, or Shove against a creature no more than one size larger than you (the target makes a Strength or Dexterity save against DC 8 + Strength modifier + proficiency bonus, or is Grappled / pushed 5 feet or knocked Prone)."};
  const ACTIONS24=Object.keys(STD).slice(0,12).map(n=>`<button class="ch-stdb" data-c="stdact" data-n="${n}">${n}</button>`).join(" · ");
  /* SRD 5.2 weapons table: name | S simple, SR simple ranged, M martial, MR martial ranged | damage | properties | mastery */
  const WEAP="Club|S|1d4 bludgeoning|Light|Slow\nDagger|S|1d4 piercing|Finesse, Light, Thrown (20/60)|Nick\nGreatclub|S|1d8 bludgeoning|Two-Handed|Push\nHandaxe|S|1d6 slashing|Light, Thrown (20/60)|Vex\nJavelin|S|1d6 piercing|Thrown (30/120)|Slow\nLight Hammer|S|1d4 bludgeoning|Light, Thrown (20/60)|Nick\nMace|S|1d6 bludgeoning||Sap\nQuarterstaff|S|1d6 bludgeoning|Versatile (1d8)|Topple\nSickle|S|1d4 slashing|Light|Nick\nSpear|S|1d6 piercing|Thrown (20/60), Versatile (1d8)|Sap\nDart|SR|1d4 piercing|Finesse, Thrown (20/60)|Vex\nLight Crossbow|SR|1d8 piercing|Ammunition (80/320, bolt), Loading, Two-Handed|Slow\nShortbow|SR|1d6 piercing|Ammunition (80/320, arrow), Two-Handed|Vex\nSling|SR|1d4 bludgeoning|Ammunition (30/120, bullet)|Slow\nBattleaxe|M|1d8 slashing|Versatile (1d10)|Topple\nFlail|M|1d8 bludgeoning||Sap\nGlaive|M|1d10 slashing|Heavy, Reach, Two-Handed|Graze\nGreataxe|M|1d12 slashing|Heavy, Two-Handed|Cleave\nGreatsword|M|2d6 slashing|Heavy, Two-Handed|Graze\nHalberd|M|1d10 slashing|Heavy, Reach, Two-Handed|Cleave\nLance|M|1d10 piercing|Heavy, Reach, Two-Handed (unless mounted)|Topple\nLongsword|M|1d8 slashing|Versatile (1d10)|Sap\nMaul|M|2d6 bludgeoning|Heavy, Two-Handed|Topple\nMorningstar|M|1d8 piercing||Sap\nPike|M|1d10 piercing|Heavy, Reach, Two-Handed|Push\nRapier|M|1d8 piercing|Finesse|Vex\nScimitar|M|1d6 slashing|Finesse, Light|Nick\nShortsword|M|1d6 piercing|Finesse, Light|Vex\nTrident|M|1d8 piercing|Thrown (20/60), Versatile (1d10)|Topple\nWarhammer|M|1d8 bludgeoning|Versatile (1d10)|Push\nWar Pick|M|1d8 piercing|Versatile (1d10)|Sap\nWhip|M|1d4 slashing|Finesse, Reach|Slow\nBlowgun|MR|1 piercing|Ammunition (25/100, needle), Loading|Vex\nHand Crossbow|MR|1d6 piercing|Ammunition (30/120, bolt), Light, Loading|Vex\nHeavy Crossbow|MR|1d10 piercing|Ammunition (100/400, bolt), Heavy, Loading, Two-Handed|Push\nLongbow|MR|1d8 piercing|Ammunition (150/600, arrow), Heavy, Two-Handed|Slow\nMusket|MR|1d12 piercing|Ammunition (40/120, bullet), Loading, Two-Handed|Slow\nPistol|MR|1d10 piercing|Ammunition (30/90, bullet), Loading|Vex".split("\n").map(l=>{const [n,c,d,p,ms]=l.split("|");return {n,c,d,p,ms}});
  const weaponOf=name=>{let t=" "+norm(name).replace(/,\s*(light|heavy|hand)\b/,"").replace(/\b(crossbow)\s*,\s*(light|heavy|hand)/,"$2 $1")+" ";return WEAP.filter(w=>t.includes(" "+w.n.toLowerCase())).sort((a,b)=>b.n.length-a.n.length)[0]||null};
  /* weapon properties, 2024 wording summarised (the free 2024 rules data has masteries but not properties) */
  const PROP={Ammunition:"You need ammunition to attack at range; each attack uses one piece, and you can recover half of it after the fight. The range in brackets is normal/long; beyond normal range you have Disadvantage.",
    Finesse:"Use Strength or Dexterity for the attack and damage rolls (the same one for both).",Heavy:"You have Disadvantage on attacks with it unless your Strength (melee) or Dexterity (ranged) is 13 or higher.",
    Light:"After attacking with it as part of the Attack action, you can make one extra attack as a Bonus Action with a different Light weapon, without adding your ability modifier to its damage (unless it's negative).",
    Loading:"You fire only one piece of ammunition from it per action, bonus action or reaction, however many attacks you'd normally get.",Reach:"Adds 5 feet to your reach when you attack with it, and for Opportunity Attacks.",
    Thrown:"You can throw it to make a ranged attack, using the same ability as for a melee attack, and you can draw it as part of that attack. The range in brackets is normal/long.",Versatile:"Can be used one- or two-handed; the damage in brackets is for two hands.",
    "Two-Handed":"Needs two hands when you attack with it."};
  function stdInfo(n){const bk=Book.get(n,null,"rule");const w=modal(`<h2>${esc(n)}</h2><div class="cb-rules">${bk?rulesHTML(bk.t):`<p>${esc(STD[n]||"")}</p>`}</div>${Review.bar(bk?{key:Review.bk(bk),src:"book",what:"Book text",label:Book.label(bk),ctx:"Standard action: "+n,text:bk.t}:{key:"app:std|"+n,src:"app",what:"Our summary",label:"2024 rules, summarised",ctx:"Standard action: "+n,text:STD[n]||""})}<p class="cb-lic muted">${bk?esc(Book.label(bk)):"Summary of the 2024 rules (SRD 5.2, CC BY 4.0)."}</p><div class="actions"><button class="btn" data-close>Close</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()})}
  /* tap an attack: spell attacks open the spell, weapons show their table row plus property and mastery rules */
  function attInfo(m,name){const k=K(),a=PC().attacks(m).find(x=>x.n===name)||{n:name,h:"",d:""};
    const si=k.spells(m).findIndex(e=>norm(k.spellOf(e)?.name||e.name)===norm(name.replace(/\s*\(.*$/,"")));
    if(si>=0&&k.spellOf(k.spells(m)[si])){Combat.spellView(m,si);return}
    if(/unarmed/i.test(name)){stdInfo("Unarmed Strike");return}
    /* an attack that is a spell not (yet) in their list (e.g. Spiritual Weapon): show the spell, in their edition first */
    const base=name.replace(/\s*\(.*$/,"");
    k.load().catch(()=>{}).then(()=>{const sp=spellFor(m,base);
      if(!sp){gearInfo(m,{a});return}
      const w=modal(`<div class="ch-fline">${a.h?`<b>${esc(PCs.hitLabel(a.h))}</b> · `:""}${esc(PCs.plain(a.d||""))}</div>${Combat.spellCard(sp)}<p class="muted">${esc(base)} isn't in ${esc(m.name)}'s spell list.</p><div class="actions">${isDM()?'<button class="btn" data-addsp>＋ Add to spell list</button>':""}<button class="btn" data-close>Close</button></div>`,"cb-modal");
      w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]")){w.close();return}
        if(e.target.closest("[data-addsp]")){const L=k.spells(m).slice();L.push({id:sp.id});k.setSheet(m,{list:L});toast(`${sp.name} added to ${m.name}'s spells`);w.close()}})})}
  let shown=null,lastAuto=null,noteT=null;
  const wide=()=>!document.body.classList.contains("mobile");
  const sg=n=>(n>=0?"+":"")+n;
  const me=()=>{const id=lsGet("ygh.myPc","");return id?PCs.list().find(m=>m.id===id)||null:null};

  /* ---------- mode ---------- */
  const auto=()=>Live.initOn()?"combat":"explore";
  function mode(){if(shown==null){shown=auto();lastAuto=shown}return shown}
  function onInit(){const a=auto();if(lastAuto==null){lastAuto=a;return}if(a===lastAuto)return;lastAuto=a;if(shown===a)return;
    if(isDM()||UI.tab!=="p-char"||!document.querySelector(".ch")){shown=a;return}
    Attn.offer({key:"mode",text:a==="combat"?"⚔ <b>Combat started</b>: switch to the combat view?":"<b>Combat is over</b>: back to exploring?",go:()=>{shown=a;if(UI.tab!=="p-char"){UI.tab="p-char";saveUI();App.render()}else K().refresh();window.scrollTo(0,0)}})}

  /* ---------- sticky offsets: header bar, the initiative strip, then our strip and chip row ---------- */
  function tops(){const r=document.documentElement.style,tb=document.querySelector(".topbar"),is=$("#initStrip");
    const th=tb&&getComputedStyle(tb).position==="sticky"?tb.offsetHeight:0,ih=is&&!is.hidden?is.offsetHeight:0;
    r.setProperty("--topH",th+"px");r.setProperty("--isH",ih+"px");const s=document.querySelector(".ch-strip");if(s)r.setProperty("--chStripH",s.offsetHeight+"px")}
  let spyOff=0;
  function chipSpy(){if(Date.now()<spyOff)return;const row=document.querySelector(".ch-chips");if(!row)return;const lim=(row.getBoundingClientRect().bottom||0)+12;let cur=SECS[0][0];
    SECS.forEach(([k])=>{const s=document.getElementById("ch-"+k);if(s&&s.getBoundingClientRect().top<=lim)cur=k});
    row.querySelectorAll("[data-v]").forEach(b=>b.classList.toggle("on",b.dataset.v===cur))}

  /* ---------- who are you? ---------- */
  function whoHTML(){const L=PCs.list();
    return `<div class="cb-who"><h2>Who are you playing?</h2><p class="muted">Pick your character. This device remembers it; switch any time from ⚙ on your character screen.</p>
      <div class="cb-whos">${L.map(x=>`<button class="cb-whob" data-who="${x.id}">${x.pc?.portrait?`<img src="${esc(x.pc.portrait)}" alt="">`:""}<b>${esc(x.name)}</b><span class="muted">${esc(x.ancestry||"")}</span></button>`).join("")||'<p class="muted">The party hasn\'t been entered yet.</p>'}</div>
      <div class="actions"><button class="btn ghost" data-whodm>I'm the DM</button><button class="btn ghost" data-whoskip>Just looking around</button></div></div>`}
  function pick(id){lsSet("ygh.myPc",id);shown=null;UI.tab="p-char";saveUI();App.render();window.scrollTo(0,0)}
  function bindWho(el,close){el.addEventListener("click",e=>{const b=e.target.closest("[data-who]");if(b){close&&close();return pick(b.dataset.who)}
    if(e.target.closest("[data-whodm]")){close&&close();return dmGate()}if(e.target.closest("[data-whoskip]")){lsSet("ygh.whoSkip",1);close&&close()}})}
  function who(){const w=modal(whoHTML(),"cb-modal ch-whom");bindWho(w.el,w.close)}
  function tab(el){const m=me();
    if(!m){el.innerHTML=`<div class="ch-host">${whoHTML()}</div>`;bindWho(el);return}
    const host=document.createElement("div");host.className="ch-host";el.append(host);K().mount(host,m,{char:true,inv:true})}

  /* ---------- pieces ---------- */
  function strip(m,s,md,o={}){const p=K().P(m),hp=K().maxOf(m,s),mm=K().manaMax(m),pct=(a,b)=>b>0?Math.max(0,Math.min(100,a/b*100)):0;
    const art=p.body||p.portrait;
    return `<div class="ch-strip">${wide()?(art?`<button class="ch-artb" data-c="art" title="See the full picture">${PC().pic(m,"ch-pic")}</button>`:PC().pic(m,"ch-pic")):""}<div class="ch-sm">
      <div class="ch-r1">${wide()?"":art?`<button class="ch-artb ch-artb-s" data-c="art" title="See the full picture">${PC().pic(m,"ch-pic ch-pic-s")}</button>`:PC().pic(m,"ch-pic ch-pic-s")}<b class="ch-name">${esc(m.name)}</b><button class="ch-mode ${md}" data-c="mode" title="Switch view">${md==="combat"?"⚔ Combat":"Exploring"}</button><span class="ch-ac"><b>${p.ac||"—"}</b> AC</span>${isDM()?`<button class="ch-gear" data-c="present" title="Show ${esc(m.name)} on the players' screens" aria-label="Show players">📺</button><button class="ch-gear" data-c="goto" title="Open Guild → Members at this character" aria-label="Go to page">↗</button>`:""}${o.ro?"":'<button class="ch-gear" data-c="cset" aria-label="Settings">⚙</button>'}${o.close?'<button class="ch-gear" data-close aria-label="Close">✕</button>':""}</div>
      <button class="ch-bars" data-c="vitals" title="HP and mana">
        <span class="cb-pline"><span class="cb-pl">HP</span><span class="cb-bar hp"><i style="width:${pct(s.hp,hp)}%"></i></span><b>${s.hp}/${hp||"?"}</b>${s.tmp?`<span class="cb-tmp">+${s.tmp}</span>`:""}${s.mxa?`<span class="cb-mxa">max ${sg(s.mxa)}</span>`:""}</span>
        ${mm?`<span class="cb-pline"><span class="cb-pl">MP</span><span class="cb-bar mp"><i style="width:${pct(s.mp,mm)}%"></i></span><b>${s.mp}/${mm}</b></span>`:""}</button>
      <div class="ch-tags">${s.conc?`<span class="ch-conc">◉ ${esc(s.conc)} <button data-c="endconc" aria-label="End concentration">✕</button></span>`:""}${s.cond.map(c=>`<span class="cb-chip${K().CONDS.includes(c)?"":" own"}"><button class="cb-chipn" data-c="condinfo" data-v="${esc(c)}">${esc(c)}</button><button class="cb-x" data-c="rmcond" data-v="${esc(c)}" aria-label="Remove ${esc(c)}">✕</button></span>`).join("")}
        <select class="ch-addc" data-c="addcond" aria-label="Add a condition"><option value="">＋ Condition</option>${K().CONDS.filter(c=>!s.cond.includes(c)).map(c=>`<option>${c}</option>`).join("")}<option value="__other">Other (type your own)…</option></select></div></div></div>`}
  function savesHTML(m){const C0=PC();return `<div class="ch-saves">${C0.AB.map(a=>`<div class="ch-save${(C0_saves(m)).includes(a)?" prof":""}"><span>${C0.ABN[a]}</span><b>${sg(C0.save(m,a))}</b></div>`).join("")}</div>`}
  const C0_saves=m=>K().P(m).saves||[];
  function checkHTML(m,s){if(!s.chk)return "";const cb=PC().save(m,"con");
    return `<div class="cb-check ch-box"><b>Concentration check!</b> Constitution saving throw, DC ${s.chk.dc} <span class="muted">(your bonus ${sg(cb)})</span><div class="actions"><button class="btn small primary" data-c="kept">Kept it</button><button class="btn small danger" data-c="lost">Lost it</button></div></div>`}
  function deathHTML(s){if(s.hp!==0)return "";const pips=K().pips;
    return `<div class="ch-box cb-ds"><span>Death saves</span><span class="muted">Successes</span>${pips(s.ds[0],0,"ok")}<span class="muted">Failures</span>${pips(s.ds[1],1,"bad")}</div>`}
  function padHTML(){return `<div class="cb-pad ch-pad"><input type="number" inputmode="numeric" min="0" data-c="amt" placeholder="Amt" aria-label="Amount"><button class="btn cb-dmg" data-c="dmg">Damage</button><button class="btn cb-heal" data-c="heal">Heal</button><button class="btn" data-c="tmp" title="Temporary hit points">Temp</button><button class="btn" data-c="maxadj" title="Change maximum HP for a while">Max ±</button></div>`}
  /* everything the character can do: attacks (Action), ready spells by casting time, features that mention a bonus action/reaction */
  const kindOf=t=>{t=String(t||"").toLowerCase();return /bonus/.test(t)?"bonus":/reaction/.test(t)?"reaction":/action/.test(t)?"action":"long"};
  function doables(m,s){const k=K(),att=PC().attacks(m),attN=new Set(att.map(a=>a.n.toLowerCase())),G={action:[],bonus:[],reaction:[],free:[],long:[]};
    att.forEach(a=>G.action.push(attRow(a)));
    k.spells(m).forEach((e,i)=>{if(!k.ready(m,e))return;const sp=k.spellOf(e);if(!sp){G.action.push(k.spellRow(m,e,i,s));return}
      if(sp.lvl===0&&attN.has(sp.name.toLowerCase()))return; /* the attack line already covers this cantrip */
      G[kindOf(sp.time)].push(k.spellRow(m,e,i,s))});
    actItems(m).forEach(x=>{if(G[x.g])G[x.g].push(featRow(x))});
    return G}
  /* which turn slot a feature uses: the sheet's own words first, then the free rules text (works for any SRD class or species) */
  const FREE_RE=/\b(no action required|free action|no action|take one additional action|when you cast a spell,? you can spend|once (?:per|on each of your) turns?,? when you hit|sneak attack)\b/i;
  function slotOf(t,rules){t=String(t||"");if(/^\s*metamagic\b/i.test(t))return "free";const hits=[["bonus",/\bbonus action\b/i],["reaction",rules?/\b(as a|use your|take a|your|a) reaction\b/i:/\breaction\b/i],["action",rules?/\b(magic action|as an action|take an action|use an action|utilize action)\b/i:/^$/]]
      .map(([g,re])=>[g,t.search(re)]).filter(x=>x[1]>=0).sort((a,b)=>a[1]-b[1]);return hits.length?hits[0][0]:FREE_RE.test(t)?"free":null}
  let ftAsked=false;
  /* every feature or resource that belongs in a turn slot: {n,d,g,own?,id?,auto} after the player's own moves and additions */
  function actItems(m){const k=K(),A=k.actsOf(m),seen=new Set(),out=[];
    if(!FT&&!ftAsked){ftAsked=true;loadFT().then(()=>k.refresh()).catch(()=>{})}
    const cands=[],ed=k.edOf(m),txt=feats(m);
    PC().lines(txt).flatMap(l=>l.split(/;\s+/)).forEach(l=>{const [n,d]=splitF(l);if(/^metamagic\b/i.test(l))return;cands.push({n,d})});
    MMN.forEach(o=>{const r=new RegExp(o.replace(" ","\\s+")+"\\s*(?:\\((\\d+)\\))?","i"),h=txt.match(r);if(!h)return;
      const c=h[1]?+h[1]:ed==="2014"&&MM14C[o]?MM14C[o]:MM24[o][0];cands.push({n:o,d:`Metamagic · ${typeof c==="number"?`${c} sorcery point${c>1?"s":""}`:c}`,cost:typeof c==="number"?c:null,mm:1})});
    k.resList(m).forEach(r=>cands.push({n:r.name,d:""}));
    const mv=new Map(A.move.map(x=>[norm(x.n),x.g]));
    cands.forEach(c=>{const key=norm(c.n);if(!key||seen.has(key))return;seen.add(key);
      let auto=slotOf(c.n+" "+c.d,false);if(!auto&&FT){const r=rulesFor(m,c.n);if(r)auto=slotOf(r.d,true)}
      if(c.mm)auto="free";const g=mv.has(key)?mv.get(key):auto;out.push({n:c.n,d:c.d,g:g||"none",auto:auto||"none",cost:c.cost,mm:c.mm})});
    A.add.forEach(x=>out.push({n:x.n,d:x.d||"",g:x.g,own:true,id:x.id}));
    return out}
  const featRow=x=>`<div class="ch-act ch-feat ch-tap" data-c="featinfo" data-n="${esc(x.n)}" role="button" tabindex="0"><b>${esc(x.n)}</b><span class="muted">${esc(pl(x.d))}</span>${x.mm&&x.cost?`<button class="ch-spend" data-c="mmspend" data-v="${x.cost}" title="Spend ${x.cost} sorcery point${x.cost>1?"s":""}">−${x.cost} SP</button>`:""}</div>`;
  const SLOTS=[["action","Action"],["bonus","Bonus action"],["reaction","Reaction"],["free","Free (no action)"],["none","Not listed"]];
  const SLOTT={action:"Actions",bonus:"Bonus actions",reaction:"Reactions",free:"Free (no action)"};
  /* one reaction per round: rx = {r: round, sid: tracker start} while the DM's initiative runs (comes back next round), {m:1} outside it (tap to reset) */
  function rxUsed(s){const x=s.rx,I=Live.initInfo&&Live.initInfo();if(!x)return false;if(I)return x.sid===(I.sid||0)&&x.r===I.round;return !!x.m}
  function rxHTML(m,s,ro){const u=rxUsed(s),I=Live.initInfo&&Live.initInfo();
    return `<div class="ch-rx${u?" used":""}"><button class="ch-rxb" data-c="rx"${ro?" disabled":""} title="${u?"Mark your reaction as available again":"Mark your reaction as used"}"><i></i>${u?"Reaction used":"Reaction available"}</button><span class="muted">${u?(I?`back at the start of round ${I.round+1}`:"tap to get it back"):"one per round"}</span></div>`}
  const spRes=m=>K().resList(m).find(r=>/sorcery/i.test(r.name));
  /* ✎ on an Action / Bonus action / Reaction box: move features between boxes, add what the sheet missed */
  function actEdit(m,g){const k=K(),w=modal("","cb-modal ch-actm"),box=w.el.querySelector(".qs-box");
    const save=A=>{k.setSheet(m,{acts:A});draw()};
    const draw=()=>{const L=actItems(m),here=L.filter(x=>x.g===g),rest=L.filter(x=>x.g!==g&&!x.own),title=SLOTS.find(s=>s[0]===g)[1];
      const sel=x=>`<select data-mv="${esc(x.own?"#"+x.id:x.n)}">${SLOTS.map(([v,l])=>`<option value="${v}"${x.g===v?" selected":""}>${l}</option>`).join("")}</select>`;
      box.innerHTML=`<h2>${esc(SLOTT[g]||title)} · ${esc(m.name)}</h2><p class="muted">Spells and attacks go where their casting time says. Move features here, or add anything the sheet missed.</p>
        ${here.length?`<div class="ch-ael">${here.map(x=>`<div class="ch-aer"><b>${esc(x.n)}</b>${x.own?` <span class="muted">${esc(x.d)}</span>`:""}<span class="ch-aec">${sel(x)}${x.own?`<button class="btn ghost" data-del="${esc(x.id)}" aria-label="Remove">✕</button>`:""}</span></div>`).join("")}</div>`:`<p class="muted">Nothing here from the sheet yet.</p>`}
        ${rest.length?`<h3>Add from the sheet</h3><div class="ch-aer"><select data-pick><option value="">Choose a feature or resource…</option>${rest.map(x=>`<option value="${esc(x.n)}">${esc(x.n)}${x.g!=="none"?` (now: ${SLOTS.find(s=>s[0]===x.g)[1]})`:""}</option>`).join("")}</select><button class="btn" data-addpick>＋ Add</button></div>`:""}
        <h3>Add your own</h3><div class="ch-aer"><input data-an placeholder="Name (e.g. Enter a rage)"><input data-ad placeholder="Short note (optional)"><button class="btn" data-addown>＋ Add</button></div>
        <div class="actions"><button class="btn primary" data-close>Done</button></div>`};
    const A=()=>JSON.parse(JSON.stringify(k.actsOf(m)));
    const setMove=(a,n,v)=>{const auto=actItems(m).find(x=>!x.own&&norm(x.n)===norm(n))?.auto;a.move=a.move.filter(x=>norm(x.n)!==norm(n));if(v!==auto)a.move.push({n,g:v});return a};
    box.addEventListener("change",e=>{const s=e.target.closest("[data-mv]");if(!s)return;const a=A(),key=s.dataset.mv;
      if(key[0]==="#"){const it=a.add.find(x=>x.id===key.slice(1));if(it)it.g=s.value;save(a)}else save(setMove(a,key,s.value))});
    box.addEventListener("click",e=>{const t=e.target;
      if(t.closest("[data-close]")){w.close();return}
      if(t.closest("[data-del]")){const a=A();a.add=a.add.filter(x=>x.id!==t.closest("[data-del]").dataset.del);save(a);return}
      if(t.closest("[data-addpick]")){const n=box.querySelector("[data-pick]").value;if(n)save(setMove(A(),n,g));return}
      if(t.closest("[data-addown]")){const n=box.querySelector("[data-an]").value.trim();if(!n)return;const a=A();a.add.push({id:uid(),n,g,d:box.querySelector("[data-ad]").value.trim()});save(a)}});
    draw()}
  const attRow=a=>`<div class="ch-act ch-tap" data-c="attinfo" data-n="${esc(a.n)}" role="button" tabindex="0"><b>${esc(a.n)}</b><span class="muted">${esc(pl(a.d)).replace(/\(([A-Z][a-z]+(?: [A-Z][a-z]+)?)\)/g,(x,w)=>`(<button class="ch-mast" data-c="featinfo" data-n="${w}">${w}</button>)`)}</span>${hitHTML(a.h)}</div>`;
  const ABW={Str:"Strength",Dex:"Dexterity",Con:"Constitution",Int:"Intelligence",Wis:"Wisdom",Cha:"Charisma"};
  function hitHTML(h){h=String(h||"").trim();if(!h)return "";
    if(/^[+-]?\d+$/.test(h))return `<b class="ch-hit">${esc(/^[+-]/.test(h)?h:"+"+h)}<small>to hit</small></b>`;
    const d=h.match(/^DC\s*(\d+)\s*(Str|Dex|Con|Int|Wis|Cha)/i);if(d)return `<b class="ch-hit">${esc(d[1])}<small>${ABW[d[2].charAt(0).toUpperCase()+d[2].slice(1,3).toLowerCase()]} save</small></b>`;
    return `<b class="ch-hit">${esc(h)}</b>`}
  function byAction(m,s,o){const G=doables(m,s),sp=spRes(m),spL=sp?K().resMax(m,sp)-(+s.rused[sp.id]||0):null,ed=g=>o&&o.ro?"":`<button class="ch-aedit" data-c="actedit" data-v="${g}" title="Add or move things in this box">✎</button>`,box=(t,body,extra="")=>`<section class="cb-box ch-grp"><h3>${t}${ed({Action:"action","Bonus action":"bonus",Reaction:"reaction","Free · no action":"free"}[t])}</h3>${body}${extra}</section>`;
    return box("Action",G.action.join("")||'<p class="muted">Nothing listed yet.</p>',`<p class="ch-std">${ACTIONS24}</p>`)
      +box("Bonus action",G.bonus.join("")||'<p class="muted">Nothing that takes a bonus action.</p>')
      +box("Reaction",rxHTML(m,s,o&&o.ro)+G.reaction.join("")+`<button class="ch-act ch-feat" data-c="stdact" data-n="Opportunity attack"><b>Opportunity attack</b><span class="muted">a melee attack when a creature you can see leaves your reach</span></button>`)
      +box("Free · no action",`<p class="ch-std">Part of something else you do: spending a resource as you cast or hit, an extra action…${sp?` <b class="ch-spl">${esc(sp.name)}: ${spL} left</b>`:""}</p>`+(G.free.join("")||'<p class="muted">Nothing yet. Use ✎ to add things like Metamagic or Sneak Attack.</p>'))
      +(K().resList(m).length?K().resBlock(m,s,!!(o&&o.redit)):"")
      +(G.long.length?`<details class="cb-box ch-grp"><summary><h3>Longer casts</h3> <span class="muted">${G.long.length} (a minute or more)</span></summary>${G.long.join("")}</details>`:"")}
  function byKind(m,s,o){const att=PC().attacks(m);
    return (att.length?`<section class="cb-box ch-grp"><h3>Attacks</h3>${att.map(attRow).join("")}</section>`:"")
      +K().spellsBlock(m,s,false)+K().resBlock(m,s,!!(o&&o.redit))+featuresHTML(m)}
  function partyHTML(m){const L=PCs.list().filter(x=>x.id!==m.id);if(!L.length)return "";
    return `<section class="cb-box ch-party"><h3>Party</h3>${L.map(x=>`<div class="ch-prow"><b>${esc(x.name)}</b><div>${K().liveHTML(x)}</div></div>`).join("")}</section>`}
  const splitF=l=>{const i=l.search(/[:(]/);return i>0?[l.slice(0,i).trim(),l.slice(i).replace(/^[:\s]+/,"")]:[l,""]};
  function featuresHTML(m){const F=PC().lines(feats(m));if(!F.length)return "";
    return `<section class="cb-box"><h3>Features &amp; abilities</h3><div class="ch-flist">${F.map(f=>{const [n,r]=splitF(f);return `<button class="ch-fl" data-c="featinfo" data-n="${esc(n)}"><b>${esc(n)}</b>${r?` <span class="muted">${esc(pl(r))}</span>`:""}</button>`}).join("")}</div></section>`}
  /* ---------- rules text for features, traits, feats and weapon masteries (SRD, lazy-loaded like the spell list) ---------- */
  let FT=null,ftLoad=null,FLIC="";
  function loadFT(){if(FT)return Promise.resolve(FT);if(ftLoad)return ftLoad;
    ftLoad=(async()=>{let t=null;try{t=await IDB.get("feats:1")}catch(e){}
      if(!t)for(const u of ["../data/srd-features.json","https://raw.githubusercontent.com/Dumamax/Yggdrasil-Campaign-Tools/main/data/srd-features.json"]){try{const r=await fetch(u,{cache:"no-cache"});if(r.ok){t=await r.text();break}}catch(e){}}
      if(!t)throw new Error("Couldn't load the rules text (offline?)");try{IDB.set("feats:1",t)}catch(e){}const d=JSON.parse(t);FLIC=d.license;FT=d.features;return FT})().catch(e=>{ftLoad=null;throw e});return ftLoad}
  const norm=s=>String(s||"").toLowerCase().replace(/[’']/g,"'").replace(/\s+/g," ").trim();
  /* ---------- item info (inventory): SRD weapons, armor, gear, tools, packs and magic items, lazy-loaded like the features ---------- */
  let IT=null,itLoad=null,ILIC="",IMAP=null;
  function loadIT(){if(IT)return Promise.resolve(IT);if(itLoad)return itLoad;
    itLoad=(async()=>{let t=null;try{t=await IDB.get("items:2")}catch(e){}
      if(!t)for(const u of ["../data/srd-items.json","https://raw.githubusercontent.com/Dumamax/Yggdrasil-Campaign-Tools/main/data/srd-items.json"]){try{const r=await fetch(u,{cache:"no-cache"});if(r.ok){t=await r.text();break}}catch(e){}}
      if(!t)throw new Error("Couldn't load the item list (offline?)");try{IDB.set("items:2",t)}catch(e){}const d=JSON.parse(t);ILIC=d.license;IT=d.items;
      IMAP=new Map();IT.forEach(x=>{const k=ikey(x.n);if(!IMAP.has(k))IMAP.set(k,[]);IMAP.get(k).push(x)});return IT})().catch(e=>{itLoad=null;throw e});return itLoad}
  const ikey=s=>norm(s).replace(/\([^)]*\)/g,"").replace(/[^a-z0-9+' ]/g," ").replace(/\s+/g," ").trim();
  function itemFind(name,ed){if(!IMAP)return null;const n=ikey(name).replace(/^(a|an|some|\d+)\s+/,"");
    const tries=[n,n.replace(/ies$/,"y"),n.replace(/es$/,""),n.replace(/s$/,""),n.replace(/^potion of/,"potions of"),n.replace(/^(\w+) (\w+)$/,"$2 $1")];
    const c=n.match(/^(.+?) (light|heavy|hand)$/);if(c)tries.push(`${c[2]} ${c[1]}`);
    for(const t of tries){const L=IMAP.get(t);if(L)return L.find(x=>x.src===ed)||L[0]}return null}
  /* "+1 Longsword" / "Longsword +1": the generic magic entry plus the base item */
  function itemLookup(name,ed){const n=String(name).trim(),pm=n.match(/^\+(\d)\s+(.+)$/)||n.match(/^(.+?)\s*,?\s*\+(\d)$/);
    if(pm){const [b,base]=/^\+/.test(n)?[pm[1],pm[2]]:[pm[2],pm[1]],bi=itemFind(base,ed);
      if(bi){const g=itemFind(bi.k==="armor"?(bi.c==="Shield"?`Shield +${b}`:`Armor +${b}`):/arrow|bolt|bullet|needle|ammunition/i.test(base)?`Ammunition, +${b}`:`Weapon +${b}`,ed)||itemFind(bi.k==="weapon"?`Weapon, +${b}`:`Armor, +${b}`,ed);return {it:g,base:bi}}}
    const it=itemFind(n,ed);return it?{it}:null}
  /* "Did you mean…?" for gear nothing matches: closest names from the book's items, the weapon table and the free rules (needs loadIT first) */
  function lev(a,b){if(a===b)return 0;let p=Array.from({length:b.length+1},(_,j)=>j);for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[b.length]}
  const sim=(a,b)=>1-lev(a,b)/Math.max(a.length,b.length,1),ISTOP=new Set(["of","the","and","ft","feet","with","some"]);
  function knownItem(name,m){return !!(itemLookup(name,m?K().edOf(m):"")||weaponOf(name)||(typeof Book!=="undefined"&&Book.get(name,m,"item")))}
  function itemSuggest(name,m,max=3){const q=ikey(name).replace(/^(a|an|some)\s+/,"").replace(/\+\d|\b\d+\b/g," ").replace(/\s+/g," ").trim();if(q.length<3)return [];
    const qt=q.split(" ").filter(w=>w.length>2&&!ISTOP.has(w)),ed=m?K().edOf(m):"",names=new Map(),add=n=>{const k=ikey(n);if(k&&!names.has(k))names.set(k,n)};
    (typeof Book!=="undefined"&&Book.items?Book.items():[]).forEach(add);WEAP.forEach(w=>add(w.n));(IT||[]).forEach(x=>{if(x.src===ed)add(x.n)});(IT||[]).forEach(x=>add(x.n));
    const out=[];names.forEach((n,k)=>{const ct=k.split(" ").filter(w=>w.length>1&&!ISTOP.has(w));if(!ct.length)return;let s=sim(q,k);
      if(qt.length){const t=qt.reduce((a,w)=>a+Math.max(...ct.map(c=>w.length>=4&&c.startsWith(w)?1:sim(w,c))),0)/qt.length,cover=ct.reduce((a,c)=>a+Math.max(...qt.map(w=>sim(w,c))),0)/ct.length;s=Math.max(s,t*.8+cover*.2)}
      if(s>=.62)out.push([s,n])});
    out.sort((a,b)=>b[0]-a[0]);return out.filter(x=>x[0]>=out[0][0]-.2).slice(0,max).map(x=>x[1])}
  /* ask before adding an unknown name; calls done(name) with the pick or the typed name (offline: the typed name) */
  function meanItem(m,name,done){loadIT().then(()=>knownItem(name,m)?[]:itemSuggest(name,m)).catch(()=>[]).then(L=>{if(!L.length)return done(name);
    const w=modal(`<h2>Did you mean…?</h2><p class="muted">“${esc(name)}” isn't in the rules list, so tapping it later won't show what it does. Pick the matching entry, or keep your name.</p>
      <div class="it-mean">${L.map(n=>`<button class="btn primary" data-mean="${esc(n)}">${esc(n)}</button>`).join("")}<button class="btn" data-mean="${esc(name)}">Keep “${esc(name)}”</button></div>`,"cb-modal it-mean-m");
    w.el.addEventListener("click",e=>{const b=e.target.closest("[data-mean]");if(b){w.close();done(b.dataset.mean)}})})}
  function itemFacts(x,brief){const r=[];const row=(k,v)=>{if(v)r.push(`<div class="row"><b>${k}:</b> ${v}</div>`)};
    if(x.k==="weapon"){row("Damage",esc(x.dmg+(x.dmg2?` (${x.dmg2} two-handed)`:"")));
      if(x.p&&x.p.length)row("Properties",x.p.map(p=>`${esc(p)}${p==="Thrown"&&x.rng||p==="Ammunition"&&x.rng?` (${esc(x.rng)})`:""}`).join(", ")+(brief?"":`<div class="it-props">${x.p.map(p=>PROP[p]?`<div><b>${esc(p)}.</b> ${esc(PROP[p])}</div>`:"").join("")}</div>`));
      if(x.ms)row("Mastery",brief?esc(x.ms):`<button class="ch-mast" data-itm="${esc(x.ms)}">${esc(x.ms)}</button>`)}
    if(x.k==="armor"){row("Armor Class",esc(x.ac));if(x.str)row("Strength needed",esc(x.str)+" (otherwise your speed drops by 10 feet)");if(x.st)row("Stealth","Disadvantage on Dexterity (Stealth) checks");row("Wearing",esc(x.don||""))}
    if(x.k==="tool"){row("Ability",esc({STR:"Strength",DEX:"Dexterity",CON:"Constitution",INT:"Intelligence",WIS:"Wisdom",CHA:"Charisma"}[x.ab]||x.ab||""));if(x.use)row("Use it to",esc(x.use.join("; ")));if(x.craft)row("Craft",esc(x.craft.join(", ")))}
    row("Cost",esc(x.cost||""));row("Weight",esc(x.wt||""));return r.join("")}
  /* one pop-up for gear and weapons, whether opened from Attacks or Inventory: the sheet's attack line (if any),
     the item (DM's book text first, else SRD), each weapon property and mastery explained, and the inventory note */
  function itemInfo(m,i){gearInfo(m,{idx:i})}
  /* book item text: "**Damage:** 1d12 Slashing" lines become the same compact rows as the free-rules facts; other paragraphs stay rules text */
  function bookItemHTML(t){const rows=[],rest=[];String(t||"").split(/\n\s*\n/).forEach(par=>{const L=par.split("\n"),fact=L.every(l=>/^\*\*[^*]+?:\*\*/.test(l.trim()));
      if(fact)L.forEach(l=>{const m=l.trim().match(/^\*\*([^*]+?):\*\*\s*(.*)$/);rows.push(`<div class="row"><b>${esc(m[1])}:</b> ${mdx(m[2])}</div>`)});else rest.push(par)});
    return rows.join("")+(rest.length?`<div class="cb-rules">${mdx(rest.join("\n\n"))}</div>`:"")}
  function gearInfo(m,o){const k=K(),ed=k.edOf(m),inv=k.invList(m),att=PC().attacks(m);let a=o.a||null,idx=o.idx!=null?o.idx:-1;
    const base=n=>{const w=weaponOf(n);return w?w.n:null};
    if(idx<0&&a){const bn=base(a.n);idx=inv.findIndex(x=>norm(x.n)===norm(a.n));if(idx<0&&bn)idx=inv.findIndex(x=>base(x.n)===bn)}
    const item=idx>=0?inv[idx]:null,name=item?item.n:a?a.n:o.name;
    if(!a&&item){const bn=base(item.n);a=att.find(x=>norm(x.n)===norm(item.n))||(bn?att.find(x=>base(x.n)===bn):null)||null}
    const wp=weaponOf(name)||(a&&weaponOf(a.n));
    const w=modal(`<h2>${esc(name||"Item")}${item&&+item.q>1?` <span class="muted">× ${+item.q}</span>`:""}</h2>
      ${a?`<div class="ch-fline">${a.h?`<b>${esc(PCs.hitLabel(a.h))}</b> · `:""}${esc(PCs.plain(a.d))}${item&&norm(a.n)!==norm(item.n)?` <span class="muted">(${esc(a.n)} on your sheet)</span>`:""}</div>${Review.bar({key:`sheet:${m.id}|attack|${a.n}`,src:"sheet",what:"Attack line",label:m.name+"'s sheet",ctx:`${m.name}: ${a.n}`,text:[a.n,a.h,a.d].join(" | ")})}`:""}
      <div class="it-body"><p class="muted">Looking it up…</p></div><div class="cb-rules ch-frules"></div>
      ${item?`<label class="it-note">Notes <span class="muted">(what it is, where you got it, charges…)</span><textarea rows="3" data-inote>${esc(item.note||"")}</textarea></label>`:""}
      <p class="cb-lic muted it-lic"></p><div class="actions"><button class="btn" data-close>Close</button></div>`,"cb-modal it-modal");
    const body=w.el.querySelector(".it-body"),rbox=w.el.querySelector(".ch-frules"),ta=w.el.querySelector("[data-inote]");let t=null;
    const saveNote=()=>{if(!ta||!item)return;clearTimeout(t);const I=k.invList(m).map(x=>Object.assign({},x)),j=I.findIndex(x=>x.id===item.id);if(j<0)return;const v=ta.value.trim();if((I[j].note||"")===v)return;if(v)I[j].note=v;else delete I[j].note;k.setSheet(m,{inv:I})};
    if(ta){ta.addEventListener("input",()=>{clearTimeout(t);t=setTimeout(saveNote,800)});ta.addEventListener("blur",saveNote)}
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close],.qs-x")){saveNote();w.close();return}const b=e.target.closest("[data-itm]");if(b)featInfo(m,b.dataset.itm);
      const rn=e.target.closest("[data-rename]");if(rn&&item){saveNote();const I=k.invList(m).map(x=>Object.assign({},x)),j=I.findIndex(x=>x.id===item.id);if(j<0)return;I[j].n=rn.dataset.rename;k.setSheet(m,{inv:I});w.close();gearInfo(m,{idx:j})}});
    const look=item?item.n:(wp?wp.n:name);
    const show=()=>{const bk=typeof Book!=="undefined"?(Book.get(look,m,"item")||(wp&&norm(wp.n)!==norm(look)?Book.get(wp.n,m,"item"):null)):null;
      const r=itemLookup(look,ed)||(wp?itemLookup(wp.n,ed):null),sx=r?(r.base||r.it):null,isW=!!wp||!!(sx&&sx.k==="weapon"),lic=[];
      const kw=bk&&bk.kind!=="item"&&bk.kind!=="rule"?null:bk; /* only an item (or old rule-type) entry describes the gear itself */
      const parts=[];
      /* no item entry: a feature/option with this name (e.g. Tasha's infusions Repeating Shot, Returning Weapon) */
      const kf=!kw&&!r&&typeof Book!=="undefined"?Book.get(look,m):null;
      if(kf)parts.push(`<div class="muted ch-fsrc">${esc(Book.label?Book.label(kf):"From your book")}</div>${bookItemHTML(kf.t)}`);
      if(kw){parts.push(`<div class="muted ch-fsrc">${esc(Book.label?Book.label(kw):"From your book")}${kw.type?` · ${esc(kw.type)}`:""}</div>${bookItemHTML(kw.t)}`);
        const cw=x=>x?`${x.cost?`<div class="row"><b>Cost:</b> ${esc(x.cost)}</div>`:""}${x.wt||x.weight?`<div class="row"><b>Weight:</b> ${esc(x.wt||x.weight)}</div>`:""}`:"";
        parts.push(kw.cost||kw.weight?cw(kw):(sx?cw(sx):""));
        if(r&&r.it&&r.base)parts.push(`<h3 class="it-base">${esc(r.it.n)}</h3><div class="muted ch-fsrc">${esc(r.it.c||"")}${r.it.src?` · ${r.it.src} rules`:""}</div>${itemFacts(r.it,isW)}${r.it.d?`<div class="cb-rules">${mdx(r.it.d)}</div>`:""}`)}
      else if(r){
        if(r.it)parts.push(`<div class="muted ch-fsrc">${esc(r.it.c||"")}${r.it.src?` · ${r.it.src} rules`:""}</div>${itemFacts(r.it,isW)}${r.it.d?`<div class="cb-rules">${mdx(r.it.d)}</div>`:""}`);
        if(r.base&&r.it)parts.push(`<h3 class="it-base">${esc(r.base.n)}</h3><div class="muted ch-fsrc">${esc(r.base.c||"")}</div>${itemFacts(r.base,isW)}${r.base.d?`<div class="cb-rules">${mdx(r.base.d)}</div>`:""}`);
        else if(r.base)parts.push(`<div class="muted ch-fsrc">${esc(r.base.c||"")}</div>${itemFacts(r.base,isW)}`)}
      else if(wp)parts.push(`<div class="muted ch-fsrc">${{S:"Simple melee",SR:"Simple ranged",M:"Martial melee",MR:"Martial ranged"}[wp.c]} weapon · ${esc(wp.d)}${wp.p?` · ${esc(wp.p)}`:""}${wp.ms?` · Mastery: ${esc(wp.ms)}`:""}</div>`);
      else{const sug=item&&!kf?itemSuggest(item.n,m):[];parts.push(`<p class="muted">This ${a&&!item?"attack":"item"} isn't in the free rules list${item&&!item.note&&!sug.length?`, so there's no rules text to show. Ask the DM what it does and jot it in the notes below`:""}.</p>`+(sug.length?`<p>Did you mean ${sug.map(n=>`<button class="btn small" data-rename="${esc(n)}">${esc(n)}</button>`).join(" ")}? <span class="muted">Tapping one renames this item.</span></p>`:""))}
      body.innerHTML=parts.join("");if(r)lic.push(ILIC);
      {const ix=kw||(r&&(r.it||r.base));if(ix)Review.add(body,kw?{key:Review.bk(kw),src:"book",what:"Item",label:Book.label(kw),ctx:"Item: "+kw.n,text:kw.t+"|"+(kw.cost||"")+"|"+(kw.weight||"")}:{key:`srd:item|${ix.n}|${ix.src||""}`,src:"srd",what:"Item",label:(ix.src||"")+" free rules",ctx:"Item: "+ix.n,text:JSON.stringify(ix)});
        else if(wp)Review.add(body,{key:"app:weapon|"+wp.n,src:"app",what:"Weapon table row",label:"App's weapon table",ctx:"Weapon: "+wp.n,text:[wp.c,wp.d,wp.p,wp.ms].join("|")})}
      if(!isW){w.el.querySelector(".it-lic").textContent=lic.join(" ");return}
      /* every property and the mastery, explained the same way wherever the weapon was tapped */
      const props=sx&&sx.k==="weapon"&&sx.p?sx.p.slice():(wp&&wp.p?wp.p.split(/,\s*(?![^(]*\))/).filter(Boolean):[]);
      const mast=(a&&(String(a.d).match(/\(([A-Z][a-z]+)\)/)||[])[1])||(sx&&sx.ms)||(wp&&wp.ms);
      const names=[...new Set([...props.map(p=>p.replace(/\s*\(.*$/,"")),...(mast?[mast]:[])])];
      lic.push("Weapon properties and mastery: SRD 5.2 (CC BY 4.0), summarised unless your book has them.");w.el.querySelector(".it-lic").textContent=lic.join(" ");
      if(!names.length)return;rbox.innerHTML='<p class="muted">Looking up the rules…</p>';
      loadFT().then(()=>{rbox.innerHTML=`<h3 class="it-base">Properties${mast?" & mastery":""}</h3>`+names.map(n=>{const tag=n===mast?" (mastery)":"",kd=n===mast?"Weapon mastery":"Weapon property",b=Book.get(n,null,"rule");if(b)return `<div class="rb-sec"><div class="rb-h">${esc(n)}${tag}</div>${rulesHTML(b.t,{nolead:1})}</div>`+Review.bar({key:Review.bk(b),src:"book",what:kd,label:Book.label(b),ctx:kd+": "+n,text:b.t});if(PROP[n])return `<p><b>${esc(n)}.</b> ${esc(PROP[n])}</p>`+Review.bar({key:"app:prop|"+n,src:"app",what:kd,label:"2024 rules, summarised",ctx:kd+": "+n,text:PROP[n]});const rr=rulesFor(m,n);return rr?`<p><b>${esc(n)}${tag}.</b> ${mdx(rr.d).replace(/^<b>.*?<\/b>\s*/,"")}</p>`+Review.bar({key:rr.book?"book:"+(rr.lab||"")+"|"+n:`srd:${rr.k}|${rr.n}|${rr.src}`,src:rr.book?"book":"srd",what:kd,label:rr.book?rr.lab:rr.src+" free rules",ctx:kd+": "+n,text:rr.d}):""}).join("")}).catch(()=>{rbox.innerHTML=""})};
    loadIT().then(show).catch(e=>{body.innerHTML=`<p class="muted">${esc(e.message)}</p>`})}
  /* 2024 Metamagic options (the free 2024 data has the Metamagic feature but not its options): summarised in our own words */
  const MM24={"Careful Spell":[1,"When you cast a spell that forces a saving throw, choose up to your Charisma modifier (minimum one) of the creatures it affects. They automatically succeed on the save, and take no damage if they would normally take half damage on a success."],
    "Distant Spell":[1,"A spell with a range of 5 feet or more has its range doubled. A spell with a range of Touch gets a range of 30 feet instead."],
    "Empowered Spell":[1,"When you roll damage for a spell, reroll up to your Charisma modifier (minimum one) of the damage dice and use the new rolls. You can use this even if you've already used a different Metamagic option on the spell."],
    "Extended Spell":[1,"A spell with a duration of 1 minute or longer lasts twice as long, up to 24 hours. If it needs Concentration, you have Advantage on saving throws to keep it."],
    "Heightened Spell":[2,"When you cast a spell that forces a saving throw, one target of your choice has Disadvantage on saves against it."],
    "Quickened Spell":[2,"A spell with a casting time of an action is cast as a Bonus Action instead. You can't do this if you've already cast a level 1+ spell this turn, and you can't cast another level 1+ spell this turn after it."],
    "Seeking Spell":[1,"If you make an attack roll for a spell and miss, reroll it and use the new roll. You can use this even if you've already used a different Metamagic option on the spell."],
    "Subtle Spell":[1,"Cast the spell without Verbal, Somatic or Material components (Material components that are used up or have a cost are still needed)."],
    "Transmuted Spell":[1,"Change the spell's damage type to Acid, Cold, Fire, Lightning, Poison or Thunder (from one of those types)."],
    "Twinned Spell":[1,"When you cast a spell that can target one more creature if cast with a higher-level slot (like Charm Person), its effective level goes up by 1."]};
  const MM14C={"Heightened Spell":3,"Twinned Spell":"spell level"};
  const MMN=Object.keys(MM24);
  /* sheet names that are covered under another entry's name (DM links in S.ruleAlias win) */
  const ALIAS={"sorcery points":"Font of Magic","focus points":"Monk's Focus","ki points":"Ki","rages":"Rage","rage damage":"Rage","bardic inspiration die":"Bardic Inspiration",
    "lay on hands pool":"Lay on Hands","superiority dice":"Combat Superiority","wild shapes":"Wild Shape","luck points":"Lucky","sneak attack dice":"Sneak Attack","spell slots":"Spellcasting","mana points":"Spell Points","mana":"Spell Points"};
  const aliasOf=name=>{const k=norm(name);return ((C.settings||{}).ruleAlias||{})[k]||ALIAS[k]||""};
  function rulesFor(m,name){let r=rulesFor0(m,name);if(r)return r;const a=aliasOf(name);
    if(a&&norm(a)!==norm(name)){r=rulesFor0(m,a);if(r)return Object.assign({},r,{via:a})}
    /* last try: a free-rules entry for this character that describes the term (e.g. Sorcery Points → Font of Magic) */
    const k=norm(name);if(!FT||k.length<6)return null;const who=String(m.ancestry||"").toLowerCase(),want=(m.build&&m.build.ed)||K().edOf(m),re=new RegExp("\\b"+k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","i");
    const L=FT.filter(x=>x.d&&re.test(x.d)&&x.of&&x.of.split(", ").some(o=>who.includes(o.toLowerCase())));if(!L.length)return null;
    const x=L.map(x=>({x,sc:(x.src===want?8:0)+(x.sub&&who.includes(x.sub.toLowerCase())?2:0)-(x.d.search(re)/400)})).sort((a,b)=>b.sc-a.sc)[0].x;return Object.assign({},x,{via:x.n})}
  function rulesFor0(m,name){const bk=Book.get(name,m),edW=(m.build&&m.build.ed)||K().edOf(m);
    /* a book entry from the other edition loses to the free rules' version for this character's edition */
    if(bk&&bk.ed&&bk.ed!==edW&&FT){const k0=norm(name),hit=FT.find(x=>x.src===edW&&(norm(x.n)===k0||norm(x.n).replace(/^[^:]+:\s*/,"")===k0));if(hit)return hit}
    if(bk)return {k:bk.kind,n:bk.n,src:"book",book:true,d:bk.t,lab:Book.label(bk),e:bk};
    const want=(m.build&&m.build.ed)||K().edOf(m),k=norm(name).replace(/^metamagic:\s*/,"");
    const mm=MMN.find(x=>norm(x)===k);if(mm&&want==="2024")return {k:"class",of:"Sorcerer",n:mm,src:"2024",own:true,d:MM24[mm][1]+"\n\nCost: "+MM24[mm][0]+" Sorcery Point"+(MM24[mm][0]>1?"s":"")+". You can use only one Metamagic option on a spell when you cast it, unless an option says otherwise."};
    if(!FT)return null;const who=String(m.ancestry||"").toLowerCase();
    const L=FT.filter(x=>norm(x.n)===k||norm(x.n).replace(/^[^:]+:\s*/,"")===k);if(!L.length)return null;
    return L.map(x=>({x,sc:(x.src===want?8:0)+(x.of&&x.of.split(", ").some(o=>who.includes(o.toLowerCase()))?4:0)+(x.sub&&who.includes(x.sub.toLowerCase())?2:0)})).sort((a,b)=>b.sc-a.sc)[0].x}
  const mdx=t=>esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/\*(.+?)\*/g,"<i>$1</i>").replace(/\n/g,"<br>");
  /* magic item names in rules text become buttons that open the item pop-up (book items: "Weapon, +1, +2, or +3" also matches "Weapon +1").
     Single-word names and names that are also spells (Shield) are left alone. */
  let ILX=null;
  function itemLinker(){if(typeof Book==="undefined")return null;const names=Book.items();if(!names.length)return null;const key=names.length+"|"+names[0];if(ILX&&ILX.key===key)return ILX;
    const sp=new Set(Book.spellNames().map(norm)),map=new Map(),alts=[];const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const L0=[];names.forEach(n=>{const plus=n.match(/^(.+?),\s*\+1, \+2,? or \+3$/);const base=plus?plus[1]:n,multi=/\s/.test(base);
      if(!multi&&!plus)return;if(sp.has(norm(n)))return;if(!map.has(norm(base)))map.set(norm(base),n);
      /* one-word families (Weapon, Armor, Shield) only link with their bonus: "Weapon +1" */
      L0.push([base.length,rx(base).replace(/\\ /g,"\\s+")+(multi?"(?:\\s*\\+[123])?":"\\s*\\+[123]")])});
    L0.sort((a,b)=>b[0]-a[0]);L0.forEach(x=>alts.push(x[1]));ILX={key,map,re:alts.length?new RegExp("\\b("+alts.join("|")+")(?![\\w'])","g"):null};return ILX}
  function linkItems(el,m){const L=itemLinker();if(!L||!L.re||!el)return;const tw=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];let n;
    while((n=tw.nextNode()))if(!n.parentElement.closest("button,a,.ch-ilink,textarea"))nodes.push(n);
    nodes.forEach(t=>{const s=t.nodeValue;L.re.lastIndex=0;if(!L.re.test(s))return;L.re.lastIndex=0;const f=document.createDocumentFragment();let last=0,mm;
      while((mm=L.re.exec(s))){const full=L.map.get(norm(mm[1].replace(/\s*\+[123]$/,"").replace(/\s+/g," ")));if(!full)continue;f.append(s.slice(last,mm.index));
        const b=document.createElement("button");b.className="ch-ilink";b.dataset.ilink=full;b.textContent=mm[1];f.append(b);last=mm.index+mm[1].length}
      if(last){f.append(s.slice(last));t.replaceWith(f)}});
    if(!el._il){el._il=1;el.addEventListener("click",e=>{const b=e.target.closest("[data-ilink]");if(b){e.stopPropagation();const n=b.dataset.ilink;if(Book.infusion(n))featInfo(m,n);else gearInfo(m,{name:n})}})}}
  /* options a sheet line names ("Metamagic: Careful Spell (1), Quickened Spell (2)", "Turn Undead or Knowledge of the Ages (…)") that have rules of their own */
  function optionsIn(m,name,line){const d=String(line||"").replace(/^[^:]*:\s*/,"").replace(/\([^)]*\)/g," ");const seen=new Set([norm(name)]),out=[];
    d.split(/,|;|\/|\s+or\s+|\s+and\s+|\s+[–—-]\s+/).map(s=>s.trim().replace(/^(the|a|an)\s+/i,"").replace(/[.\s\d+]+$/,"")).forEach(p=>{
      if(p.length<4||!/^[A-Z]/.test(p)||seen.has(norm(p)))return;seen.add(norm(p));const r=rulesFor(m,p);if(r&&norm(r.n)!==norm(name)&&!r.via)out.push(p)});return out}
  /* a spell by name, in the edition the character's spells already use (Vrekka: 2014 cleric, 2024 spells); needs Combat.K.load() done */
  function spellFor(m,name){const k=K(),slug=norm(name).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),L0=k.spells(m).map(e=>String(e.id).slice(0,4)),n24=L0.filter(x=>x==="s24:").length,n14=L0.filter(x=>x==="s14:").length;
    const ed=n24!==n14?(n24>n14?"2024":"2014"):((m.build&&m.build.ed)||k.edOf(m)),bk=typeof Book!=="undefined"?Book.get(name,m,"spell"):null;
    return [(ed==="2014"?"s14:":"s24:")+slug,(ed==="2014"?"s24:":"s14:")+slug].map(id=>k.spellOf({id})).find(Boolean)||(bk&&bk.kind==="spell"?k.spellOf({id:"b:"+bk.id}):null)}
  function featInfo(m,name){const line=PC().lines(feats(m)).find(l=>norm(splitF(l)[0])===norm(name)||norm(l).startsWith(norm(name)));
    const w=modal(`<h2>${esc(name)}</h2>${line?`<div class="ch-fline">${esc(PCs.plain(line))}</div>${Review.bar({key:`sheet:${m.id}|feature|${name}`,src:"sheet",what:"Sheet line",label:m.name+"'s sheet",ctx:`${m.name}: ${name}`,text:line})}`:""}<div class="cb-rules ch-frules"><p class="muted">Looking up the rules…</p></div><p class="cb-lic muted ch-flic"></p><div class="actions"><button class="btn" data-close>Close</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()});
    const box=w.el.querySelector(".ch-frules");
    /* the options this character picked, each opening its own rules */
    const addOpts=()=>{if(w.el.querySelector(".ch-fopts")||!line)return;const L=optionsIn(m,name,line);if(!L.length)return;
      box.insertAdjacentHTML("beforebegin",`<div class="ch-fopts"><span class="muted">Their choices:</span> ${L.map(p=>`<button class="btn small" data-fopt="${esc(p)}">${esc(p)}</button>`).join("")}</div>`);
      w.el.querySelectorAll("[data-fopt]").forEach(b=>b.onclick=()=>featInfo(m,b.dataset.fopt))};
    if(isDM()){const acts=w.el.querySelector(".actions");acts.insertAdjacentHTML("afterbegin",`<button class="btn" data-bkadd>${Book.get(name,m)?"Edit":"Paste"} book text</button>`);
      acts.querySelector("[data-bkadd]").onclick=()=>{w.close();Book.addOne(name,()=>featInfo(m,name))};
      const al=((C.settings||{}).ruleAlias||{})[norm(name)];acts.insertAdjacentHTML("afterbegin",`<button class="btn" data-bklink>${al?"Change link":"Link to a rule"}</button>`);
      acts.querySelector("[data-bklink]").onclick=async()=>{const t=await askText("Link to a rule",`Which rule entry covers <b>${esc(name)}</b>? Type its name as the book or free rules call it (for example <i>Font of Magic</i>). This is used for every character.${al?` Currently linked to <b>${esc(al)}</b>; leave empty to remove the link.`:""}`,[],"Rule name");if(t===null)return;
        await loadFT().catch(()=>{});const S0=C.settings;S0.ruleAlias=S0.ruleAlias||{};const v=t.trim();
        if(!v){delete S0.ruleAlias[norm(name)]}else{if(!rulesFor0(m,v)){toast(`No rule called "${v}" found`);return}S0.ruleAlias[norm(name)]=v}
        commit();if(typeof Sync!=="undefined"&&Sync.soon)Sync.soon();w.close();featInfo(m,name)}}
    Promise.all([loadFT(),K().load().catch(()=>{})]).then(()=>{const r=rulesFor(m,name);const sp0=!r&&spellFor(m,name.replace(/\s*\(.*$/,""));if(sp0){box.innerHTML=Combat.spellCard(sp0);addOpts();return}if(!r){const bk=isDM()?Book.books():[];box.innerHTML=line&&!isDM()?"":`<p class="muted">Nothing more on this one: it isn't in the free rules${bk.length?` or in the books loaded on this device (${bk.map(b=>esc(b.n)).join(", ")})`:isDM()?" and no books are loaded on this device":""}${isDM()?`. If it's covered under another name (like Sorcery Points under Font of Magic), use <b>Link to a rule</b> below`:" (it may come from a sourcebook or the DM)"}.</p>`;return}
      box.innerHTML=`<div class="muted ch-fsrc">${r.via?`Found under <b>${esc(r.via)}</b> · `:""}${esc((r.book?[[r.k==="feature"?"Class feature":r.k==="trait"?"Species trait":r.k==="feat"?"Feat":r.k==="spell"?"Spell":r.k==="species"?"Species":r.k==="background"?"Background":"Rule",r.lab].join(" · ")]:[r.k==="class"?`${r.sub||r.of} feature${r.lvl?`, level ${r.lvl}`:""}`:r.k==="trait"?(r.of&&!(m.ancestry||"").toLowerCase().includes(r.of.toLowerCase())?`Species trait (the free rules list it under ${r.of})`:`${r.of||"Species"} trait`):r.k==="feat"?"Feat":r.k==="mastery"?"Weapon mastery":"Weapon property",r.own?"2024 rules, summarised":r.src+" rules"+(r.src!==((m.build&&m.build.ed)||K().edOf(m))?` (no ${(m.build&&m.build.ed)||K().edOf(m)} version in the free rules)`:"")]).join(" · "))}</div>${rulesHTML(r.d)}`;Review.add(box,{key:r.book?Review.bk(r.e||Book.get(r.n,m)):r.own?`app:${r.k}|${r.n}`:`srd:${r.k}|${r.n}|${r.src}`,src:r.book?"book":r.own?"app":"srd",what:"Rules text",label:r.book?r.lab:r.own?"2024 rules, summarised":r.src+" free rules",ctx:`${m.name}: ${name}`,text:r.d});w.el.querySelector(".ch-flic").textContent=r.book?"From your DM's own book, kept private to your table"+(r.e&&r.e.edited&&isDM()?` · edited in the app ${new Date(r.e.edited).toLocaleDateString()}`:""):r.own?"":FLIC;linkItems(box,m);addOpts()})
      .catch(e=>{box.innerHTML=`<p class="muted">${esc(e.message)}</p>`})}
  function statsHTML(m){const c=PC(),p=K().P(m),sp=c.spell(m),mv=c.moves(m),tl=c.tools(m);
    return `<div class="ch-pass">Passive <span class="muted">Perception</span> <b>${c.passive(m,"Perception")}</b> · <span class="muted">Insight</span> <b>${c.passive(m,"Insight")}</b> · <span class="muted">Investigation</span> <b>${c.passive(m,"Investigation")}</b></div>
      <div class="ch-abs">${c.AB.map(a=>`<div class="ch-ab"><span>${c.ABN[a]}</span><b>${sg(c.mod(m,a))}</b><small>${c.score(m,a)}</small></div>`).join("")}</div>
      ${savesHTML(m).replace('class="ch-saves"','class="ch-saves ch-saves-x" aria-label="Saving throws"')}
      <section class="cb-box"><h3>Skills <span class="muted">· proficiency ${sg(c.pb(m))}</span></h3><div class="ch-skills">${c.SKILLS.map(([n,a])=>{const pr=c.prof(m,n);return `<div class="${pr?"on":""}"><i>${pr===2?"◆":pr?"●":""}</i><span>${n} <small>${c.ABN[a]}</small></span><em class="ch-lead"></em><b>${sg(c.skill(m,n))}</b></div>`}).join("")}</div></section>
      <section class="cb-box ch-other">${[["Speed",(c.walk(m)+" ft")+(mv?", "+mv:"")],["Initiative",sg(c.init(m))],sp&&["Spells",`save DC ${sp.dc} · attack ${sg(sp.atk)}`],["Senses",p.senses],["Resistances",p.resist],["Languages",p.langs],["Tools & other",tl.join(", ")]].filter(x=>x&&x[1]).map(([k,v])=>`<div><b>${k}:</b> ${esc(v)}</div>`).join("")}</section>`}
  function secHTML(m,s,k,o){const ed=`<button class="btn small ghost ch-ed" data-c="cedit" title="Fix something on your sheet">✎ Edit</button>`;
    const head=(t,x="")=>`<div class="ch-sech"><h2>${t}</h2>${x}</div>`;
    if(k==="skills")return head("Abilities &amp; skills",ed)+statsHTML(m);
    if(k==="features"){const att=PC().attacks(m);return head("Features",ed)+K().resBlock(m,s,!!(o&&o.redit))+Choices.blockHTML(m,!!(h0(o)))+featuresHTML(m)
      +(att.length?`<section class="cb-box"><h3>Attacks</h3>${att.map(attRow).join("")}</section>`:"")}
    if(k==="gear")return head("Gear &amp; coins")+K().invBlock(m,Object.assign({},o,{inv:true}));
    if(k==="spells")return head("Spells")+K().spellsBlock(m,s,o.edit);
    if(k==="notes"){if(o.ro)return "";return head("Notes",(isDM()?'<span class="muted">private: only this player and you</span>':'<span class="muted">shown only to you and the DM (not password-protected)</span>'))+`<textarea class="ch-notes" data-c="notes" rows="8" placeholder="Names, clues, debts, plans…">${esc(K().notesOf(m))}</textarea>${isDM()?PCs.changeLog(m):""}`}
    return ""}
  function explore(m,s,o){const tabs=pref.nav==="tabs";
    if(tabs){const t=SECS.some(x=>x[0]===pref.tab)?pref.tab:"skills";
      return `<div class="ch-tabs" role="tablist">${SECS.map(([k,n])=>`<button role="tab" class="${k===t?"on":""}" data-c="ctab" data-v="${k}">${n}</button>`).join("")}</div><div class="ch-body"><section class="ch-sec">${secHTML(m,s,t,o)}</section></div>`}
    return `${wide()?"":`<div class="ch-chips">${SECS.map(([k,n],i)=>`<button class="${i?"":"on"}" data-c="jump" data-v="${k}">${n}</button>`).join("")}</div>`}
      <div class="ch-body ch-page">${SECS.map(([k])=>`<section class="ch-sec" id="ch-${k}">${secHTML(m,s,k,o)}</section>`).join("")}</div>`}
  function combat(m,s,o){
    return `<div class="ch-body ch-fight"><div class="ch-col">${checkHTML(m,s)}${padHTML()}${deathHTML(s)}<div class="ch-lbl">Saving throws</div>${savesHTML(m)}
      <details class="cb-box ch-skx" data-skx${o.skOpen?" open":""}><summary><h3>Abilities &amp; skills</h3></summary>${statsHTML(m).replace(/<div class="ch-saves[^]*?<\/div><\/div>/,"")}</details>
      ${pref.group==="kind"?byKind(m,s,o):byAction(m,s,o)}</div><div class="ch-col">${partyHTML(m)}</div></div>`}
  function html(m,o,s){SECS=o.ro?SECS0.slice(0,4):SECS0;if(o.vitals)return `<div class="cb" data-cb="${m.id}"><div class="cb-head"><div><h2>${esc(m.name)}</h2></div><button class="btn ghost cb-switch" data-close aria-label="Close">✕</button></div><div class="cb-grid">${K().hpBlock(m,s)}${K().manaBlock(m,s)}</div></div>`;
    const md=mode();
    return `<div class="cb ch ${md}${wide()?" wide":""}${o.ro?" ro":""}" data-cb="${m.id}">${strip(m,s,md,o)}${md==="combat"?combat(m,s,o):explore(m,s,o)}
      <div class="cb-foot ch-foot"><span>${md==="combat"?"":'<button class="btn" data-c="srest">☕ Short rest</button> <button class="btn" data-c="rest">🌙 Long rest</button>'}</span><span class="muted">${o.ro?`Viewing ${esc(m.name)} · only their player and the DM can change it`:Live.up()?"● Live with the table":"Saved on this device (live table offline)"}</span></div></div>`}
  function after(host,h){tops();const st=host.querySelector(".ch-strip");if(st)host.style.setProperty("--chStripH",st.offsetHeight+"px");chipSpy();if(h&&!host._skx){host._skx=1;host.addEventListener("toggle",e=>{if(e.target.matches?.("[data-skx]"))h.o.skOpen=e.target.open},true)}}

  /* ---------- actions ---------- */
  const h0=o=>o&&o.ro;
  const RO_OK=new Set(["attinfo","chinfo","stdact","featinfo","condinfo","spell","jump","ctab","mode","art"]);
  function act(m,a,v,b,h){
    if(h.o.ro&&!RO_OK.has(a))return true;
    if(a==="choice"){Choices.open(m,v);return true}
    if(a==="chinfo"){Choices.showInfo(m,v,b.dataset.n||"");return true}
    if(a==="art"){const p=K().P(m);App.openMap(p.body||p.portrait,m.name);return true}
    if(a==="present"&&isDM()){Live.present("pc",m.id);return true}
    if(a==="goto"&&isDM()){App.goTo("pc",m.id);return true}
    if(a==="mode"){shown=mode()==="combat"?"explore":"combat";K().refresh();window.scrollTo(0,0);return true}
    if(a==="vitals"){const w=modal("","pc-modal cb-sheetm");const host=w.el.querySelector(".qs-box");K().mount(host,m,{char:true,vitals:true});host.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()});return true}
    if(a==="jump"){const root=h.el,sec=root.querySelector("#ch-"+v),row=root.querySelector(".ch-chips"),box=root.closest(".qs-box");spyOff=Date.now()+1200;row?.querySelectorAll("[data-v]").forEach(x=>x.classList.toggle("on",x.dataset.v===v));
      if(sec){const off=(row?row.getBoundingClientRect().bottom:0)+6,d=sec.getBoundingClientRect().top-off;if(box)box.scrollBy({top:d,behavior:"smooth"});else window.scrollTo({top:window.scrollY+d,behavior:"smooth"})}return true}
    if(a==="ctab"){pref.tab=v;savePref();K().refresh();return true}
    if(a==="cset"){settings(m);return true}
    if(a==="cedit"){isDM()?dmEdit(m):editor(m);return true}
    if(a==="featinfo"){featInfo(m,b.dataset.n||"");return true}
    if(a==="actedit"){actEdit(m,v);return true}
    if(a==="rx"){const s=K().st(m),I=Live.initInfo&&Live.initInfo();K().save(m,{rx:rxUsed(s)?null:I?{r:I.round,sid:I.sid||0}:{m:1}});return true}
    if(a==="mmspend"){const r=spRes(m),s=K().st(m);if(!r){toast("Add a Sorcery Points tracker under Resources first");return true}
      const used=+s.rused[r.id]||0,left=K().resMax(m,r)-used,c=+v||1;if(left<c){toast(`Not enough ${r.name} (${left} left)`);return true}
      K().save(m,{rused:Object.assign({},s.rused,{[r.id]:used+c})});toast(`−${c} ${r.name} (${left-c} left)`);return true}
    if(a==="attinfo"){attInfo(m,b.dataset.n||"");return true}
    if(a==="stdact"){stdInfo(b.dataset.n||"");return true}
    return false}
  function input(m,t,h){if(h&&h.o.ro)return;if(t.dataset.c!=="notes")return;clearTimeout(noteT);const v=t.value;noteT=setTimeout(()=>K().setSheet(m,{notes:v}),800)}
  function change(m,t,h){return !!(h&&h.o.ro)}
  /* DM: quick sheet editor (stats, skills, features…) or the full editor (pictures, spells, resources, play-stat details) */
  function dmEdit(m){ask(`Edit ${esc(m.name)}`,`<p class="muted">Quick edit covers what players can fix themselves. The full editor adds pictures, spells, resources and the rest of the play stats.</p>`,["✎ Quick edit","🖼 Full editor","Cancel"]).then(i=>{if(i===0)editor(m);else if(i===1)PCs.editStats(m)})}
  function settings(m){const OPTS={group:[["action","By action","Action · Bonus action · Reaction"],["kind","By kind","Attacks · Spells · Abilities"]],nav:[["page","One page","Everything in one scroll, with jump buttons"],["tabs","Tabs","One section at a time"]],words:[["short","Short","Sheet shorthand (Adv on Str saves). Tap any ability for the full wording."],["plain","Spelled out","Full words everywhere (advantage on Strength saving throws). Longer, easier for new players."]]};
    const seg=k=>`<div class="seg ch-seg">${OPTS[k].map(([v,l])=>`<button class="btn${pref[k]===v?" on":""}" data-pk="${k}" data-pv="${v}">${l}</button>`).join("")}</div><p class="muted ch-segd">${OPTS[k].find(x=>x[0]===pref[k])[2]}</p>`;
    const body=()=>`<h2>${esc(m.name)}</h2><div class="actions"><button class="btn" data-k="edit">✎ Edit ${isDM()?"character":"my character"}</button>${isDM()||m.id===lsGet("ygh.myPc","")?'<button class="btn" data-k="lvl">⬆ Level up</button>':""}${isDM()?'<button class="btn" data-k="full">🖼 Full editor</button><button class="btn" data-k="rules">✓ Rules check</button>':""}${isDM()?"":'<button class="btn" data-k="switch">Switch character</button>'}</div>
      ${isDM()||m.id===lsGet("ygh.myPc","")?`<h3 class="ch-seth">Rules for ${esc(m.name)}</h3><div class="seg ch-seg">${["2024","2014"].map(v=>`<button class="btn${K().edOf(m)===v?" on":""}" data-ed="${v}">${v} rules</button>`).join("")}</div><p class="muted ch-segd">Which version rules pop-ups and new spells use. Older text only shows when the free rules have nothing newer.</p>${(()=>{const c=K().spellEd(m),o=K().edOf(m)==="2024"?c.s14:c.s24;return o?`<p><button class="btn" data-swaped>Switch ${o} spell${o>1?"s":""} to the ${K().edOf(m)} version</button></p>`:""})()}`:""}
      ${isDM()?"":`<h3 class="ch-seth">Book text</h3><div data-bookp>${Book.playerHTML()}</div>`}
      ${isDM()&&!UI.preview?"":Theme.settingsHTML(m)}<h3 class="ch-seth">Combat layout</h3>${seg("group")}<h3 class="ch-seth">Exploring layout</h3>${seg("nav")}<h3 class="ch-seth">Wording</h3>${seg("words")}
      <div class="actions"><button class="btn primary" data-close>Done</button></div>`;
    const w=modal(body(),"cb-modal ch-setm"),box=w.el.querySelector(".qs-box");
    w.el.addEventListener("input",e=>{if(e.target.matches("[data-thc]"))Theme.choose(m,e.target.value)});w.el.addEventListener("change",e=>{if(e.target.matches("[data-thc]"))box.innerHTML=body()});
    w.el.addEventListener("click",e=>{const p=e.target.closest("[data-pk]");if(p){pref[p.dataset.pk]=p.dataset.pv;savePref();K().refresh();box.innerHTML=body();return}
      if(e.target.closest("[data-book]")){Book.playerClick(e);return}
      const th=e.target.closest("[data-th]");if(th){Theme.choose(m,th.dataset.th);box.innerHTML=body();return}
      const eb=e.target.closest("[data-ed]");if(eb){K().setSheet(m,{acts:Object.assign(K().actsOf(m),{ed:eb.dataset.ed})});box.innerHTML=body();return}
      if(e.target.closest("[data-swaped]")){K().swapEd(m,K().edOf(m)).then(n=>{toast(n?`${n} spell${n>1?"s":""} switched`:"No matching versions found");box.innerHTML=body()});return}
      const k=e.target.closest("[data-k],[data-close]");if(!k)return;w.close();if(k.dataset.k==="edit")editor(m);else if(k.dataset.k==="full")PCs.editStats(m);else if(k.dataset.k==="rules")RulesCheck.open(m);else if(k.dataset.k==="lvl")LevelUp.open(m);else if(k.dataset.k==="switch")who()})}

  /* ---------- player editing (fix anything on the sheet; the DM sees a log of these changes) ---------- */
  function editor(m){const c=PC(),p=K().P(m),sk=new Map((m.skills||[]).map(x=>[String(x.s).toLowerCase(),x]));
    const lvl=g=>/^(exp|expert|master)$/i.test(g||"")?2:/^novice$/i.test(g||"")?0:1;
    const others=(m.skills||[]).filter(x=>!c.SK[String(x.s).toLowerCase()]);
    const w=modal(`<h2>Edit ${esc(m.name)}</h2><p class="muted">Fix anything that's wrong or changed (a level up, a new feature). HP, mana and conditions are tracked on the sheet itself.</p>
      <div class="grid ch-edgrid"><label>Level <input type="number" min="1" max="20" data-e="level" value="${esc(m.level??"")}"></label>${c.AB.map(a=>`<label>${c.ABN[a]} <input type="number" min="1" max="30" data-st="${a}" value="${esc(p.stats?.[a]??"")}"></label>`).join("")}
        <label>AC <input type="number" data-p="ac" value="${esc(p.ac??"")}"></label><label>Max HP <input type="number" data-p="hp" value="${esc(p.hp??"")}"></label><label>Initiative <input type="number" data-p="init" value="${esc(p.init??"")}" placeholder="Dex"></label>
        <label class="wide">Speed <input data-p="speed" value="${esc(p.speed??"")}" placeholder="30 ft"></label>
        <label>Spellcasting <select data-sp><option value="">none</option>${c.AB.slice(3).map(a=>`<option value="${a}"${p.spell?.ab===a?" selected":""}>${c.ABN[a]}</option>`).join("")}</select></label></div>
      <div class="actions"><span class="muted">Saving throws</span>${c.AB.map(a=>`<label class="inline"><input type="checkbox" data-sv="${a}"${(p.saves||[]).includes(a)?" checked":""}> ${c.ABN[a]}</label>`).join("")}</div>
      <h3>Skills</h3><div class="ch-skedit">${c.SKILLS.map(([n])=>{const x=sk.get(n.toLowerCase()),v=x?lvl(x.g):0;return `<label>${n}<select data-sk="${esc(n)}"><option value="0">—</option><option value="1"${v===1?" selected":""}>Proficient</option><option value="2"${v===2?" selected":""}>Expertise</option></select></label>`}).join("")}</div>
      <div class="grid"><label class="wide">Tools &amp; other proficiencies <input data-tools value="${esc(others.map(x=>x.s).join(", "))}" placeholder="Thieves' tools, Lute"></label>
        <label>Senses <input data-p="senses" value="${esc(p.senses||"")}"></label><label>Resistances <input data-p="resist" value="${esc(p.resist||"")}"></label><label>Languages <input data-p="langs" value="${esc(p.langs||"")}"></label></div>
      <label>Attacks <span class="muted">(one per line: Name | to hit | damage)</span><textarea data-p="attacks" rows="4">${esc(p.attacks||"")}</textarea></label>
      <label>Features &amp; abilities <span class="muted">(one per line)</span><textarea data-p="features" rows="6">${esc(p.features||"")}</textarea></label>
      <div class="actions pc-edit-bar"><button class="btn primary" data-save>Save changes</button><button class="btn" data-close>Cancel</button></div>`,"cb-modal ch-edm");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))return w.close();if(!e.target.closest("[data-save]"))return;const q=s=>[...w.el.querySelectorAll(s)];
      const num=v=>v===""?null:+v,pc={stats:{},saves:q("[data-sv]").filter(x=>x.checked).map(x=>x.dataset.sv)};
      q("[data-st]").forEach(x=>pc.stats[x.dataset.st]=num(x.value));
      q("[data-p]").forEach(x=>{const k=x.dataset.p;pc[k]=/^(ac|hp|init)$/.test(k)?num(x.value):x.value.trim()});
      const ab=w.el.querySelector("[data-sp]").value;pc.spell=Object.assign({},p.spell||{},{ab});if(!ab)pc.spell={};
      const skills=[];q("[data-sk]").forEach(x=>{const v=+x.value;if(!v)return;const old=sk.get(x.dataset.sk.toLowerCase());skills.push({s:x.dataset.sk,g:v===2?"Expert":old&&lvl(old.g)===1?old.g:"Proficient"})});
      w.el.querySelector("[data-tools]").value.split(",").map(x=>x.trim()).filter(Boolean).forEach(n=>{const old=others.find(o=>o.s.toLowerCase()===n.toLowerCase());skills.push(old||{s:n,g:"Proficient"})});
      const lv=num(w.el.querySelector('[data-e="level"]').value),ed={at:Date.now(),level:lv,pc,skills};
      if(isDM()){K().applyEdit(m,ed);commit();Sync.soon()}else{K().applyEdit(m,ed);K().setSheet(m,{edit:ed})}
      w.close();App.render();toast("Character updated")})}

  function start(){addEventListener("scroll",()=>{if(UI.tab==="p-char")chipSpy()},{passive:true});addEventListener("resize",tops);
    let n=0;const t=setInterval(()=>{if(++n>40||isDM()||UI.preview||lsGet("ygh.myPc","")||lsGet("ygh.whoSkip",0)){clearInterval(t);return}
      if(PCs.list().length&&!document.querySelector(".qs:not(#qs)")){clearInterval(t);if(UI.tab!=="p-char")who()}},1500)}
  return {itemInfo,loadIT,itemSuggest,meanItem,weaponOf,weapons:()=>WEAP,featInfo,gearInfo,html,after,act,input,change,tab,who,start,onInit,tops,mode:()=>mode(),_t:{loadFT,rulesFor,spellFor,names:m=>PC().lines(feats(m)).map(l=>splitF(l)[0])}}})(); // _t: tests only
