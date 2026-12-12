/* Guided level-up (Dec 2026): one pop-up with numbered steps, opened from the character ⚙ (DM, or the player on their own
   character). It shows what the new level brings (each feature opens its rules), works out HP, and offers the always-prepared
   spells, ability scores, attack bonuses and uses per rest. Players' changes travel like the quick editor's (a full sheet edit
   in live pcspells, applied and logged on the DM's device); the DM's commit to C. Single-class characters only. */
const LevelUp=(()=>{
  const HD={Barbarian:12,Fighter:10,Paladin:10,Ranger:10,Sorcerer:6,Wizard:6};
  const AB=["str","dex","con","int","wis","cha"],ABN={str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"};
  const K=()=>Combat.K,md=v=>Math.floor(((+v||10)-10)/2),pbOf=L=>2+Math.floor((L-1)/4),sg=n=>(n<0?"−":"+")+Math.abs(n);
  /* raise "+N" to-hit and "DC N" in the second column of each attack line */
  function bump(text,d){return String(text||"").split("\n").map(l=>{const c=l.split("|");if(c.length<2||!d)return l;
    c[1]=c[1].replace(/([+-])\s*(\d+)/,(x,s,n)=>{const v=(s==="-"?-1:1)*+n+d;return (v<0?"-":"+")+Math.abs(v)}).replace(/\bDC\s*(\d+)/i,(x,n)=>"DC "+(+n+d));return c.join("|")}).join("\n")}
  async function open(m){const L0=+m.level||1;if(L0>=20){toast(`${m.name} is already level 20`);return}const L=L0+1;
    const w=modal(`<h2>Level up: ${esc(m.name)}</h2><div class="lu-body"><p class="muted">Looking up level ${L}…</p></div>`,"cb-modal lu-modal"),box=w.el.querySelector(".lu-body");
    let info;try{info=await RulesCheck.levelInfo(m,L)}catch(e){box.innerHTML=`<p>${esc(e.message)}</p><p class="muted">You can still change the level by hand with ✎ Edit.</p>`;return}
    const p=K().P(m),b=info.b,hd=info.hd||HD[b.cls]||8,ft=String(b.feats||"").toLowerCase(),st0=Object.assign({},p.stats||{});
    const extra=(/\btough\b/.test(ft)?2:0)+(/dwarf/i.test(b.sp)?1:0)+(/draconic/i.test(b.sub)?1:0);
    /* the rules index leaves out the generic Ability Score Improvement rows, so its levels are fixed here */
    const asi=[4,8,12,16,19].concat(b.cls==="Fighter"?[6,14]:b.cls==="Rogue"?[10]:[]).includes(L)?{n:b.ed==="2024"&&L===19?"Epic Boon":"Ability Score Improvement"}:null;
    const feats=info.feats.filter(f=>!/ability score improvement|epic boon|subclass( feature)?$/i.test(f.n));
    const res=K().resList(m),pbUp=pbOf(L)>pbOf(L0);let mana0=0,mana1=0;try{mana0=K().manaMax(m);mana1=K().manaMax(Object.assign({},m,{level:L}))}catch(e){}
    let n=0;const step=t=>`<h3 class="ch-seth">${++n}. ${t}</h3>`;
    box.innerHTML=`<p class="muted">${esc(b.cls||"Class not set")}${b.sub?` (${esc(b.sub)})`:""}, ${b.ed} rules: level ${L0} → <b>${L}</b>. Tap a name to read what it does.</p>
      ${!b.cls?`<p class="lu-warn">This character's class isn't recorded, so new features can't be looked up.${isDM()?" Set it in ⚙ → ✓ Rules check.":" Ask the DM to set it."}</p>`:""}
      ${step("Hit points")}<div class="seg ch-seg"><button class="btn on" data-hpm="avg">Take the average (${hd/2+1})</button><button class="btn" data-hpm="roll">I rolled a d${hd}</button></div>
      <label class="lu-roll" hidden>Your d${hd} roll <input type="number" inputmode="numeric" min="1" max="${hd}" data-roll></label><p data-hpline></p>
      ${step("New features")}${feats.length?`<div class="lu-list">${feats.map((f,i)=>`<label class="lu-row"><input type="checkbox" data-f="${i}"${f.have?"":" checked"}><button class="btn small" data-read="${esc(f.n)}">${esc(f.n)}</button><span class="muted">${esc(f.src)}${f.have?" · already on the sheet: check if it improves":""}</span></label>`).join("")}</div><p class="muted">Ticked ones are added to the features list.</p>`
        :`<p class="muted">Nothing new by name at this level. Features you already have may get stronger: check your class table.</p>`}
      ${!b.sub&&info.subs.length&&L<=3?`<p class="lu-warn">No subclass recorded yet. If this level gives one (${info.subs.slice(0,6).map(esc).join(", ")}${info.subs.length>6?"…":""}), the DM can set it in ⚙ → ✓ Rules check.</p>`:""}
      ${asi?`${step(esc(asi.n))}<p class="muted">Add 2 to one score, or 1 to two (20 at most), or take a feat instead.</p><div class="lu-asi">${AB.map(a=>`<label><span>${ABN[a]} ${st0[a]??"?"}</span><select data-asi="${a}"><option value="0">+0</option><option value="1">+1</option><option value="2">+2</option></select></label>`).join("")}</div>
        <label class="lu-feat">Or a feat <input data-feat placeholder="e.g. War Caster"></label><p class="lu-warn" data-asiw hidden></p>`:""}
      ${info.spells.length||mana1>mana0?`${step("Spells")}${info.spells.length?`<p>Always prepared from now on:</p><div class="lu-list">${info.spells.map((s,i)=>`<label class="lu-row"><input type="checkbox" data-sp="${i}" checked><span>${esc(s)}</span></label>`).join("")}</div>`:""}
        ${mana1>mana0?`<p>Mana: <b>${mana0} → ${mana1}</b>${p.mana!=null&&p.mana!==""?` <span class="muted">(this sheet has a fixed maximum of ${esc(p.mana)}; the DM changes it in the full editor)</span>`:""}.</p>`:""}<p class="muted">New spells you learn or prepare at this level go on the Spells part of the sheet afterwards.</p>`:""}
      ${pbUp||asi?`${step("Attacks")}<p class="muted">${pbUp?`Proficiency bonus goes from ${sg(pbOf(L0))} to ${sg(pbOf(L))}, so to-hit and save DCs below are already raised by 1. `:""}${asi?"If you raise a score your attacks use, adjust those numbers too.":""}</p><textarea rows="4" data-atk>${esc(bump(p.attacks,pbUp?1:0))}</textarea>`:""}
      ${res.length?`${step("Uses per rest")}<p class="muted">Check if any of these go up at level ${L}.</p><div class="lu-res">${res.map((r,i)=>`<label><span>${esc(r.name)}</span><input data-res="${i}" value="${esc(r.max??"")}"></label>`).join("")}</div>`:""}
      <div class="actions"><button class="btn primary" data-go>⬆ Level up to ${L}</button><button class="btn" data-close>Cancel</button></div>`;
    const q=s=>[...box.querySelectorAll(s)],one=s=>box.querySelector(s);let hpMode="avg";
    const stats=()=>{const s=Object.assign({},st0);q("[data-asi]").forEach(x=>{const v=+x.value;if(v)s[x.dataset.asi]=Math.min(20,(+s[x.dataset.asi]||10)+v)});return s};
    const hpNew=()=>{const c0=md(st0.con),c1=md(stats().con),die=hpMode==="roll"?Math.max(1,Math.min(hd,+one("[data-roll]").value||0)):hd/2+1;
      return {gain:die+c1+extra+(c1-c0)*L0,die,c1,why:`${hpMode==="roll"?"rolled "+die:"average "+die}, Con ${sg(c1)}${extra?`, +${extra} (${[/\btough\b/.test(ft)&&"Tough",/dwarf/i.test(b.sp)&&"Dwarf",/draconic/i.test(b.sub)&&"Draconic"].filter(Boolean).join(", ")})`:""}${c1>c0?`, +${(c1-c0)*L0} for raising Con on earlier levels`:""}`}};
    const draw=()=>{const h=hpNew(),old=+p.hp||0;one("[data-hpline]").innerHTML=`Max HP <b>${old} → ${Math.max(old+1,old+h.gain)}</b> <span class="muted">(${esc(h.why)})</span>`;
      const tot=q("[data-asi]").reduce((a,x)=>a+ +x.value,0),wn=one("[data-asiw]");if(wn){wn.hidden=tot<=2;wn.textContent="That's more than 2 points: pick +2 to one score or +1 to two."}};
    draw();box.addEventListener("input",draw);box.addEventListener("change",draw);
    box.addEventListener("click",async e=>{const t=e.target;
      const r=t.closest("[data-read]");if(r){e.preventDefault();Sheet.featInfo(m,r.dataset.read);return}
      const hm=t.closest("[data-hpm]");if(hm){hpMode=hm.dataset.hpm;q("[data-hpm]").forEach(x=>x.classList.toggle("on",x===hm));one(".lu-roll").hidden=hpMode!=="roll";if(hpMode==="roll")one("[data-roll]").focus();draw();return}
      if(t.closest("[data-close]")){w.close();return}
      if(!t.closest("[data-go]"))return;
      if(q("[data-asi]").reduce((a,x)=>a+ +x.value,0)>2){toast("Ability scores: 2 points at most");return}
      if(hpMode==="roll"&&!(+one("[data-roll]").value>=1)){toast(`Type your d${hd} roll first`);one("[data-roll]").focus();return}
      const add=feats.filter((f,i)=>one(`[data-f="${i}"]`)?.checked).map(f=>f.n),feat=(one("[data-feat]")?.value||"").trim();if(feat)add.push(feat);
      const cur=String(p.features||"").replace(/\s+$/,""),pc={stats:stats(),ac:p.ac??null,hp:(+p.hp||0)+Math.max(1,hpNew().gain),speed:p.speed||"",init:p.init??null,saves:p.saves||[],senses:p.senses||"",resist:p.resist||"",langs:p.langs||"",
        attacks:one("[data-atk]")?one("[data-atk]").value.trim():p.attacks||"",features:[cur,...add].filter(Boolean).join("\n"),spell:p.spell||{}};
      const ed={at:Date.now(),level:L,pc,skills:m.skills||[]};
      const list=K().spells(m).slice();info.spells.forEach((s,i)=>{if(one(`[data-sp="${i}"]`)?.checked)list.push(RulesCheck.spellEntry(m,s))});
      const rs=res.map((x,i)=>{const v=one(`[data-res="${i}"]`);return v?Object.assign({},x,{max:v.value.trim()}):x});
      if(isDM()){K().applyEdit(m,ed);if(feat){const bb=RulesCheck._rec(m,true);bb.feats=[bb.feats,feat].filter(Boolean).join(", ")}K().setSheet(m,{list,res:rs});commit();Sync.soon()}
      else{K().applyEdit(m,ed);K().setSheet(m,{list,res:rs,edit:ed})}
      w.close();App.render();done(m,L,add)});
  }
  /* what changed, with each new feature opening its rules; the DM also gets the rules check count */
  function done(m,L,add){const w=modal(`<h2>${esc(m.name)} is level ${L}</h2>${add.length?`<p>New on the sheet:</p><div class="lu-list">${add.map(n=>`<button class="btn small" data-read="${esc(n)}">${esc(n)}</button>`).join("")}</div>`:""}
      <p class="muted">${isDM()?"Checking the sheet against the rules…":"Your DM sees these changes in the sheet's change log."}</p><div class="actions"><button class="btn primary" data-close>Done</button></div>`,"cb-modal lu-modal");
    w.el.addEventListener("click",e=>{const r=e.target.closest("[data-read]");if(r){Sheet.featInfo(m,r.dataset.read);return}const o=e.target.closest("[data-rc]");if(o){w.close();RulesCheck.open(m);return}if(e.target.closest("[data-close]"))w.close()});
    if(isDM())RulesCheck.count(m).then(k=>{const el=w.el.querySelector("p.muted:last-of-type");if(el)el.innerHTML=k?`Rules check: ${k} thing${k>1?"s":""} to look at. <button class="btn small" data-rc>Open</button>`:"Rules check: everything matches ✓"})}
  return {open,_t:{bump}}})();
