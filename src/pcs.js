/* ===== PCs: play stats + portraits for Table Mode character cards =====
   Stored on the roster member as m.pc = {stats:{str..cha}, ac, hp, speed, init (null = Dex), saves:[ab], senses, resist, langs,
   spell:{ab, dc, atk} (dc/atk blank = auto), attacks (text, one per line "Name | +5 | 1d8+3 slashing"), features (text, one per line), portrait (data URL or URL)}.
   Nothing about personality or background lives here; that stays in notes. */
const PCs=(()=>{
  const AB=["str","dex","con","int","wis","cha"],ABN={str:"STR",dex:"DEX",con:"CON",int:"INT",wis:"WIS",cha:"CHA"};
  const SKILLS=[["Acrobatics","dex"],["Animal Handling","wis"],["Arcana","int"],["Athletics","str"],["Deception","cha"],["History","int"],["Insight","wis"],["Intimidation","cha"],["Investigation","int"],["Medicine","wis"],["Nature","int"],["Perception","wis"],["Performance","cha"],["Persuasion","cha"],["Religion","int"],["Sleight of Hand","dex"],["Stealth","dex"],["Survival","wis"]];
  const SK=Object.fromEntries(SKILLS.map(([n,a])=>[n.toLowerCase(),a]));
  const isPC=m=>m.kind==="Active PC";
  const P=m=>m.pc||{};
  const has=m=>{const s=P(m).stats;return !!s&&AB.some(a=>s[a]!=null&&s[a]!=="")};
  const score=(m,a)=>{const v=P(m).stats?.[a];return v==null||v===""?10:+v};
  const mod=(m,a)=>Math.floor((score(m,a)-10)/2);
  const pb=m=>2+Math.floor(((+m.level||1)-1)/4);
  const sg=n=>(n>=0?"+":"")+n;
  function prof(m,name){const k=(m.skills||[]).find(s=>String(s.s).toLowerCase()===name.toLowerCase());if(!k)return 0;return /^(exp|expert|master)$/i.test(k.g)?2:/^novice$/i.test(k.g)?0:1}
  const skill=(m,name)=>mod(m,SK[name.toLowerCase()])+prof(m,name)*pb(m);
  const save=(m,a)=>mod(m,a)+((P(m).saves||[]).includes(a)?pb(m):0);
  const passive=(m,name)=>10+skill(m,name);
  const init=m=>P(m).init!=null&&P(m).init!==""?+P(m).init:mod(m,"dex");
  function spell(m){const s=P(m).spell||{};if(!s.ab)return null;return {ab:s.ab,dc:s.dc||8+pb(m)+mod(m,s.ab),atk:s.atk||pb(m)+mod(m,s.ab)}}
  /* "40 ft, climb 40 ft" → walk 40 (chip) + extras "climb 40 ft" (shown as a note) */
  const walk=m=>{const s=String(P(m).speed||"30"),n=s.match(/\d+/);return n?n[0]:s};
  const moves=m=>{const s=String(P(m).speed||""),i=s.search(/[,;]/);return i<0?"":s.slice(i+1).trim()};
  const lines=t=>String(t||"").split("\n").map(x=>x.trim()).filter(Boolean);
  /* plain wording for players: spell out the shorthand used on imported sheets (display only; the stored text is untouched) */
  const ABF={Str:"Strength",Dex:"Dexterity",Con:"Constitution",Int:"Intelligence",Wis:"Wisdom",Cha:"Charisma"};
  function plain(t){return String(t||"")
    .replace(/\bB\/P\/S\b/g,"bludgeoning, piercing and slashing damage")
    .replace(/\bchecks\/saves\b/g,"checks and saving throws")
    .replace(/\(?\b(\d+)\/(\d+)\s*ft\b\)?/g,"(range $1 feet, $2 with disadvantage)")
    .replace(/\bthrown (\d+)\/(\d+)\b/g,"thrown (range $1 feet, $2 with disadvantage)")
    .replace(/\bDC\s*(\d+)\s+(Str|Dex|Con|Int|Wis|Cha)\b(?:\s+save)?/g,(x,n,a)=>`${ABF[a]} saving throw, difficulty ${n}`)
    .replace(/\b(Str|Dex|Con|Int|Wis|Cha)\b/g,a=>ABF[a])
    .replace(/\bDisadv\b\.?/g,"disadvantage").replace(/\bAdv\b\.?/g,"advantage")
    .replace(/\bsaves\b/g,"saving throws").replace(/\bsave\b/g,"saving throw")
    .replace(/\bvs\.?(?=\s)/g,"against").replace(/\bDC\s*(\d+)/g,"difficulty $1")
    .replace(/\btemp HP\b/gi,"temporary hit points").replace(/\bHP\b/g,"hit points").replace(/\bAC\b/g,"Armor Class")
    .replace(/\b1 FP\b/g,"1 Focus Point").replace(/\bFP\b/g,"Focus Points").replace(/\bPB\b/g,"proficiency bonus")
    .replace(/\b(\d+)\s*\/\s*(long|short)\s*rest\b/gi,(x,n,r)=>`${n} per ${r.toLowerCase()} rest`)
    .replace(/\b(\d+)\s*\/\s*short or long rest\b/gi,"$1 per short or long rest")
    .replace(/\b(\d+)\s*ft\b/g,"$1 feet").replace(/\bft\b/g,"feet")
    .replace(/\bLong Rest\b/g,"long rest").replace(/\bShort Rest\b/g,"short rest")}
  /* "+5" → "+5 to hit"; "DC 13 Dex" → "Dexterity saving throw, difficulty 13" */
  const hitLabel=h=>/^[+-]?\d+$/.test(String(h).trim())?`${/^[+-]/.test(h.trim())?"":"+"}${h.trim()} to hit`:plain(h);
  const attacks=m=>lines(Choices.text(m,"attacks",P(m).attacks)).map(l=>{const [n,h,d]=l.split("|").map(x=>x.trim());return {n,h:h||"",d:d||""}});
  const tools=m=>(m.skills||[]).filter(s=>!SK[String(s.s).toLowerCase()]).map(s=>s.s+(/^(exp|expert|master)$/i.test(s.g)?" (expertise)":""));
  const initials=n=>String(n||"?").replace(/[^\p{L}\s]/gu,"").trim().split(/\s+/).map(w=>w[0]).slice(0,2).join("").toUpperCase();
  const pic=(m,cls)=>P(m).portrait?`<img class="${cls}" src="${esc(P(m).portrait)}" alt="">`:`<div class="${cls} pc-noimg">${esc(initials(m.name))}</div>`;
  const list=()=>Roster.sorted().filter(isPC).filter(m=>m.status!=="Left");

  /* ---------- Table Mode ---------- */
  function cardHTML(m){const p=P(m);
    return `<button class="pc-card" data-pc="${m.id}">${pic(m,"pc-pic")}
      <div class="pc-body"><div class="pc-name">${esc(m.name)}</div><div class="pc-sub">Lv ${m.level||"?"} ${esc(m.ancestry||"")}${m.player?` · ${esc(m.player)}`:""}</div>
      ${has(m)?`<div class="pc-live" data-pclive="${m.id}">${Combat.liveHTML(m)}</div>`:""}
      ${has(m)?`<div class="pc-chips"><span><b>${p.ac||"—"}</b>AC</span><span><b>${p.hp||"—"}</b>Max HP</span><span><b>${sg(init(m))}</b>Init</span><span><b>${esc(walk(m))}</b>Speed</span></div>
      <div class="pc-abs">${AB.map(a=>`<span class="${(p.saves||[]).includes(a)?"sv":""}"><i>${ABN[a]}</i>${sg(mod(m,a))}</span>`).join("")}</div>
      <div class="pc-pass">Passive Perception <b>${passive(m,"Perception")}</b> · Insight <b>${passive(m,"Insight")}</b> · Investigation <b>${passive(m,"Investigation")}</b></div>
      ${p.senses||p.resist||moves(m)?`<div class="pc-note">${esc([moves(m)&&moves(m)[0].toUpperCase()+moves(m).slice(1),p.senses,p.resist&&("Resist: "+p.resist)].filter(Boolean).join(" · "))}</div>`:""}`
      :`<div class="pc-note">No play stats yet: Roster → Edit → Play stats.</div>`}</div></button>`}
  function bigHTML(m){const p=P(m),sp=spell(m),at=attacks(m),ft=lines(Choices.text(m,"features",p.features)),tl=tools(m);
    const ABIL=`<section><h3>Abilities</h3><table class="pc-tab"><tr><th></th><th>Score</th><th>Mod</th><th>Save</th></tr>${AB.map(a=>`<tr><td>${ABN[a]}</td><td>${score(m,a)}</td><td><b>${sg(mod(m,a))}</b></td><td class="${(p.saves||[]).includes(a)?"sv":""}">${sg(save(m,a))}</td></tr>`).join("")}</table>
          <h3>Passives</h3><div class="pc-pass">Perception <b>${passive(m,"Perception")}</b> · Insight <b>${passive(m,"Insight")}</b> · Investigation <b>${passive(m,"Investigation")}</b></div></section>`,OTH=`<section><h3>Other</h3>${[["Movement",moves(m)&&p.speed],["Senses",p.senses],["Resistances",p.resist],["Languages",p.langs],["Tools",tl.join(", ")],["In the guild",[m.status,m.assign&&("operating "+Roster.assignName(m))].filter(Boolean).join(" · ")]].filter(x=>x[1]).map(([k,v])=>`<div class="row"><b>${k}:</b> ${esc(v)}</div>`).join("")||'<p class="muted">Nothing else recorded.</p>'}</section>`;
    /* with a full-body image, the narrow sections (abilities, other) sit under the picture to use that column */
    return `<div class="pc-big${p.body?" has-body":""}">${p.body?`<div class="pc-left"><img class="pc-bodyimg" src="${esc(p.body)}" alt="">${ABIL}${OTH}</div>`:""}<div><div class="pc-tools">${isDM()?'<button class="btn small" data-combat>⚔ Character sheet</button>':m.id===lsGet("ygh.myPc","")?'<button class="btn small" data-mine>★ My sheet</button>':""}${isDM()?'<button class="btn small" data-edit>✎ Edit stats</button><button class="btn small" data-goto title="Open Guild → Members at this character">↗ Go to page</button>':""}<button class="btn ghost" data-close aria-label="Close">✕</button></div>
      <div class="pc-big-head">${pic(m,"pc-bigpic")}<div><h2>${esc(m.name)}</h2><div class="pc-sub">Level ${m.level||"?"} ${esc(m.ancestry||"")}${m.player?` · played by ${esc(m.player)}`:""}</div>
        <div class="pc-chips big"><span><b>${p.ac||"—"}</b>AC</span><span><b>${p.hp||"—"}</b>Max HP</span><span><b>${sg(init(m))}</b>Initiative</span><span><b>${esc(walk(m))} ft</b>Speed</span><span><b>${sg(pb(m))}</b>Prof.</span>${sp?`<span><b>${sp.dc}</b>Spell DC</span><span><b>${sg(sp.atk)}</b>Spell atk</span>`:""}</div></div></div>
      <div class="pc-grid">
        ${p.body?ABIL.replace("<section>",'<section class="mob-only">'):ABIL}
        <section class="pc-sk"><h3>Skills</h3><div class="pc-skills">${SKILLS.map(([n,a])=>{const pr=prof(m,n);return `<span class="${pr?"on":""}${pr===2?" exp":""}">${n} <i>${ABN[a]}</i><em class="lead"></em><b>${sg(skill(m,n))}</b></span>`}).join("")}</div></section>
        ${at.length?`<section><h3>Attacks</h3><table class="pc-tab">${at.map(x=>`<tr><td><b>${esc(x.n)}</b></td><td>${esc(hitLabel(x.h))}</td><td>${esc(x.d)}</td></tr>`).join("")}</table></section>`:""}
        ${ft.length?`<section><h3>Features &amp; abilities</h3><ul class="pc-feat">${ft.map(f=>`<li>${esc(f)}</li>`).join("")}</ul></section>`:""}
        ${Combat.listHTML(m)}
        ${isDM()?dmPrivate(m):""}
        ${p.body?OTH.replace("<section>",'<section class="mob-only">'):OTH}
      </div></div></div>`}
  function tableSection(){const d=document.createElement("section");d.className="pc-section";const L=list();
    d.innerHTML=`<h2 class="pc-title">Characters</h2>${L.length?`<div class="pc-cards">${L.map(cardHTML).join("")}</div>`:!isDM()?'<p class="muted">The party hasn\'t been entered yet.</p>':'<p class="muted">Add the party in Guild → Members (type Active PC) and fill in their play stats.</p>'}`;
    d.onclick=e=>{const b=e.target.closest("[data-pc]");if(!b)return;const m=C.roster.find(x=>x.id===b.dataset.pc);if(m)openBig(m)};
    return d}
  /* full card, with in-place editing of play stats (and level) during play */
  /* DM only: the player's private notes (the DM can read and fix them) and a log of the player's own sheet edits */
  function dmPrivate(m){const L=(C.charLog||[]).filter(x=>x.id===m.id);
    return `<section class="pc-dmonly"><h3>Player's notes <span class="muted">(private: only this player and you)</span></h3><textarea data-dmnotes rows="4" placeholder="Nothing yet">${esc(Combat.notesOf(m))}</textarea>
      <details${L.length?"":" hidden"}><summary>Changes the player made to their sheet (${L.length})</summary><ul class="pc-log">${L.slice(0,60).map(x=>`<li><span class="muted">${new Date(x.at).toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span> ${x.what.map(esc).join("; ")}</li>`).join("")}</ul></details></section>`}
  /* one window per character: everything opens the Character sheet (Combat.openSheet); read-only for other players' characters */
  function openBig(m){Combat.openSheet(m)}
  /* DM change log (player edits to their own sheet), shown in the sheet's Notes for the DM */
  function changeLog(m){const L=(C.charLog||[]).filter(x=>x.id===m.id);if(!L.length)return "";
    return `<details class="ch-log"><summary>Changes ${esc(m.name)}'s player made to the sheet (${L.length})</summary><ul class="pc-log">${L.slice(0,60).map(x=>`<li><span class="muted">${new Date(x.at).toLocaleString([], {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</span> ${x.what.map(esc).join("; ")}</li>`).join("")}</ul></details>`}
  /* DM full editor (art, play stats, spells, resources): the old card's edit view, on its own */
  function editStats(m,done){const md=modal("","pc-modal"),box=md.el.querySelector(".qs-box");let d=null;
    const view=()=>{md.close();Combat.refresh();done&&done()};
    let nT=null;box.addEventListener("input",e=>{if(e.target.dataset.dmnotes==null)return;clearTimeout(nT);const v=e.target.value;nT=setTimeout(()=>Combat.setSheet(m,{notes:v}),700)});
    const form=()=>editorHTML(d).replace('<details class="pc-edit"','<details class="pc-edit" open');
    const edit=()=>{d=clone(m);d.pc=d.pc||{};
      box.innerHTML=`<div class="pc-big"><div class="pc-tools"><button class="btn ghost" data-close aria-label="Close">✕</button></div><h2>Edit ${esc(m.name)}</h2>
        <div class="grid" style="margin:10px 0;max-width:420px"><label>Level <input type="number" min="1" max="20" data-lvl value="${esc(m.level??"")}"></label></div>
        <div id="pcEdM">${form()}</div>
        <div class="actions pc-edit-bar"><button class="btn primary" data-save>Save changes</button><button class="btn" data-cancel>Cancel</button><span class="muted">Skills, tools and notes: Roster → Edit.</span></div></div>`;
      const host=box.querySelector("#pcEdM");bindEditor(host,d,()=>{host.innerHTML=form()});
      box.querySelector("[data-lvl]").oninput=e=>{d.level=e.target.value?+e.target.value:null};box.scrollTop=0};
    edit();
    box.addEventListener("click",e=>{
      if(e.target.closest("[data-close]")){if(d&&JSON.stringify(d.pc)!==JSON.stringify(m.pc||{})&&!confirmLeave(e.target.closest("[data-close]")))return;md.close();Combat.refresh()}
      else if(e.target.closest("[data-edit]")&&isDM())edit();
      else if(e.target.closest("[data-goto]")&&isDM())App.goTo("pc",m.id);
      else if(e.target.closest("[data-combat]")){md.close();Combat.openSheet(m)}
      else if(e.target.closest("[data-mine]")){md.close();UI.tab="p-char";saveUI();App.render()}
      else if(e.target.closest("[data-spinfo]")&&!d&&!e.target.closest(".pc-edit"))Combat.spellView(m,+e.target.closest("[data-spinfo]").dataset.spinfo)
      else if(e.target.closest("[data-cancel]"))view();
      else if(e.target.closest("[data-save]")){m.pc=Object.assign(d.pc,{spells:m.pc?.spells,res:m.pc?.res,inv:m.pc?.inv,coins:m.pc?.coins,acts:m.pc?.acts,spellsAt:m.pc?.spellsAt});m.level=d.level;commit();App.render();view();toast(`${m.name} updated`)}})}
  function confirmLeave(b){if(b.dataset.sure)return true;b.dataset.sure=1;b.textContent="Discard?";b.classList.add("danger");return false}

  /* ---------- Roster editor ---------- */
  function editorHTML(m){if(!/^(Active|Inactive|Retired) PC$/.test(m.kind))return "";const p=P(m);
    return `<details class="pc-edit"${has(m)?"":" open"}><summary><b>Play stats</b> <span class="muted">for the Table Mode character card</span></summary>
      <div class="pc-edit-top"><div class="pc-portrait">${pic(m,"pc-pic")}<div class="actions"><label class="btn small">Upload portrait<input type="file" accept="image/*" data-pcimg hidden></label>${p.portrait?'<button class="btn small ghost" data-pcnoimg>Remove</button>':""}</div>
        <input data-pc="portraitUrl" placeholder="…or paste an image link" value="${p.portrait&&!/^data:|^https:\/\/raw\.githubusercontent\.com\/.*\/data\/img\//.test(p.portrait)?esc(p.portrait):""}"></div>
        <div class="grid">${AB.map(a=>`<label>${ABN[a]} <input type="number" min="1" max="30" data-pcs="${a}" value="${esc(p.stats?.[a]??"")}"></label>`).join("")}
          <label>AC <input type="number" data-pc="ac" value="${esc(p.ac??"")}"></label><label>Max HP <input type="number" data-pc="hp" value="${esc(p.hp??"")}"></label>
          <label class="wide">Speed <input data-pc="speed" value="${esc(p.speed??"")}" placeholder="30 ft"></label><label>Initiative <input type="number" data-pc="init" value="${esc(p.init??"")}" placeholder="Dex mod"></label></div></div>
      <div class="pc-body-pick">${p.body?`<img src="${esc(p.body)}" alt="">`:""}<label class="btn small">${p.body?"Replace":"Upload"} full-body image<input type="file" accept="image/*" data-pcbody hidden></label>${p.body?'<button class="btn small ghost" data-pcnobody>Remove</button>':""}<span class="muted">Shown on the full character card (the portrait stays on the small card).</span></div>
      <div class="actions"><span class="muted">Saving throws</span>${AB.map(a=>`<label class="inline"><input type="checkbox" data-pcsave="${a}"${(p.saves||[]).includes(a)?" checked":""}> ${ABN[a]}</label>`).join("")}</div>
      <div class="grid"><label>Spellcasting ability <select data-pcsp="ab"><option value="">— none —</option>${AB.slice(3).map(a=>`<option value="${a}"${p.spell?.ab===a?" selected":""}>${ABN[a]}</option>`).join("")}</select></label>
        <label>Senses <input data-pc="senses" value="${esc(p.senses||"")}" placeholder="Darkvision 60 ft"></label><label>Resistances <input data-pc="resist" value="${esc(p.resist||"")}"></label><label>Languages <input data-pc="langs" value="${esc(p.langs||"")}"></label></div>
      ${(()=>{const real=C.roster.find(x=>x.id===m.id);if(!real)return '<p class="muted">Spells: save the character first, then add spells here.</p>';const T=Combat.casterType(real);
        return `${Combat.resEditHTML(real)}<div class="pc-spedit"><div class="actions"><b>Spells</b><button type="button" class="btn small" data-pcspell="add">＋ ${T==="book"?"Spellbook":"Add spells"}</button><button type="button" class="btn small" data-pcspell="paste">📋 Paste a list</button>${T!=="known"?'<button type="button" class="btn small" data-pcspell="prep">📖 Prepare spells</button>':""}<span class="muted">Saved right away (no need to press Save).</span></div>${Combat.listHTML(real,true)||'<p class="muted">No spells yet.</p>'}</div>`})()}
      <label>Attacks <span class="muted">(one per line: Name | to hit | damage)</span><textarea data-pc="attacks" rows="3" placeholder="Longsword | +5 | 1d8+3 slashing">${esc(p.attacks||"")}</textarea></label>
      <label>Features the DM should know at the table <span class="muted">(one per line, no backstory)</span><textarea data-pc="features" rows="4" placeholder="Rage (3/long rest): resistance to bludgeoning, piercing, slashing&#10;Lucky (3/long rest)">${esc(p.features||"")}</textarea></label>
      <p class="hint">Skill and save bonuses, passives and spell DC are worked out from these, the level, and the skills list above.</p></details>`}
  function bindEditor(host,m,rerender){
    host.addEventListener("input",e=>{const t=e.target;if(!t.closest(".pc-edit"))return;const p=m.pc=m.pc||{};
      if(t.dataset.pcs){(p.stats=p.stats||{})[t.dataset.pcs]=t.value===""?null:+t.value}
      else if(t.dataset.pc==="portraitUrl"){p.portrait=t.value.trim()||null}
      else if(t.dataset.pc){p[t.dataset.pc]=t.type==="number"?(t.value===""?null:+t.value):t.value}
      else if(t.dataset.pcsp){(p.spell=p.spell||{})[t.dataset.pcsp]=t.value}});
    host.addEventListener("change",async e=>{const t=e.target;if(!t.closest(".pc-edit"))return;const p=m.pc=m.pc||{};
      if(t.dataset.pcsave){const s=new Set(p.saves||[]);t.checked?s.add(t.dataset.pcsave):s.delete(t.dataset.pcsave);p.saves=AB.filter(a=>s.has(a))}
      else if(t.dataset.pcsp){(p.spell=p.spell||{})[t.dataset.pcsp]=t.value}
      else if(t.dataset.pcimg!=null&&t.files[0]){try{const v=await cropShrink(t.files[0],1);t.value="";if(v){p.portrait=v;rerender()}}catch(err){toast("Couldn't read that image")}}
      else if(t.dataset.pcbody!=null&&t.files[0]){try{const v=await cropShrink(t.files[0],0,1000,0.8,true);t.value="";if(v){p.body=v;rerender()}}catch(err){toast("Couldn't read that image")}}});
    host.addEventListener("click",e=>{const rb=e.target.closest("[data-pcres]");if(rb&&rb.closest(".pc-edit")){e.preventDefault();const real=C.roster.find(x=>x.id===m.id);if(real)Combat.resEditAct(real,rb.dataset.pcres,rb.dataset.v);return}
      const rmb=e.target.closest("[data-sprm]");if(rmb&&rmb.closest(".pc-edit")){e.preventDefault();const real=C.roster.find(x=>x.id===m.id);if(!real)return;const L=Combat.spells(real).slice(),gone=L.splice(+rmb.dataset.sprm,1)[0];Combat.setSpells(real,L);toast("Spell removed");return}
      const sb=e.target.closest("[data-pcspell],[data-spinfo]");if(sb&&sb.closest(".pc-edit")){e.preventDefault();const real=C.roster.find(x=>x.id===m.id);if(!real)return;
        if(sb.dataset.pcspell==="add")Combat.addSpell(real);else if(sb.dataset.pcspell==="paste")Combat.addSpell(real,true);else if(sb.dataset.pcspell==="prep")Combat.prepModal(real);else Combat.spellView(real,+sb.dataset.spinfo);return}
      if(e.target.dataset.pcnoimg!=null){e.preventDefault();m.pc.portrait=null;rerender()}
      else if(e.target.dataset.pcnobody!=null){e.preventDefault();m.pc.body=null;rerender()}})}
  /* crop before upload: drag the box, drag a corner to resize (aspect 1 = square). Resolves a PNG Blob, the original file for
     "Use whole image", or null when cancelled. Works with mouse and touch (pointer events). */
  function crop(file,aspect=0){return new Promise(resolve=>{const url=URL.createObjectURL(file);let done=false;
    const md=modal(`<div class="crop"><h2>Crop image</h2><p class="muted">Drag the box to move it; drag a corner to resize.${aspect?" Square for the portrait.":""}</p>
      <div class="crop-wrap"><img alt=""><div class="crop-box">${["nw","ne","sw","se"].map(h=>`<i data-h="${h}"></i>`).join("")}</div></div>
      <div class="actions"><button class="btn primary" data-ok>Use crop</button><button class="btn" data-full>Use whole image</button><button class="btn ghost" data-x>Cancel</button></div></div>`,"crop-modal");
    const el=md.el,img=el.querySelector("img"),box=el.querySelector(".crop-box"),wrap=el.querySelector(".crop-wrap");let r={x:0,y:0,w:0,h:0},W=0,H=0;
    const fin=v=>{if(done)return;done=true;URL.revokeObjectURL(url);md.close();resolve(v)};
    const draw=()=>{Object.assign(box.style,{left:r.x+"px",top:r.y+"px",width:r.w+"px",height:r.h+"px"})};
    img.onload=()=>{W=img.clientWidth;H=img.clientHeight;let w=W*.9,h=H*.9;if(aspect){w=h=Math.min(w,h)}r={x:(W-w)/2,y:(H-h)/2,w,h};draw()};
    img.onerror=()=>{toast("Couldn't read that image");fin(null)};img.src=url;
    let drag=null;
    box.addEventListener("pointerdown",e=>{e.preventDefault();box.setPointerCapture(e.pointerId);drag={h:e.target.dataset.h||"",sx:e.clientX,sy:e.clientY,o:{...r}}});
    box.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy,o=drag.o,M=30;
      if(!drag.h){r.x=Math.max(0,Math.min(W-o.w,o.x+dx));r.y=Math.max(0,Math.min(H-o.h,o.y+dy))}
      else{const L=drag.h.includes("w"),T=drag.h.includes("n");const ax=L?o.x+o.w:o.x,ay=T?o.y+o.h:o.y;   // fixed opposite corner
        let w=Math.max(M,Math.min(L?ax:W-ax,o.w+(L?-dx:dx))),h=Math.max(M,Math.min(T?ay:H-ay,o.h+(T?-dy:dy)));
        if(aspect){const s=Math.min(Math.max(w,h),L?ax:W-ax,T?ay:H-ay);w=h=Math.max(M,s)}
        r={x:L?ax-w:ax,y:T?ay-h:ay,w,h}}
      draw()});
    box.addEventListener("pointerup",()=>{drag=null});
    let dn=null;el.addEventListener("pointerdown",e=>{dn=e.target},true);el.addEventListener("click",e=>{if(e.target===el){if(dn===el)fin(null)}else if(e.target.closest("[data-x]"))fin(null);else if(e.target.closest("[data-full]"))fin(file);
      else if(e.target.closest("[data-ok]")){const k=img.naturalWidth/W,sw=r.w*k,sh=r.h*k,z=Math.min(1,3000/Math.max(sw,sh)),c=document.createElement("canvas");
        c.width=Math.max(1,Math.round(sw*z));c.height=Math.max(1,Math.round(sh*z));c.getContext("2d").drawImage(img,r.x*k,r.y*k,sw,sh,0,0,c.width,c.height);
        c.toBlob(b=>fin(b||file),"image/png")}});
    el.addEventListener("keydown",e=>{if(e.key==="Escape")fin(null)})})}
  async function cropShrink(file,aspect,...a){const b=await crop(file,aspect);return b?shrink(b,...a):null}
  /* downscale to keep the campaign file small (portraits travel inside it, so they reach GitHub with each save) */
  /* alpha=true keeps transparent backgrounds (WebP) so cut-out art sits on the dark card; falls back to JPEG on the card colour */
  function shrink(file,max=320,q=0.82,alpha=false){return new Promise((res,rej)=>{const r=new FileReader();r.onerror=rej;r.onload=()=>{const img=new Image();img.onerror=rej;img.onload=()=>{
    const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    const x=c.getContext("2d");
    if(alpha){x.drawImage(img,0,0,c.width,c.height);const w=c.toDataURL("image/webp",q);if(w.startsWith("data:image/webp")){res(w);return}x.globalCompositeOperation="destination-over";x.fillStyle="#16130f";x.fillRect(0,0,c.width,c.height);res(c.toDataURL("image/jpeg",q));return}
    x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);res(c.toDataURL("image/jpeg",q))};img.src=r.result};r.readAsDataURL(file)})}

  /* ---------- import (Guild Hall Import Format) ---------- */
  function fromImport(x){const st=x.stats||x.abilities||null,o={};
    if(st){o.stats={};AB.forEach(a=>{const v=st[a]??st[a.toUpperCase()]??st[{str:"strength",dex:"dexterity",con:"constitution",int:"intelligence",wis:"wisdom",cha:"charisma"}[a]];if(v!=null)o.stats[a]=+v})}
    ["ac","hp","init"].forEach(k=>{if(x[k]!=null)o[k]=+x[k]});if(x.speed)o.speed=String(x.speed);
    if(x.saves)o.saves=x.saves.map(s=>String(s).toLowerCase().slice(0,3)).filter(a=>AB.includes(a));
    if(x.senses)o.senses=String(x.senses);if(x.resistances||x.resist)o.resist=String(x.resistances||x.resist);if(x.languages)o.langs=[].concat(x.languages).join(", ");
    const sp=x.spellcasting||x.spell;if(sp)o.spell={ab:String(sp.ability||sp.ab||"").toLowerCase().slice(0,3),dc:sp.dc?+sp.dc:null,atk:sp.attack!=null?+String(sp.attack).replace("+",""):null};
    if(x.attacks)o.attacks=x.attacks.map(a=>typeof a==="string"?a:[a.name,a.hit??a.toHit??a.bonus,a.damage??a.dmg].filter(v=>v!=null&&v!=="").join(" | ")).join("\n");
    if(x.features)o.features=x.features.map(f=>typeof f==="string"?f:[f.name,f.text||f.desc].filter(Boolean).join(": ")).join("\n");
    if(x.spells)o.importSpells=[].concat(x.spells).map(v=>typeof v==="string"?v:v.name).filter(Boolean);
    if(x.portrait)o.portrait=String(x.portrait);if(x.bodyImage||x.body)o.body=String(x.bodyImage||x.body);
    return Object.keys(o).length?o:null}

  const calc={AB,ABN,SKILLS,SK,score,mod,pb,prof,skill,save,passive,init,spell,walk,moves,tools,attacks,lines,pic,has};
  return {plain,hitLabel,calc,changeLog,editStats,init,crop,cropShrink,openBig,shrink,tableSection,editorHTML,bindEditor,fromImport,list};
})();
