/* ================= JOB BOARD ================= */
const NOTICE_CSS=/*NOTICE_CSS*/"";
const Jobs=(()=>{
  let T=DEFAULT_JOB_TABLES;
  function reloadTables(){T=C.tables.jobs||DEFAULT_JOB_TABLES}
  const fillTpl=(s,ctx)=>s.replace(/\{(\w+)\}/g,(_,k)=>{const loc=ctx&&ctx.fill&&ctx.fill[k];const useLoc=loc&&loc.length&&Math.random()<0.65;return pickFresh(useLoc?loc:(T.fill[k]||["?"]),"fill:"+k)});
  const genreData=g=>T.genres.fantasy[g]||T.genres.other[g];
  const ctxOf=h=>h.world.genre?genreData(h.world.genre):(T.locales[h.location]||{});
  function rollRank(){const d=wpick([[0,60],[1,25],[2,15]]);return Math.max(0,S.tierRank-d)}
  function rollGenre(r){const f=T.fantasyShare.iron+(T.fantasyShare.platinum-T.fantasyShare.iron)*(r/14);
    const grp=Math.random()<f?T.genres.fantasy:T.genres.other;return wpick(Object.entries(grp).map(([k,v])=>[k,v.w]))}
  function rollWorld(r,loc){const lc=T.locales[loc];
    if(lc)return {genre:null,line:`${loc==="The Roots"?"The Roots between worlds":"Home ground"}, where ${pickFresh(lc.quirks,"lq:"+loc)}`};
    const g=rollGenre(r),gd=genreData(g);return {genre:g,line:`${cap(pickFresh(gd.places,"place:"+g))}, where ${pickFresh(gd.quirks,"quirk:"+g)}`}}
  /* names: a small recurring cast plus a large generated pool; avoids names already in play */
  function genName(){const N=T.names||{};const used=new Set([...C.roster.map(m=>m.name),...C.jobs.map(h=>h.patron&&h.patron.name)]);
    if(!N.first){return pickFresh(T.patronNames,"pname",used)}
    for(let i=0;i<20;i++){const roll=Math.random();let n;
      if(roll<0.1&&N.monikers)n=pickFresh(N.monikers,"moniker");
      else{n=`${pickFresh(N.first,"first")} ${pickFresh(N.last,"last")}`;if(N.titles&&Math.random()<0.15)n=`${pick(N.titles)} ${n}`}
      if(!used.has(n))return n}
    return `${pick(N.first)} ${pick(N.last)}`}
  function patronName(){const N=T.names||{};return Math.random()<(N.recurringChance??0.15)?pickFresh(T.patronNames,"recurring"):genName()}
  function rollPatron(){const cat=wpick(Object.entries(T.patrons).map(([k,v])=>[k,v.w]));const arch=pick(Object.keys(T.patrons[cat].archetypes));
    return {cat,arch,name:patronName(),quirk:pickFresh(T.patronQuirks,"pquirk")}}
  function rollIncentive(r,size,p){const ladder=["common","uncommon","rare","very rare","legendary"];
    let rar=ladder.indexOf(pick(T.rarityByTier[tierOf(r)]));if(size==="Small")rar--;if(size==="Major")rar++;rar=Math.max(0,Math.min(4,rar));
    const own=T.patrons[p.cat].archetypes[p.arch]||[],tk=own.filter(k=>!BONUS_KINDS.includes(k)&&T.items[k]);
    const kind=tk.length?pick(tk):pick(TANGIBLE_FALLBACK.filter(k=>T.items[k]));const item=pickFresh(T.items[kind][ladder[rar]],"item:"+kind+":"+ladder[rar]);return {kind,rarity:ladder[rar],item}}
  /* every job pays something the party can hold (gold + a tangible incentive); sometimes the patron adds an intangible bonus (favor, information) */
  const BONUS_KINDS=["favor","info"],TANGIBLE_FALLBACK=["potion","scroll","wondrous"],BONUS_CHANCE={Small:.25,Standard:.35,Major:.5};
  function rollBonus(r,size,p,force){if(!force&&Math.random()>=(S.bonusChance?.[size]??BONUS_CHANCE[size]??.35))return null;const ladder=["common","uncommon","rare","very rare","legendary"];
    let rar=ladder.indexOf(pick(T.rarityByTier[tierOf(r)]));if(size==="Small")rar--;if(size==="Major")rar++;rar=Math.max(0,Math.min(4,rar));
    const own=(T.patrons[p.cat].archetypes[p.arch]||[]).filter(k=>BONUS_KINDS.includes(k)),kind=pick(own.length?own:BONUS_KINDS);
    const L=(T.items[kind]||{})[ladder[rar]];return L&&L.length?{kind,rarity:ladder[rar],item:pickFresh(L,"item:"+kind+":"+ladder[rar])}:null}
  const bonusTxt=h=>h.bonus?` + ${h.bonus.item}`:"";
  /* open notices: anyone may take the job, the notice shows the job site; closed ("by arrangement"): apply with the patron, details on acceptance,
     and once the party accepts, the notice comes off the board (h.accepted). Odds of open by type; any job can be flipped. */
  const OPEN_ODDS={Hunt:.85,Extermination:.85,Investigation:.3,"World Crisis":.3,Rescue:.15};
  const rollOpen=type=>Math.random()<(S.openOdds?.[type]??OPEN_ODDS[type]??.05);
  const isOpenJob=h=>h.open??(h.type==="Hunt"||h.type==="Extermination");
  const onBoard=h=>h.final&&!h.done&&!h.accepted;
  function rollGold(r,size,p){const base=T.goldBaseByLevel[recLevel(r)]||100;
    const g=base*(T.sizes.goldMult[size]||1)*(T.patrons[p.cat].wealth||1)*(0.75+Math.random()*0.5);return g<20?Math.round(g):Math.round(g/5)*5}
  const guildFee=h=>Math.round(h.gold*S.feePct/100);
  function newHook(r){
    r=r??rollRank();const tier=tierOf(r);
    let type=wpick(Object.entries(T.jobTypes).map(([k,w])=>[k,w[tier]]));
    let size=wpick(T.sizes.names.map((n,i)=>[n,T.sizes.weights[tier][i]]));
    if(type==="World Crisis"&&size==="Small")size="Standard";
    const loc=type==="World Crisis"?wpick(T.locations.names.slice(3).map((n,i)=>[n,T.locations.weights[tier][i+3]||1])):wpick(T.locations.names.map((n,i)=>[n,T.locations.weights[tier][i]]));
    const p=rollPatron(),world=rollWorld(r,loc);
    let gold=rollGold(r,size,p);const bounty=(type==="Hunt"||type==="Extermination")&&C.guild.uniques.some(u=>u.name==="Wanted Board");
    if(bounty)gold=Math.round(gold*1.2/5)*5;
    const job={id:uid(),bounty,rank:r,type,size,location:loc,world,patron:p,
      objective:fillTpl(pickFresh(T.objectives[type],"obj:"+type),world.genre?genreData(world.genre):T.locales[loc]),incentive:rollIncentive(r,size,p),bonus:rollBonus(r,size,p),gold,
      complication:Math.random()*100<S.jobComp?pickFresh(T.complications,"jcomp"):null,
      contribution:Math.round((r+1)*(T.sizes.contribution[size]||1)),kept:false,final:false,worldBlock:null,expanded:null,title:null,giverAt:null,site:null,open:rollOpen(type),accepted:false};job.giverAt=Places.giver(job);job.site=Places.site(job);return job;
  }
  function rerollField(h,f){
    if(f==="bonus"){h.bonus=h.bonus?null:rollBonus(h.rank,h.size,h.patron,true);return}
    if(f==="world"){h.world=rollWorld(h.rank,h.location);h.worldBlock=null;h.objective=fillTpl(pickFresh(T.objectives[h.type],"obj:"+h.type),ctxOf(h));h.site=Places.site(h)}
    if(f==="site")h.site=Places.site(h);
    if(f==="giver")h.giverAt=Places.giver(h);
    if(f==="patron"){h.patron=rollPatron();h.giverAt=Places.giver(h);h.incentive=rollIncentive(h.rank,h.size,h.patron);h.bonus=rollBonus(h.rank,h.size,h.patron);h.gold=rollGold(h.rank,h.size,h.patron);if(h.bounty)h.gold=Math.round(h.gold*1.2/5)*5}
    if(f==="objective")h.objective=fillTpl(pickFresh(T.objectives[h.type],"obj:"+h.type),ctxOf(h));
    if(f==="incentive")h.incentive=rollIncentive(h.rank,h.size,h.patron);
    if(f==="complication")h.complication=pickFresh(T.complications,"jcomp");
    h.expanded=null;
  }
  const rollWorldBlock=()=>({magic:pickFresh(T.worldBlock.magic,"wbm"),faction:pickFresh(T.worldBlock.factions,"wbf"),threat:pickFresh(T.worldBlock.threats,"wbt")});
  function rollBoard(){const kept=C.jobs.filter(h=>h.kept||h.final);
    const n=Math.max(S.hMin,Math.min(S.hMax,S.hMin+rnd(S.hMax-S.hMin+1)));
    const fresh=[];for(let i=kept.length;i<n;i++)fresh.push(newHook());C.jobs=[...kept,...fresh];commit();render()}
  function budget(h){const lvl=Math.max(1,Math.min(20,S.partyLevel)),b=T.xpBudget[lvl];
    return {low:b[0]*S.partySize,mod:b[1]*S.partySize,high:b[2]*S.partySize,plan:T.fightPlan[h.size]}}

  /* expand */
  /* default title names what the job is about (the beast, person, item...), read back out of the objective via its template */
  const SUBJ=["beast","doom","pests","person","item","ingredient","livestock","crime","faction","mystery","spot"],RX=new Map();
  const tplRx=t=>{if(!RX.has(t)){const keys=[];RX.set(t,{keys,rx:new RegExp("^"+t.replace(/[.*+?^$()|[\]\\]/g,"\\$&").replace(/\{(\w+)\}/g,(_,k)=>{keys.push(k);const L=k==="count"&&T.fill.count;return L?"("+L.map(v=>v.replace(/[.*+?^$()|[\]\\]/g,"\\$&")).join("|")+")":"(.+?)"})+"$","i")})}return RX.get(t)};
  const SMALL=new Set(["a","an","the","of","to","in","on","at","for","and","or","from","by","with","its","their"]);
  const titleCase=x=>x.replace(/^(a|an|some)\s+/i,"").split(" ").map((w,i)=>i&&SMALL.has(w.toLowerCase())?w.toLowerCase():w.charAt(0).toUpperCase()+w.slice(1)).join(" ");
  function subjectOf(h){for(const t of T.objectives[h.type]||[]){const {keys,rx}=tplRx(t),m=rx.exec(h.objective||"");if(!m)continue;
      const k=SUBJ.find(k=>keys.includes(k));if(k)return titleCase(m[keys.indexOf(k)+1]);}return null}
  const hookTitle=h=>{if(h.expanded?.title||h.title)return h.expanded?.title||h.title;const s=subjectOf(h);return s?`${h.type}: ${s}`:`${h.type} for ${titleCase(h.patron.arch)}`};
  /* players see the plain table title and notice until the DM adds the quest to the party's quests (h.accepted) */
  const plainTitle=h=>{if(h.title)return h.title;const s=subjectOf(h);return s?`${h.type}: ${s}`:`${h.type} for ${titleCase(h.patron.arch)}`};
  const playerTitle=h=>h.accepted?hookTitle(h):plainTitle(h);
  const hookSummary=h=>`${hookTitle(h)} [${rankName(h.rank)}, ${h.size}]. Patron: ${h.patron.name}, ${h.patron.arch} (${h.patron.cat}), who ${h.patron.quirk}. Wants the party to ${h.objective}. Location: ${h.location}${h.world.genre?` (${h.world.genre})`:""}: ${h.world.line}.${h.giverAt?` The patron can be found at ${Places.label(h.giverAt)} (${Places.blurb(h.giverAt)}).`:""}${h.site?` The job takes place at ${Places.label(h.site)} (${Places.blurb(h.site)}).`:""}${Worlds.label(h)?` The world is called ${Worlds.label(h)}.`:""}`;
  function prompt(h,b){return `You are helping a DM prep a D&D 5e (2024 rules preferred, 2014 monsters allowed) job for a guild campaign.
Setting: one universal World Tree (Yggdrasil) grows through the planes; branches rise into many worlds of many genres; a city sits at its base and inside it. Guilds rank Iron→Bronze→Silver→Gold→Platinum. The party belongs to a young Adventurer's Guild founded by Mordecai (gruff, sarcastic changeling). Tone: whimsical and strange with a hopeful heart. The DM runs about 1 fight per short rest, 2 per long rest.

JOB HOOK:
${hookSummary(h)}
Reward: ${fmt(h.gold)} gp plus ${h.incentive.item} (${h.incentive.rarity})${h.bonus?`, and as a bonus ${h.bonus.item} (an intangible, reusable-if-used-well perk; make it something creative players can lean on)`:""}. The patron also pays the guild a ${fmt(guildFee(h))} gp fee.
${h.complication?`DM-only complication to weave in: ${h.complication}`:"No complication."}
Party: ${S.partySize} characters of level ${S.partyLevel}. XP budget per encounter (2024 DMG): Low ${b.low}, Moderate ${b.mod}, High ${b.high}. Fight plan: ${b.plan}.

Return ONLY JSON with this shape:
{"title": short evocative job title,
 "summary": 2 sentences for the DM,
 "beats": [3 short scene beats, each one sentence],
 "encounters": [2 or 3 example builds: {"name": string, "difficulty": "Low"|"Moderate"|"High", "monsters": "e.g. 2 × Gnoll (CR 1/2), 1 × Hyena", "xp": total XP number, "reskin": one sentence reskinning to the world's genre}],
 "complication": ${h.complication?"one-sentence way the complication shows up":"null"},
 "rewardNote": one sentence on how/when the reward is delivered,
 "notice" (${isOpenJob(h)?"an OPEN notice: anyone may take the job, so it may say where the trouble is":"a BY-ARRANGEMENT notice: the party must apply with the patron, so don't reveal the exact job site; hint that details come on acceptance"}): {"heading": e.g. "BY ORDER OF" or "HELP WANTED" or "BOUNTY", "title": short in-world title, "body": 2-4 sentences written in-world by the patron (their voice and quirk), no DM secrets, "reward": short in-world reward line, "deadline": short in-world deadline only if the job is truly time-sensitive, else "", "signature": how the patron signs}}
Make the world feel coherent: treat its quirk as a grounded, everyday fact of life there and let it touch the job where natural. Use real official monster names, keep each build's XP within the budget for its difficulty.`}
  function fallback(h){return {ai:false,title:`${h.type}: ${h.patron.arch}`,summary:`${h.patron.name} needs the party to ${h.objective}.`,
    beats:[`Meet ${h.patron.name} (${h.patron.quirk}).`,`Travel to ${h.location.toLowerCase()} and ${h.objective}.`,`Return for payment${h.complication?", once the complication surfaces":""}.`],
    encounters:[],complication:h.complication,rewardNote:"Paid on return.",notice:basicNotice(h)}}
  const basicNotice=h=>({heading:"HELP WANTED",title:playerTitle(h),body:`Seeking capable adventurers to ${h.objective}. Inquire with ${h.patron.name}.`,reward:`${fmt(h.gold)} gold & ${h.incentive.item}${h.bonus?`, plus ${h.bonus.item.charAt(0).toLowerCase()+h.bonus.item.slice(1)}`:""}`,deadline:"",signature:h.patron.name});
  function expand(h,btn){const b=budget(h);aiRun({prompt:prompt(h,b),fallback:fallback(h),btn,apply:x=>{h.expanded=x;commit();render()}})}

  /* suggest edits: plain-language request -> Claude rewrites the job (and its prep card) */
  function jobEditPrompt(h,req){const b=budget(h),sz=T.sizes;
    const cur={title:hookTitle(h),type:h.type,size:h.size,objective:h.objective,patron:{name:h.patron.name,arch:h.patron.arch,cat:h.patron.cat,quirk:h.patron.quirk},
      worldLine:h.world.line,open:isOpenJob(h),gold:h.gold,incentive:{item:h.incentive.item,rarity:h.incentive.rarity,kind:h.incentive.kind},bonus:h.bonus?h.bonus.item:"",complication:h.complication||null};
    return `You are helping a DM revise a D&D 5e (2024 rules preferred, 2014 monsters allowed) job for a guild campaign set around the World Tree (Yggdrasil). Tone: whimsical and strange with a hopeful heart.

CURRENT JOB (JSON):
${JSON.stringify(cur,null,1)}
Context: ${hookSummary(h)}
Guild rank of the job: ${rankName(h.rank)} (fixed). Party: ${S.partySize} characters of level ${S.partyLevel}. XP budget per encounter (2024 DMG): Low ${b.low}, Moderate ${b.mod}, High ${b.high}.
Job types: ${Object.keys(T.jobTypes).join(", ")}.
Sizes: ${sz.names.map(n=>`${n} = ${sz.blurb[n]}, gold ×${sz.goldMult[n]}, fight plan: ${T.fightPlan[n]}`).join("; ")}.
"open": true = an open notice anyone may take (shows the job site); false = by arrangement with the patron (one party at a time, details on acceptance). Rarities: common, uncommon, rare, very rare, legendary. Incentive kinds (always something the party can hold): ${Object.keys(T.items).filter(k=>!BONUS_KINDS.includes(k)).join(", ")}. "bonus" is an optional extra intangible (a favor, access, an introduction or true information; open-ended and reusable is fine), or "" for none.
${h.expanded&&h.expanded.ai!==false?`CURRENT PREP CARD (JSON):\n${JSON.stringify({title:h.expanded.title,summary:h.expanded.summary,beats:h.expanded.beats,encounters:h.expanded.encounters,complication:h.expanded.complication,rewardNote:h.expanded.rewardNote,notice:h.expanded.notice})}\n`:""}
THE DM'S REQUESTED CHANGES:
${req}

Apply the requested changes and keep everything else as close to the current job as possible. Keep the whole job consistent with the change (e.g. a shorter size means a tighter objective, fewer beats/fights and gold scaled by the size multipliers; a magic item reward should be a real official item of a rarity fitting the rank and size).
Return ONLY JSON: {"job": same shape as CURRENT JOB (type and size must be from the lists; gold a number), ${h.expanded&&h.expanded.ai!==false?`"prep": same shape as CURRENT PREP CARD, revised to match (encounters within the XP budget, real official monster names; notice body written in-world by the patron, no DM secrets),`:`"prep": null,`} "changes": one short sentence describing what you changed}`}
  function applyEdit(h,r){const j=r.job||r,old=h.size;
    if(j.title)h.title=String(j.title);
    if(T.jobTypes[j.type])h.type=j.type;
    if(T.sizes.names.includes(j.size))h.size=j.size;
    if(j.objective)h.objective=String(j.objective);
    if(j.patron)["name","arch","cat","quirk"].forEach(k=>{if(j.patron[k])h.patron[k]=String(j.patron[k])});
    if(j.worldLine)h.world.line=String(j.worldLine);
    if(+j.gold>=0&&j.gold!==""&&j.gold!=null)h.gold=Math.round(+j.gold);
    if(j.incentive)["item","rarity","kind"].forEach(k=>{if(j.incentive[k])h.incentive[k]=String(j.incentive[k])});
    if("complication" in j)h.complication=j.complication||null;
    if(typeof j.open==="boolean")h.open=j.open;
    if("bonus" in j)h.bonus=j.bonus?{kind:h.bonus?.kind||"favor",rarity:h.bonus?.rarity||h.incentive.rarity,item:String(j.bonus)}:null;
    if(h.size!==old)h.contribution=Math.round((h.rank+1)*(T.sizes.contribution[h.size]||1));
    if(r.prep&&typeof r.prep==="object")h.expanded=Object.assign({ai:true},r.prep,{title:j.title||r.prep.title});
    else if(h.expanded&&j.title)h.expanded.title=String(j.title);
    (h.edits=h.edits||[]).push({at:Date.now(),req:r._req||"",changes:r.changes||""});if(h.edits.length>10)h.edits.shift();
    commit();App.render()}
  function suggestEdit(h){aiEditModal({title:hookTitle(h),sub:`Describe what to change in plain words; Claude rewrites the quest${h.expanded?" and its prep card":""} and keeps the rest.`,
    placeholder:"e.g. Make the reward a magic item · Trim this to a single session · Make the patron a nervous gnome baker",prompt:req=>jobEditPrompt(h,req),apply:(r,req)=>{r._req=req;applyEdit(h,r)}})}

  /* render */
  function render(){
    if(!$("#jobBoard"))return;
    const el=$("#jobBoard");el.innerHTML="";
    $("#jobAI").textContent=AI.mode()==="none"?"No Claude connection: Expand fills in from the tables and gives you a prompt to copy into Claude.":`Expand asks Claude (${AI.mode()==="claude"?"built in":"your API key"}) for the prep card and Quest Notice.`;
    if(!C.jobs.length){el.innerHTML='<p class="muted">Pick the guild tier and roll the board.</p>';return}
    $("#jobsAll").hidden=UI.jobView!=="dm";$("#jobsAll").textContent=UI.jobsAllOpen?"Collapse all":"Open all";
    let fixed=false;C.jobs.forEach(h=>{if(h.giverAt===undefined){h.giverAt=Places.giver(h);fixed=true}if(h.site===undefined){h.site=Places.site(h);fixed=true}});if(fixed)commit();
    C.jobs.forEach((h,i)=>el.appendChild(UI.jobView==="dm"?dmCard(h):noticeCard(h,i)));
  }
  const openMap=()=>(UI.jobsOpen=UI.jobsOpen||{});
  const isOpen=h=>h.id in openMap()?openMap()[h.id]:!!UI.jobsAllOpen;
  function setOpen(h,v){openMap()[h.id]=v;saveUI()}
  const moreMenu=items=>`<details class="more"><summary class="btn small ghost" title="More actions">⋯</summary><div class="menu">${items}</div></details>`;
  function closedCard(h){
    const d=document.createElement("div");d.className="card closed"+(h.final?" final":h.kept?" kept":"");d.dataset.job=h.id;
    d.innerHTML=`<h3 class="tog" data-act="toggle" title="Show details"><span class="chev" data-act="toggle">▸</span>${esc(hookTitle(h))}</h3>
    <div class="badges"><span class="badge t${tierOf(h.rank)}">${rankName(h.rank)}</span><span class="badge">${h.size}</span>${h.world.genre?`<span class="badge"><i>${esc(h.world.genre)}</i></span>`:`<span class="badge">${esc(h.location)}</span>`}${h.bounty?'<span class="badge gold">Bounty</span>':""}<span class="badge open-tog" data-act="opentog" title="Open: anyone may take it and the notice shows the job site. By arrangement: apply with the patron; comes off the board once accepted. Click to switch.">${isOpenJob(h)?"Open notice":"By arrangement"}</span>${h.accepted&&!isOpenJob(h)?'<span class="badge gold">Accepted</span>':""}${h.final?'<span class="badge leaf">Final</span>':""}${h.expanded?'<span class="badge leaf">Prepped</span>':""}${h.done?`<span class="badge ${h.done==="success"?"leaf":"red"}">${h.done==="success"?"✓ Completed":"✗ Failed"}</span>`:""}</div>
    <div class="row">${esc(cap(h.objective))}</div>
    <div class="row muted">${esc(h.patron.name)} · <span style="color:var(--gold)">${fmt(h.gold)} gp</span> + ${esc(h.incentive.item)}${h.bonus?` <span class="muted">+ bonus</span>`:""}</div>
    <div class="actions"><button class="btn small" data-act="keep">${h.kept?"★ Kept":"☆ Keep"}</button><button class="btn small" data-act="final">${h.final?"✓ Final":"Mark final"}</button>
      <span class="act-end">${moreMenu(`${h.final&&!h.done?`<button class="btn small ghost" data-act="present">📺 Show players</button>`:""}${h.done?`<button class="btn small ghost" data-act="reopen">↺ Reopen job (removes its points)</button>`:`${h.final?`<button class="btn small ghost" data-act="accept">${h.accepted?"↺ Remove from the party's quests (simple notice back on the board)":"✓ Add to the party's quests (players see the full name and details)"}</button>`:""}<button class="btn small ghost" data-act="complete">✓ Completed (+${Standing.jobPts(h)} ${esc(Standing.short())})</button><button class="btn small ghost" data-act="failed">✗ Failed</button>`}<button class="btn small ghost" data-act="expand">${h.expanded?"Re-expand":"Expand"} with prep card</button><button class="btn small ghost" data-act="paid">Paid → treasury (+${fmt(guildFee(h))} gp)</button><button class="btn small ghost" data-act="aiedit">✎ Suggest edits</button><button class="btn small ghost" data-act="ra">📜 Read-aloud intro</button><button class="btn small ghost" data-act="reroll">↻ Reroll job</button><button class="btn small ghost" data-act="copy">Copy as text</button><button class="btn small ghost danger" data-act="del">✕ Delete</button>`)}</span></div>`;
    d.addEventListener("click",ev=>onCardClick(h,ev));return d}
  function dmCard(h,compact){
    if(!compact&&!isOpen(h))return closedCard(h);
    const d=document.createElement("div");d.className="card"+(h.final?" final":h.kept?" kept":"");d.dataset.job=h.id;
    const b=budget(h),t=tierOf(h.rank),x=h.expanded,wb=h.worldBlock;
    d.innerHTML=`<h3${compact?"":' class="tog" data-act="toggle" title="Collapse"'}>${compact?"":'<span class="chev" data-act="toggle">▾</span>'}${esc(hookTitle(h))}</h3>
    <div class="badges"><span class="badge t${t}">${rankName(h.rank)}</span><span class="badge">${h.size} · ${esc(T.sizes.blurb[h.size]||"")}</span><span class="badge">Rec. lvl ${recLevel(h.rank)}</span><span class="badge">+${Standing.jobPts(h)} ${esc(Standing.short())}</span>${h.done?`<span class="badge ${h.done==="success"?"leaf":"red"}">${h.done==="success"?"✓ Completed":"✗ Failed"}</span>`:""}${h.bounty?'<span class="badge gold">Bounty +20%</span>':""}${h.accepted?'<span class="badge gold">Party\'s quest</span>':""}<span class="badge open-tog" data-act="opentog" title="Open: anyone may take it and the notice shows the job site. By arrangement: apply with the patron; comes off the board once accepted. Click to switch.">${isOpenJob(h)?"Open notice":"By arrangement"}</span>${h.accepted&&!isOpenJob(h)?'<span class="badge gold">Accepted</span>':""}${h.final?'<span class="badge leaf">Final</span>':""}</div>
    <div class="row"><b>Where:</b> ${esc(h.location)}${h.world.genre?` · <i>${esc(h.world.genre)}</i>`:""}${compact?"":'<span class="reroll" data-f="world" title="Reroll world">↻</span>'}<br>${esc(h.world.line)}
      ${h.world.genre&&!compact?`<span class="reroll" data-act="wb">${wb?"hide details":"＋ world details"}</span>`:""}</div>
    ${wb?`<div class="worldblock">${esc(wb.magic)}. Local power: ${esc(wb.faction)}. Threat: ${esc(wb.threat)}.</div>`:""}
    ${h.site?`<div class="row"><b>Site:</b> ${esc(Places.label(h.site))}${compact?"":'<span class="reroll" data-f="site" title="Reroll site">↻</span>'}<br><span class="muted">${esc(cap(Places.blurb(h.site)))}</span></div>`:""}
    ${Worlds.jobRow(h,compact)}
    <div class="row"><b>Patron:</b> ${esc(h.patron.name)}, ${esc(h.patron.arch)} <span class="muted">(${esc(h.patron.cat)})</span>, ${esc(h.patron.quirk)}${compact?"":'<span class="reroll" data-f="patron" title="Reroll patron">↻</span>'}${compact?"":patronLinks(h)}${h.giverAt?`<br><span class="muted">Find them at ${esc(Places.label(h.giverAt))}: ${esc(Places.blurb(h.giverAt))}.</span>${compact?"":'<span class="reroll" data-f="giver" title="Reroll where to find them">↻</span>'}`:""}</div>
    <div class="row"><b>Job:</b> ${esc(cap(h.objective))}${compact?"":'<span class="reroll" data-f="objective" title="Reroll job">↻</span>'}</div>
    <div class="row"><b>Reward:</b> ${fmt(h.gold)} gp + ${esc(h.incentive.item)} <span class="muted">(${h.incentive.rarity})</span>${compact?"":'<span class="reroll" data-f="incentive" title="Reroll incentive">↻</span>'}${h.bonus?`<br><b>Bonus:</b> ${esc(h.bonus.item)} <span class="muted">(${h.bonus.kind==="info"?"information":"favor"})</span>`:""}${compact?"":`<span class="reroll" data-f="bonus" title="${h.bonus?"Remove bonus":"Add a bonus favor or information"}">${h.bonus?"✕":"＋ bonus"}</span>`}<br><span class="muted">Guild fee: ${fmt(guildFee(h))} gp to the treasury</span></div>
    ${h.complication?`<div class="dm"><b>DM:</b> ${esc(h.complication)}${compact?"":'<span class="reroll" data-f="complication">↻</span>'}</div>`:""}
    ${x?expandedHTML(h,x,b):""}
    ${encHTML(h,b,compact)}
    ${compact?"":`<div class="actions">
      <button class="btn small primary" data-act="expand">${x?"Re-expand":"Expand"}</button>
      <button class="btn small" data-act="keep">${h.kept?"★ Kept":"☆ Keep"}</button>
      <button class="btn small" data-act="final">${h.final?"✓ Final":"Mark final"}</button>
      <span class="act-end">${moreMenu(`${h.final&&!h.done?`<button class="btn small ghost" data-act="present">📺 Show players</button>`:""}${h.done?`<button class="btn small ghost" data-act="reopen">↺ Reopen job (removes its points)</button>`:`${h.final?`<button class="btn small ghost" data-act="accept">${h.accepted?"↺ Remove from the party's quests (simple notice back on the board)":"✓ Add to the party's quests (players see the full name and details)"}</button>`:""}<button class="btn small ghost" data-act="complete">✓ Completed (+${Standing.jobPts(h)} ${esc(Standing.short())})</button><button class="btn small ghost" data-act="failed">✗ Failed</button>`}<button class="btn small ghost" data-act="paid">Paid → treasury (+${fmt(guildFee(h))} gp)</button><button class="btn small ghost" data-act="aiedit">✎ Suggest edits</button><button class="btn small ghost" data-act="ra">📜 Read-aloud intro</button><button class="btn small ghost" data-act="reroll">↻ Reroll job</button><button class="btn small ghost" data-act="copy">Copy as text</button><button class="btn small ghost danger" data-act="del">✕ Delete</button>`)}</span></div>`}`;
    if(!compact&&x&&x.prompt)d.querySelector(".actions").appendChild(aiButtons(x,r=>{h.expanded=r;commit();render()}));
    d.addEventListener("click",ev=>onCardClick(h,ev));d.addEventListener("change",ev=>onCardChange(h,ev));
    return d;
  }
  function onCardChange(h,ev){if(ev.target.dataset.wsel!=null){Worlds.setJobWorld(h,ev.target.value);App.render()}
    else if(ev.target.dataset.enclink!=null&&ev.target.value){const en=C.encounters.find(e=>e.id===ev.target.value);if(en){en.jobId=h.id;commit();App.render();toast(`${en.name} linked to this quest`)}}}
  function onCardClick(h,ev){const f=ev.target.dataset.f,a=ev.target.dataset.act;if(!f&&!a)return;
      ev.target.closest("details.more")?.removeAttribute("open");
      if(a==="present"){Live.present("job",h.id);return}
      if(/^enc/.test(a||"")){encAct(h,a,ev.target.dataset.v);return}
      if(a==="toggle"){setOpen(h,!isOpen(h));render();return}
      if(f)rerollField(h,f);
      else if(a==="wb")h.worldBlock=h.worldBlock?null:rollWorldBlock();
      else if(a==="expand"){if(!isOpen(h)){setOpen(h,true);render();expand(h,$(`[data-job="${h.id}"] [data-act="expand"]`));return}expand(h,ev.target);return}
      else if(a==="keep")h.kept=!h.kept;
      else if(a==="opentog"){h.open=!isOpenJob(h);toast(h.open?"Open notice: anyone may take it; the notice shows the job site":"By arrangement: apply with the patron; details on acceptance")}
      else if(a==="accept"){h.accepted=!h.accepted;Sync.soon();toast(h.accepted?"Added to the party's quests: players now see its full name and notice":"Back on the board as a plain notice")}
      else if(a==="final"){h.final=!h.final;if(h.final){h.kept=true;h.finalAt=h.finalAt||Date.now();const w=Worlds.forJob(h);NPCs.fromPatron(h,true);if(w)setTimeout(()=>toast(`World: ${w.name}, through ${w.gate}`),0)}}
      else if(a==="savenpc")NPCs.fromPatron(h);
      else if(a==="pguild"){const m=NPCs.fromPatron(h,true);if(NPCs.isMember(m)){toast(`${m.name} is already in the guild`);return}NPCs.addToGuild(m);return}
      else if(a==="usenpc"){const row=ev.target.parentElement;if(row.querySelector("select"))return;const L=NPCs.all();if(!L.length){toast("No saved NPCs yet");return}
        const sel=document.createElement("select");sel.innerHTML='<option value="">Choose an NPC…</option>'+L.map(m=>`<option value="${m.id}">${esc(m.name)}${m.title?` (${esc(m.title)})`:""}</option>`).join("");
        sel.onchange=()=>{if(sel.value){NPCs.usePatron(h,sel.value);App.render()}};row.appendChild(sel);return}
      else if(a==="complete")Standing.completeJob(h,true);
      else if(a==="failed")Standing.completeJob(h,false);
      else if(a==="reopen")Standing.reopenJob(h);
      else if(a==="paid"){const fee=guildFee(h);C.guild.treasury=(C.guild.treasury||0)+fee;toast(`+${fmt(fee)} gp to the treasury`)}
      else if(a==="reroll"){const k=h.kept;Object.assign(h,newHook(),{kept:k})}
      else if(a==="del"){C.jobs.splice(C.jobs.indexOf(h),1);setTimeout(()=>toast("Job deleted · Ctrl+Z to undo"),0)}
      else if(a==="copy"){copyText(cardText(h));return}
      else if(a==="aiedit"){suggestEdit(h);return}
      else if(a==="ra"){ReadAloud.open(ReadAloud.job(h));return}
      commit();App.render()}
  function patronLinks(h){const m=h.patron.npcId&&C.roster.find(x=>x.id===h.patron.npcId);
    return ` ${m?'<span class="badge leaf">saved NPC</span>':'<span class="reroll" data-act="savenpc" title="Save the patron to Roster → NPCs">save NPC</span>'} <span class="reroll" data-act="usenpc" title="Use a saved NPC as the patron">⇄ use NPC</span> ${m&&NPCs.isMember(m)?"":'<span class="reroll" data-act="pguild" title="Add the patron to the guild">＋ guild</span>'}`}
  /* ---------- quest encounters (DM only): saved = C.encounters with jobId, ideas = Claude's builds not saved yet ---------- */
  const ideas=h=>[...(h.expanded?.encounters||[]).map((e,i)=>({e,k:"x"+i})),...(h.encIdeas||[]).map((e,i)=>({e,k:"i"+i}))];
  const ideaAt=(h,k)=>k[0]==="x"?[h.expanded.encounters,+k.slice(1)]:[h.encIdeas,+k.slice(1)];
  function encHTML(h,b,compact){const S0=C.encounters.filter(e=>e.jobId===h.id);if(S0.map(Bestiary.resolveMissing).some(Boolean))setTimeout(commit,0);const I=compact?[]:ideas(h),others=C.encounters.filter(e=>e.jobId!==h.id);
    if(compact&&!S0.length)return "";
    return `<div class="q-enc"><h4>Encounters <span class="badge">DM only</span></h4>
      ${!compact?`<div class="muted q-enc-b">Budget for ${S.partySize} × lvl ${S.partyLevel}: Low ${fmt(b.low)} · Moderate ${fmt(b.mod)} · High ${fmt(b.high)} XP</div>`:""}
      ${S0.map(en=>{const d=Bestiary.difficulty(en);return `<div class="q-encs"><div><b>${esc(en.name)}</b> <span class="badge ${d.cls}">${esc(d.lab)} · ${fmt(d.xp)} XP</span><br><span>${esc(Bestiary.summary(en)||"No monsters yet")}</span>${en.note?`<br><i class="muted">${esc(en.note)}</i>`:""}</div>
        <div class="actions"><button class="btn small primary" data-act="encrun" data-v="${en.id}">${Home.isPinned("enc",en.id)?"Open on Home":"📌 Run on Home"}</button>${compact?"":`<button class="btn small" data-act="encedit" data-v="${en.id}">Edit</button><button class="btn small ghost" data-act="encunlink" data-v="${en.id}" title="Unlink from this quest (keeps it in the Bestiary)">✕</button>`}</div></div>`}).join("")}
      ${I.length?`<div class="q-ideas"><div class="muted">Ideas from Claude: save the ones you like.</div>${I.map(({e,k})=>`<div class="q-idea"><div><b>${esc(e.name)}</b> <span class="muted">(${esc(e.difficulty||"?")}, ${fmt(+e.xp||0)} XP)</span>: ${esc(e.monsters)}${e.reskin?`<br><i class="muted">${esc(e.reskin)}</i>`:""}</div>
        <div class="actions"><button class="btn small primary" data-act="encsave" data-v="${k}">Save</button><button class="btn small ghost" data-act="encdrop" data-v="${k}" title="Remove this idea">✕</button></div></div>`).join("")}</div>`:""}
      ${!S0.length&&!I.length?'<p class="muted">No encounters yet. Ask Claude for ideas, build one, or link one from the Bestiary.</p>':""}
      ${compact?"":`<div class="actions"><button class="btn small" data-act="encmore">✦ Suggest encounters</button><button class="btn small" data-act="encnew">＋ Build one</button>
        ${others.length?`<select data-enclink><option value="">Link an encounter…</option>${others.map(e=>`<option value="${e.id}">${esc(e.name)}${e.jobId?" (on another quest)":""}</option>`).join("")}</select>`:""}</div>`}</div>`}
  function encPrompt(h,b,req){const have=[...C.encounters.filter(e=>e.jobId===h.id).map(e=>`${e.name}: ${Bestiary.summary(e)}`),...ideas(h).map(({e})=>`${e.name}: ${e.monsters}`)];
    return `You are helping a DM prep fights for a D&D 5e job (2024 rules and Monster Manual preferred; 2014 monsters allowed; official monsters only, balanced by the rules). Guild campaign around a World Tree whose branches reach worlds of every genre. Tone: whimsical and strange with a hopeful heart.
JOB: ${hookSummary(h)}${h.expanded?.summary?`\nPREP SUMMARY: ${h.expanded.summary}`:""}${h.complication?`\nDM-only complication: ${h.complication}`:""}
Party: ${S.partySize} characters of level ${S.partyLevel}. XP budget per encounter (2024 DMG): Low ${b.low}, Moderate ${b.mod}, High ${b.high}.
${have.length?`Already planned (don't repeat these):\n- ${have.join("\n- ")}\n`:""}${req?`The DM asks for: ${req}\n`:""}
Return ONLY JSON: {"encounters": [3 new builds that fit this job: {"name": short scene name, "difficulty": "Low"|"Moderate"|"High", "monsters": "e.g. 2 × Gnoll, 1 × Hyena" using exact official monster names, "xp": total XP number within the budget for its difficulty, "reskin": one sentence on how it looks and plays in this world}]}`}
  function suggestEnc(h){const b=budget(h);
    const m=modal(`<h2>Suggest encounters</h2><p class="muted">${esc(hookTitle(h))}. Claude suggests 3 new fights for this quest. Optional: say what you want.</p>
      <textarea class="ae-req" rows="3" style="width:100%" placeholder="e.g. one fight on a rope bridge · something that can be talked down · a tough boss for the end"></textarea>
      <div class="actions"><button class="btn primary" data-a="go">${AI.mode()==="none"?"Make Claude prompt":"✦ Suggest with Claude"}</button><button class="btn" data-a="x">Cancel</button></div><div class="ae-fb"></div>`);
    const ta=m.el.querySelector("textarea"),go=m.el.querySelector('[data-a="go"]'),fb=m.el.querySelector(".ae-fb");m.el.querySelector('[data-a="x"]').onclick=m.close;
    const done=r=>{const L=(r.encounters||[]).filter(e=>e&&e.monsters);if(!L.length)return toast("No encounters in that reply");
      if(h.expanded){(h.expanded.encounters=h.expanded.encounters||[]).push(...L)}else(h.encIdeas=h.encIdeas||[]).push(...L);m.close();commit();App.render();toast(`${L.length} encounter ideas added`)};
    const manual=(pr,msg)=>{fb.innerHTML=`<p class="muted">${esc(msg)}</p><div class="actions"><button class="btn small">Copy Claude prompt</button></div>`;fb.querySelector("button").onclick=()=>copyText(pr);fb.appendChild(pasteBox(done));go.disabled=false};
    go.onclick=async()=>{const pr=encPrompt(h,b,ta.value.trim());if(AI.mode()==="none")return manual(pr,"No Claude connection: copy the prompt into Claude, then paste its reply here.");
      go.disabled=true;go.innerHTML='<span class="spin">✦</span> Thinking…';try{done(await AI.json(pr))}catch(e){manual(pr,`Claude couldn't do this one (${e.message}). You can copy the prompt and paste a result.`)}}}
  async function encAct(h,a,v){
    if(a==="encrun"){if(!Home.isPinned("enc",v))Home.toggle("enc",v);commit();App.go("home",`.tile[data-ref="${v}"]`);return}
    if(a==="encedit"){App.go("bestiary",`[data-enc="${v}"]`);return}
    if(a==="encunlink"){const en=C.encounters.find(e=>e.id===v);if(en){en.jobId="";commit();App.render();toast(`${en.name} unlinked (still in the Bestiary)`)}return}
    if(a==="encnew"){const en={id:uid(),name:`${hookTitle(h)}: fight ${C.encounters.filter(e=>e.jobId===h.id).length+1}`,jobId:h.id,groups:[]};C.encounters.unshift(en);commit();App.go("bestiary",`[data-enc="${en.id}"]`);return}
    if(a==="encmore")return suggestEnc(h);
    const [L,i]=ideaAt(h,v),e=L&&L[i];if(!e)return;
    if(a==="encdrop"){L.splice(i,1);commit();App.render();return}
    if(a==="encsave"){const {missing}=await Bestiary.fromText(e.name,e.monsters,h.id,e.reskin||"");L.splice(i,1);commit();App.render();
      toast(missing.length?`Saved; not in the Bestiary yet: ${missing.join(", ")}`:`${e.name} saved to this quest`)}}
  function expandedHTML(h,x,b){
    return `<div class="expanded">${x.note?`<p class="muted">${esc(x.note)}</p>`:""}
     ${x.summary?`<p>${esc(x.summary)}</p>`:""}
     <h4>Beats</h4><ol>${(x.beats||[]).map(s=>`<li>${esc(s)}</li>`).join("")}</ol>
     <h4>Encounters</h4>
     <div class="muted" style="font-size:14.5px">Budget for ${S.partySize} × lvl ${S.partyLevel}: Low ${fmt(b.low)} · Moderate ${fmt(b.mod)} · High ${fmt(b.high)} XP. ${esc(b.plan)}.</div>
     <p class="muted" style="font-size:14.5px">Claude's ideas and your saved fights are in the Encounters section below.</p>
     ${x.notice&&!h.accepted?`<p class="muted" style="font-size:14.5px">Players still see the plain notice${h.final?"":" (once it's final)"}. The title and notice Claude wrote show up for them when you add this to the party's quests (⋯ menu).</p>`:""}
     ${x.complication?`<div class="dm"><b>Complication:</b> ${esc(x.complication)}</div>`:""}
     <h4>Reward</h4><p>${fmt(h.gold)} gp + ${esc(h.incentive.item)} (${h.incentive.rarity})${h.bonus?`. Bonus: ${esc(h.bonus.item)}`:""}. ${esc(x.rewardNote||"")}</p></div>`;
  }
  const noticeData=h=>Object.assign({},h.accepted&&h.expanded?.notice||basicNotice(h),{signature:h.patron.name}); // the signature is always just the patron's name
  function noticeWhere(h){const where=h.site?Places.label(h.site):Worlds.label(h)||(h.world?.genre?"Another world (gate assigned by the Guild)":h.location);
    const giver=h.giverAt?`${esc(h.patron.name)}, ${esc(Places.label(h.giverAt))}`:esc(h.patron.name);
    if(isOpenJob(h)||h.accepted)return `<div class="nwhere"><div><b>Job site:</b> ${esc(where)}</div><div><b>${h.accepted&&!isOpenJob(h)?"Contact:":"Questions?"}</b> ${h.accepted&&!isOpenJob(h)?giver:`Find ${giver}.`}</div></div>`;
    return `<div class="nwhere"><div><b>Apply in person:</b> ${giver}</div><div>Details given on acceptance.</div></div>`}
  function noticeHTML(h,rot){const n=noticeData(h);
    return `<div class="notice" style="--rot:${rot||0}deg"><div class="nhead">${esc(n.heading)}</div><div class="ntitle">${esc(n.title)}</div><div class="nbody">${esc(n.body)}</div><hr class="nrule">
      ${noticeWhere(h)}<div class="nreward">Reward: ${esc(n.reward)}</div><div class="nfoot"><span>${/^until filled\.?$/i.test(n.deadline||"")?"":esc(n.deadline||"")}</span><span>Rank: ${rankName(h.rank)} or above</span></div>
      <div class="sig">~ ${esc(n.signature)}</div><div class="stamp">${h.accepted&&!isOpenJob(h)?"TAKEN":`${TIERS[tierOf(h.rank)].toUpperCase()}<br>TIER`}</div></div>`}
  function noticeCard(h,i){const n=noticeData(h),w=document.createElement("div");w.className="notice-wrap";
    w.innerHTML=noticeHTML(h,((i*37)%7-3)*0.6)+`<div class="actions">${h.expanded?"":'<span class="muted" style="font-size:14px">Basic notice. Expand in DM view for a written one.</span>'}<button class="btn small" data-act="copyn">Copy notice text</button></div>`;
    w.querySelector('[data-act="copyn"]').onclick=()=>copyText(`${n.heading}\n${n.title}\n\n${n.body}\n\nReward: ${n.reward}\n${/^until filled\.?$/i.test(n.deadline||"")||!n.deadline?"":n.deadline+" · "}Rank: ${rankName(h.rank)} or above\n~ ${n.signature}`);
    return w}
  function cardText(h){const x=h.expanded,b=budget(h);
    let s=`${hookTitle(h)} [${rankName(h.rank)} · ${h.size} · rec. lvl ${recLevel(h.rank)} · +${Standing.jobPts(h)} ${Standing.short()} · ${isOpenJob(h)?"open notice":"by arrangement"}${h.accepted&&!isOpenJob(h)?", accepted":""}]
Where: ${h.location}${h.world.genre?` (${h.world.genre})`:""}: ${h.world.line}
Patron: ${h.patron.name}, ${h.patron.arch} (${h.patron.cat}), ${h.patron.quirk}
Job: ${cap(h.objective)}
Reward: ${fmt(h.gold)} gp + ${h.incentive.item} (${h.incentive.rarity})${h.bonus?`; bonus: ${h.bonus.item}`:""}; guild fee ${fmt(guildFee(h))} gp`;
    if(h.complication)s+=`\nDM complication: ${h.complication}`;
    if(x){s+=`\n\n${x.summary||""}\nBeats:\n${(x.beats||[]).map((t,i)=>`${i+1}. ${t}`).join("\n")}\nBudget: Low ${b.low} / Moderate ${b.mod} / High ${b.high} XP. ${b.plan}`;
      (x.encounters||[]).forEach(e=>s+=`\n- ${e.name} (${e.difficulty}, ${e.xp} XP): ${e.monsters}. ${e.reskin||""}`)}
    return s}
  function acceptedHTML(){const f=C.jobs.filter(h=>h.final&&!h.done&&h.accepted);if(!f.length)return "";
    return `<h2 class="pv-h">Our guild's quests</h2><div class="pr-notices">${f.map(h=>`<div class="pr-notice accepted" data-job="${h.id}">${noticeHTML(h,0)}</div>`).join("")}</div>`}
  /* Player View (newest first, unseen on top): a compact list (tap a row for the full notice) or the full notices; "New" until this device has seen the board once */
  let seenNow=null;
  function playerBoardHTML(){const f=C.jobs.filter(onBoard);if(!f.length)return "";
    const mode=UI.pBoard||"list",idx=new Map(C.jobs.map((h,i)=>[h.id,i]));
    const seen=new Set(lsGet("ygh.seenJobs",[]));seenNow=seenNow||new Set();f.forEach(h=>{if(!seen.has(h.id))seenNow.add(h.id)});
    lsSet("ygh.seenJobs",[...new Set([...seen,...f.map(h=>h.id)])].slice(-300));
    const L=f.slice().sort((a,b)=>(seenNow.has(b.id)-seenNow.has(a.id))||((b.finalAt||0)-(a.finalAt||0))||(idx.get(b.id)-idx.get(a.id)));
    const seg=(k,v,l,cur)=>`<button class="btn small${cur===v?" on":""}" data-${k}="${v}">${l}</button>`;
    const bar=`<div class="pq-bar"><div class="seg">${seg("pboard","list","List",mode)}${seg("pboard","notices","Notices",mode)}</div></div>`;
    if(mode==="notices")return bar+`<div class="pr-notices">${L.map(h=>`<div class="pr-notice" data-job="${h.id}">${seenNow.has(h.id)?'<span class="pq-new">New</span>':""}${noticeHTML(h,0)}</div>`).join("")}</div>`;
    return bar+`<div class="pq-list">${L.map(h=>{const n=noticeData(h);return `<details class="pq" data-job="${h.id}"${UI.pJobOpen===h.id?" open":""}><summary>
      <span class="pq-t">${esc(n.title)}${seenNow.has(h.id)?'<span class="pq-new">New</span>':""}</span>
      <span class="pq-r">${esc(n.reward)}</span><span class="pq-p muted">From ${esc(h.patron.name)}</span></summary><div class="pr-notice">${noticeHTML(h,0)}</div></details>`}).join("")}</div>`}
  function noticesPrintHTML(){const f=C.jobs.filter(onBoard);if(!f.length)return "";
    return `<div class="pr-notices">${f.map(h=>`<div class="pr-notice" data-job="${h.id}">${noticeHTML(h,0)}</div>`).join("")}</div>`}
  const PRINT_CSS=NOTICE_CSS+`.pr-notices{display:grid;grid-template-columns:1fr;gap:24px;max-width:640px;margin:0 auto}.pr-notice{break-inside:avoid;page-break-inside:avoid;padding-top:12px}.notice{transform:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}`;

  function initControls(){
    const sel=$("#tierSel");sel.innerHTML="";
    for(let r=0;r<15;r++){const o=document.createElement("option");o.value=r;o.textContent=`${rankName(r)} (lvl ${recLevel(r)})`;sel.appendChild(o)}
    sel.value=S.tierRank;$("#pl").value=S.partyLevel;$("#ps").value=S.partySize;
    $("#vDM").classList.toggle("on",UI.jobView==="dm");$("#vNotice").classList.toggle("on",UI.jobView!=="dm");
  }
  function bind(){
    $("#jobsAll").onclick=()=>{UI.jobsAllOpen=!UI.jobsAllOpen;UI.jobsOpen={};saveUI();render()};
    $("#tierSel").onchange=e=>{S.tierRank=+e.target.value;commit();App.render()};
    $("#pl").onchange=e=>{S.partyLevel=Math.max(1,Math.min(20,+e.target.value||3));commit();render()};
    $("#ps").onchange=e=>{S.partySize=Math.max(1,+e.target.value||4);commit();render()};
    $("#rollBtn").onclick=rollBoard;
    $("#vDM").onclick=()=>{UI.jobView="dm";saveUI();initControls();render()};
    $("#vNotice").onclick=()=>{UI.jobView="notice";saveUI();initControls();render()};
  }
  return {playerBoardHTML,reloadTables,render,initControls,bind,dmCard,hookTitle,playerTitle,setOpen,budget,noticesPrintHTML,acceptedHTML,isOpenJob,PRINT_CSS,genName,rollGenre,tables:()=>T};
})();
