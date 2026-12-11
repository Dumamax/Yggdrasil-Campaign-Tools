/* ===== CHOICES: class picks a character can change (Armor Model, magic item plans and items, Metamagic, Weapon Mastery) =====
   State rides with the spell list in pcspells/<id>.acts.ch (Combat.K.setSheet; DM devices adopt it into m.pc.acts):
     {<key>:{p:[picks],at,lvl,log:[{at,f,t,by}]}, _r:{long:at,short:at}}  (_r = when this character last rested)
   DM overrides of the swap rule: m.build.swap = {<key>:"any"|"dm"} (C, DM only; absent = rules as written).
   Until a choice is saved, its picks are read from the sheet text and the sheet is left alone. Once saved, the choice owns
   its lines: Choices.text(m,"attacks"|"features",base) swaps them in wherever the sheet is shown (editors keep the raw text).
   Templates (T) cover the Dec 2026 party; add more (Invocations, Maneuvers, Fighting Style…) as new entries. */
const Choices=(()=>{
  const K=()=>Combat.K,C_=()=>PCs.calc,low=s=>String(s||"").toLowerCase().trim();
  const CLS=/\b(Artificer|Barbarian|Bard|Cleric|Druid|Fighter|Monk|Paladin|Ranger|Rogue|Sorcerer|Warlock|Wizard)\b/i;
  const info=m=>{const b=m.build||{},a=String(m.ancestry||""),c=b.cls||(a.match(CLS)||[])[1]||"";
    return {cls:c?c[0].toUpperCase()+c.slice(1).toLowerCase():"",sub:b.sub||(a.match(/\(([^)]+)\)/)||[])[1]||"",ed:b.ed||K().edOf(m)||"2024",L:Math.max(1,Math.min(20,+m.level||1))}};
  const at=(L,tab)=>{let v=0;for(const [l,n] of tab)if(L>=l)v=n;return v};
  const sgn=n=>(n>=0?"+":"")+n;
  const RULE={short:"after a Short or Long Rest",long:"after a Long Rest",level:"when you gain a level"};

  /* ---- Artificer: Armor Model (Eberron: Forge of the Artificer) ---- */
  const MODELS={
    Guardian:{att:["Thunder Pulse","","1d8","thunder"],feat:["Thunder Pulse: a creature you hit has Disadv on attacks against anyone but you until the start of your next turn","Defensive Field: while Bloodied, Bonus Action to gain temp HP equal to your Artificer level ({L}); lost if you doff the armor"]},
    Infiltrator:{att:["Lightning Launcher","90/300 ft","1d6","lightning"],feat:["Lightning Launcher: once on each of your turns when you hit, +1d6 lightning to that target","Powered Steps: Speed +5 ft","Dampening Field: Adv on Dex (Stealth) checks (cancels the armor's Disadv)"]},
    Dreadnaught:{att:["Force Demolisher","Reach","1d10","force"],feat:["Force Demolisher: hit a creature at least one size smaller than you to push it or pull it up to 10 ft","Giant Stature ({I}/Long Rest): Bonus Action, 1 minute: you become Large and your reach increases by 5 ft"]}};
  const modelAtt=(m,n)=>{const [w,note,die,type]=MODELS[n].att,i=info(m),I=C_().mod(m,"int"),x=i.L>=9?1:0;
    const d=i.L>=15?{Guardian:"1d10",Infiltrator:"2d6",Dreadnaught:"2d6"}[n]:die;
    return `${w} | ${sgn(C_().pb(m)+I+x)} | ${d}${I+x?sgn(I+x):""} ${type}${note?` (${note})`:""}`};

  /* ---- Artificer: Replicate Magic Item plans (FotA tables; * = needs Attunement) ---- */
  const PLANS={2:"Alchemy Jug|Bag of Holding|Cap of Water Breathing|Goggles of Night|Manifold Tool*|Repeating Shot*|Returning Weapon|Rope of Climbing|Sending Stones|Shield +1|Wand of Magic Detection|Wand of Secrets|Wand of the War Mage +1*|Weapon +1|Wraps of Unarmed Power +1",
    6:"Armor +1|Boots of Elvenkind|Boots of the Winding Path*|Cloak of Elvenkind*|Cloak of the Manta Ray|Dazzling Weapon*|Eyes of Charming*|Eyes of Minute Seeing|Gloves of Thievery|Helm of Awareness|Lantern of Revealing|Mind Sharpener*|Necklace of Adaptation*|Pipes of Haunting|Repulsion Shield|Ring of Swimming|Ring of Water Walking|Sentinel Shield|Spell-Refueling Ring*|Wand of Magic Missiles|Wand of Web*|Weapon of Warning*",
    10:"Armor of Resistance*|Dagger of Venom|Elven Chain|Ring of Feather Falling*|Ring of Jumping*|Ring of Mind Shielding*|Shield +2|Wand of the War Mage +2*|Weapon +2|Wraps of Unarmed Power +2",
    14:"Armor +2|Arrow-Catching Shield*|Flame Tongue*|Ring of Free Action*|Ring of Protection*|Ring of the Ram*"};
  const OTHER={2:"a Common magic item that isn't a Potion, Scroll or cursed",10:"an Uncommon Wondrous item that isn't cursed",14:"a Rare Wondrous item that isn't cursed"};
  const armorer=i=>/armorer/i.test(i.sub);

  /* ---- Sorcerer: Metamagic (cost in Sorcery Points; 2014 = PHB + Tasha's) ---- */
  const MM={"2024":{"Careful Spell":1,"Distant Spell":1,"Empowered Spell":1,"Extended Spell":1,"Heightened Spell":2,"Quickened Spell":2,"Seeking Spell":1,"Subtle Spell":1,"Transmuted Spell":1,"Twinned Spell":1},
    "2014":{"Careful Spell":1,"Distant Spell":1,"Empowered Spell":1,"Extended Spell":1,"Heightened Spell":3,"Quickened Spell":2,"Seeking Spell":2,"Subtle Spell":1,"Transmuted Spell":1,"Twinned Spell":"spell level"}};
  const mmOf=i=>MM[i.ed==="2014"?"2014":"2024"];

  /* ---- Weapon Mastery (2024) ---- */
  const MASTERIES=/^(cleave|graze|nick|push|sap|slow|topple|vex)$/i;
  const weapons=()=>(Sheet.weapons?Sheet.weapons():[]);
  const WMN={Barbarian:[[1,2],[4,3],[10,4]],Fighter:[[1,3],[4,4],[10,5],[16,6]],Paladin:[[1,2]],Ranger:[[1,2]],Rogue:[[1,2]]};
  const msOf=n=>(weapons().find(w=>low(w.n)===low(n))||{}).ms||"";
  /* drop a mastery word written into an attack line ("(Cleave)", "; Sap"), then add the current one for mastered weapons */
  function masteryLine(l,picks){const [n,...rest]=l.split("|");if(!rest.length)return l;const w=Sheet.weaponOf?Sheet.weaponOf(n):null;if(!w)return l;
    let tail=rest.join("|").replace(/\s*\((cleave|graze|nick|push|sap|slow|topple|vex)\)/ig,"").replace(/\s*[;,]\s*(cleave|graze|nick|push|sap|slow|topple|vex)\s*(?=$|[;,])/ig,"").replace(/\s+$/,"");
    if(picks.some(p=>low(p)===low(w.n))&&w.ms)tail+=` (${w.ms})`;return n+"|"+tail}

  const T=[
    {key:"armor",name:"Armor Model",when:i=>i.cls==="Artificer"&&armorer(i)&&i.L>=3,n:()=>1,swap:"short",need:"Smith's Tools in hand",
      opts:()=>Object.keys(MODELS).map(n=>({n,d:MODELS[n].feat.map(f=>f.split(":")[0].replace(/\s*\(.*\)/,"")).join(", ")})),
      own:["armor model","thunder pulse","defensive field","lightning launcher","powered steps","dampening field","force demolisher","giant stature"],
      attOwn:["thunder pulse","lightning launcher","force demolisher"],
      att:(m,p)=>p[0]&&MODELS[p[0]]?[modelAtt(m,p[0])]:[],
      feat:(m,p)=>{const n=p[0];if(!MODELS[n])return [];const i=info(m),I=Math.max(1,C_().mod(m,"int"));
        return [`Armor Model: ${n} (change after a Short or Long Rest with Smith's Tools in hand)`,...MODELS[n].feat.map(f=>f.replace("{L}",i.L).replace("{I}",I))]},
      infer:(m,txt)=>{const x=(txt.match(/armor model:\s*(guardian|infiltrator|dreadnaught)/i)||[])[1];return x?[x[0].toUpperCase()+x.slice(1).toLowerCase()]:[]}},
    {key:"plans",name:"Magic item plans",rule:"Replicate Magic Item",when:i=>i.cls==="Artificer"&&i.L>=2,n:i=>at(i.L,[[2,4],[6,5],[10,6],[14,7],[18,8]])+(armorer(i)&&i.L>=9?1:0),swap:"level",
      note:i=>"Replace one plan each time you gain an Artificer level."+(armorer(i)&&i.L>=9?" Improved Armorer: one extra plan, which must be armor.":""),
      opts:(m,i)=>Object.entries(PLANS).filter(([l])=>i.L>=+l).flatMap(([l,s])=>s.split("|").map(x=>({n:x.replace("*",""),d:(x.endsWith("*")?"Attunement · ":"")+"level "+l+"+"}))),
      other:i=>Object.entries(OTHER).filter(([l])=>i.L>=+l).map(([,t])=>t).join(", or "),
      own:["magic item plans"],feat:(m,p)=>p.length?[`Magic item plans: ${p.join(", ")}`]:[]},
    {key:"items",name:"Items made",rule:"Replicate Magic Item",when:i=>i.cls==="Artificer"&&i.L>=2,n:i=>at(i.L,[[2,2],[6,3],[10,4],[14,5],[18,6]])+(armorer(i)&&i.L>=9?1:0),swap:"long",need:"Tinker's Tools in hand",
      note:()=>"Each item comes from a different plan. Items stay until replaced; the oldest vanishes if you go over.",
      opts:m=>pick(m,"plans").map(n=>({n})),empty:"Choose your magic item plans first.",
      own:["replicated items"],feat:(m,p)=>p.length?[`Replicated items: ${p.join(", ")} (stay until replaced)`]:[]},
    {key:"metamagic",name:"Metamagic",when:i=>i.cls==="Sorcerer"&&i.L>=(i.ed==="2014"?3:2),n:i=>i.ed==="2014"?at(i.L,[[3,2],[10,3],[17,4]]):at(i.L,[[2,2],[10,4],[17,6]]),swap:"level",
      note:i=>i.ed==="2014"?"Tasha's optional rule: replace one option when you reach a level that gives an Ability Score Improvement.":"Replace one option each time you gain a Sorcerer level.",
      opts:(m,i)=>Object.entries(mmOf(i)).map(([n,c])=>({n,d:`${c} SP`})),
      own:["metamagic"],feat:(m,p)=>{const c=mmOf(info(m));return p.length?["Metamagic: "+p.map(n=>typeof c[n]==="number"?`${n} (${c[n]})`:n).join(", ")]:[]},
      infer:(m,txt)=>Object.keys(MM["2024"]).filter(n=>low(txt).includes(low(n)))},
    {key:"mastery",name:"Weapon Mastery",when:i=>i.ed!=="2014"&&!!WMN[i.cls],n:i=>at(i.L,WMN[i.cls]),swap:"long",
      opts:(m,i)=>weapons().filter(w=>w.ms&&(i.cls!=="Rogue"||w.c==="S"||/finesse|light/i.test(w.p))).map(w=>({n:w.n,d:w.ms})),
      own:["weapon mastery"],feat:(m,p)=>p.length?["Weapon Mastery: "+p.map(n=>`${n} (${msOf(n)||"?"})`).join(", ")]:[],
      attMap:(m,l,p)=>masteryLine(l,p),
      infer:m=>C_().attacks(m).filter(a=>/\((cleave|graze|nick|push|sap|slow|topple|vex)\)|[;,]\s*(cleave|graze|nick|push|sap|slow|topple|vex)\b/i.test(a.h+" "+a.d)).map(a=>(Sheet.weaponOf(a.n)||{}).n).filter(Boolean)}
  ];

  /* ---- state ---- */
  const chOf=m=>K().actsOf(m).ch||{};
  const list=m=>{const i=info(m);return T.filter(t=>t.when(i))};
  const tpl=k=>T.find(t=>t.key===k);
  const rawText=m=>[K().P(m).features,K().P(m).attacks].join("\n");
  function pick(m,key){const s=chOf(m)[key];if(s&&Array.isArray(s.p))return s.p;const t=tpl(key);return t&&t.infer?[...new Set(t.infer(m,rawText(m)))]:[]}
  const ruleOf=(m,key)=>((m.build||{}).swap||{})[key]||"raw";
  function canChange(m,key){const t=tpl(key),s=chOf(m)[key],r=ruleOf(m,key),R=chOf(m)._r||{},i=info(m);
    if(!s||!Array.isArray(s.p))return {ok:true,why:"First choice"};
    if(r==="any")return {ok:true,why:"The DM lets you change this any time"};
    if(s.open)return {ok:true,why:"The DM unlocked this for one change"};
    if(r==="dm")return {ok:false,why:"Ask the DM to change this"};
    if(t.swap==="short"&&Math.max(R.short||0,R.long||0)>(s.at||0))return {ok:true,why:"You've rested since the last change"};
    if(t.swap==="long"&&(R.long||0)>(s.at||0))return {ok:true,why:"You've had a Long Rest since the last change"};
    if(t.swap==="level"&&i.L>(+s.lvl||0))return {ok:true,why:"You've gained a level since the last change"};
    return {ok:false,why:"Next change: "+RULE[t.swap]}}

  /* ---- the sheet as shown: saved choices replace the lines they own, at the place the first one was ---- */
  function text(m,kind,base){let L=String(base||"").split("\n");const ch=chOf(m);if(!Object.keys(ch).length)return String(base||"");
    for(const t of list(m)){const s=ch[t.key];if(!s||!Array.isArray(s.p))continue;
      const own=kind==="attacks"?t.attOwn:t.own,add=kind==="attacks"?(t.att?t.att(m,s.p):[]):t.feat(m,s.p);
      if(own){const hit=l=>own.some(n=>low(l.replace(/^[-•*]\s*/,"")).startsWith(n));const at0=L.findIndex(hit);L=L.filter(l=>!hit(l));L.splice(at0<0?L.length:Math.min(at0,L.length),0,...add)}
      if(kind==="attacks"&&t.attMap)L=L.map(l=>l.trim()?t.attMap(m,l,s.p):l)}
    return L.join("\n")}

  /* ---- Features section block ---- */
  function blockHTML(m,ro){const L=list(m);if(!L.length)return "";const i=info(m);
    return `<section class="cb-box ch-choices"><h3>Choices</h3>${L.map(t=>{const p=pick(m,t.key),n=t.n(i),c=canChange(m,t.key),saved=!!(chOf(m)[t.key]||{}).at;
      const lk=(nm,lab)=>`<button class="ch-lk" data-c="chinfo" data-v="${t.key}" data-n="${esc(nm)}">${esc(lab||nm)}</button>`;
      return `<div class="ch-fl ch-choice"><b>${lk("",t.name)}</b> <span class="muted">${p.length?p.map(x=>lk(x)).join(", "):"Not chosen yet"}${n>1?` · ${p.length}/${n}`:""}</span>
        ${ro?"":`<button class="btn small ch-chs ${c.ok?"ok":""}" data-c="choice" data-v="${t.key}">${c.ok?(saved?"✓ Change":"Choose"):isDM()?"🔓 Change (DM)":"🔒 "+esc(c.why.replace("Next change: ",""))}</button>`}</div>`}).join("")}</section>`}

  /* ---- what a choice or one of its options does: armor models from our own text, items and weapons via the gear pop-up, the rest via the rules pop-up ---- */
  function showInfo(m,key,name){const t=tpl(key);if(!t)return;
    if(!name)return Sheet.featInfo(m,t.rule||t.name);
    if(key==="armor"&&MODELS[name]){const I=Math.max(1,C_().mod(m,"int")),L=info(m).L;const w=modal(`<h2>${esc(name)} <span class="muted">· Armor Model</span></h2><div class="ch-fline"><b>${esc(modelAtt(m,name).split("|").map(s=>s.trim()).join(" · "))}</b></div>${MODELS[name].feat.map(f=>{const [h,...r]=f.replace("{L}",L).replace("{I}",I).split(":");return `<p><b>${esc(h)}:</b>${esc(r.join(":"))}</p>`}).join("")}<p class="muted">Eberron: Forge of the Artificer. The weapon uses Intelligence for attack and damage.</p><div class="actions"><button class="btn" data-close>Close</button></div>`,"cb-modal");
      w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()});return}
    if(key==="plans"||key==="items"||key==="mastery")return Sheet.gearInfo(m,{name});
    Sheet.featInfo(m,name)}

  /* ---- change pop-up ---- */
  function open(m,key){const t=tpl(key);if(!t)return;const i=info(m),n=t.n(i),dm=isDM(),c=canChange(m,key),locked=!c.ok&&!dm;
    let cur=[...pick(m,key)];const s=chOf(m)[key]||{};
    const opts=()=>{const o=t.opts(m,i);cur.filter(x=>!o.some(y=>y.n===x)).forEach(x=>o.push({n:x,d:"your pick"}));return o};
    const w=modal(`<h2><button class="ch-lk" data-inf0>${esc(t.name)}</button></h2><p class="muted">Tap a name to see what it does. ${n>1?`Pick ${n}. `:"Pick one. "}Rules as written: change it ${RULE[t.swap]}${t.need?` (${esc(t.need)})`:""}.${t.note?" "+esc(t.note(i)):""}</p>
      <p class="ch-chs ${c.ok?"ok":""}">${c.ok?"✓ ":"🔒 "}${esc(c.why)}${!c.ok&&dm?" (you're the DM, so you can change it anyway)":""}</p>
      ${dm&&!c.ok?`<button class="btn small" data-unlock>🔓 Unlock one change for the player</button> `:""}${dm?`<label class="inline">Who can change it <select data-rule><option value="raw">Rules as written</option><option value="any">Any time</option><option value="dm">Only the DM</option></select></label>`:""}
      <div class="ch-copts"></div>
      ${t.other?`<div class="cb-addbar"><input data-oth placeholder="Or add ${esc(t.other(i))}…"${locked?" disabled":""}><button class="btn small" data-addoth${locked?" disabled":""}>＋ Add</button></div>`:""}
      ${(s.log||[]).length?`<details><summary>History</summary>${s.log.slice().reverse().map(e=>`<div class="muted">${new Date(e.at).toLocaleDateString()} · ${esc(e.by)}: ${esc(e.f||"(none)")} → ${esc(e.t||"(none)")}</div>`).join("")}</details>`:""}
      <div class="actions"><button class="btn primary" data-save${locked?" disabled":""}>Save</button><button class="btn" data-close>Cancel</button></div>`,"cb-modal");
    w.el.addEventListener("click",e=>{if(e.target.closest("[data-close]"))w.close()});
    const box=w.el.querySelector(".ch-copts"),rule=w.el.querySelector("[data-rule]");
    const ul=w.el.querySelector("[data-unlock]");if(ul)ul.onclick=()=>{const A=K().actsOf(m),ch=Object.assign({},A.ch||{});ch[key]=Object.assign({},ch[key],{open:true});K().setSheet(m,{acts:Object.assign({},A,{ch})});w.close();toast(`Unlocked: ${m.name} can change ${t.name} once`);K().refresh()};
    w.el.querySelector("[data-inf0]").onclick=()=>showInfo(m,key,"");
    if(rule){rule.value=ruleOf(m,key);rule.onchange=()=>{m.build=m.build||{};m.build.swap=Object.assign({},m.build.swap);if(rule.value==="raw")delete m.build.swap[key];else m.build.swap[key]=rule.value;commit();Sync.soon();K().refresh();toast("Saved")}}
    const draw=()=>{const o=opts();box.innerHTML=o.length?`<div class="muted">${cur.length} / ${n} chosen</div>`+o.map(x=>`<div class="ch-copt"><input type="${n>1?"checkbox":"radio"}" name="chc" aria-label="${esc(x.n)}" data-o="${esc(x.n)}"${cur.includes(x.n)?" checked":""}${locked?" disabled":""}> <button class="ch-lk" data-inf="${esc(x.n)}"><b>${esc(x.n)}</b></button>${x.d?` <span class="muted">${esc(x.d)}</span>`:""}</div>`).join(""):`<p class="muted">${esc(t.empty||"Nothing to choose from yet.")}</p>`;
      box.querySelectorAll("[data-inf]").forEach(b=>b.onclick=()=>showInfo(m,key,b.dataset.inf));
      box.querySelectorAll("[data-o]").forEach(el=>el.onchange=()=>{const v=el.dataset.o;if(n===1)cur=el.checked?[v]:[];else if(el.checked){if(cur.length>=n){el.checked=false;return toast(`You can pick ${n}`)}cur.push(v)}else cur=cur.filter(x=>x!==v);draw()})};
    draw();
    const oth=w.el.querySelector("[data-addoth]");if(oth)oth.onclick=()=>{const v=w.el.querySelector("[data-oth]").value.trim();if(!v)return;if(cur.length>=n)return toast(`You can pick ${n}`);if(!cur.includes(v))cur.push(v);w.el.querySelector("[data-oth]").value="";draw()};
    w.el.querySelector("[data-save]").onclick=()=>{const old=pick(m,key),A=K().actsOf(m),ch=Object.assign({},A.ch||{}),now=Date.now();
      const log=(s.log||[]).concat(old.join(", ")!==cur.join(", ")?[{at:now,f:old.join(", "),t:cur.join(", "),by:dm?"DM":"Player"}]:[]).slice(-10);
      ch[key]={p:cur.slice(),at:now,lvl:i.L,log};
      /* items made must come from known plans */
      if(key==="plans"&&ch.items&&Array.isArray(ch.items.p))ch.items=Object.assign({},ch.items,{p:ch.items.p.filter(x=>cur.includes(x))});
      K().setSheet(m,{acts:Object.assign({},A,{ch})});w.close();toast("Saved")}}

  /* ---- rests: remember them, then offer whatever just opened up ---- */
  async function afterRest(m,kind){const A=K().actsOf(m),ch=Object.assign({},A.ch||{});ch._r=Object.assign({},ch._r,{[kind]:Date.now()});K().setSheet(m,{acts:Object.assign({},A,{ch})});
    const L=list(m).filter(t=>(t.swap==="long"&&kind==="long")||t.swap==="short").filter(t=>ruleOf(m,t.key)!=="dm"&&t.opts(m,info(m)).length);if(!L.length)return;
    if(L.length===1){if(await ask(`Change ${L[0].name}?`,`${esc(m.name)} can change ${esc(L[0].name)} now (${esc(pick(m,L[0].key).join(", ")||"not chosen yet")}).`,["Change it","Keep it"]))return;open(m,L[0].key);return}
    const r=await ask("Change your choices?",`${esc(m.name)} can now change: ${L.map(t=>esc(t.name)).join(", ")}.`,[...L.map(t=>t.name),"Keep them"]);if(r<L.length)open(m,L[r].key)}

  return {text,blockHTML,open,showInfo,afterRest,list,pick,canChange,T}})();
