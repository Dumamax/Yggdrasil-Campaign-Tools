/* ===== READ-ALOUD: "📜 Describe" boxed text the DM can read word for word (monsters, encounters, NPCs, places, worlds, shops, quests) =====
   Saved in C.readAloud = {key:{text,at,req}} (keys like "npc:<id>", "mon:<id>", "mon:<id>@<encId>", "enc:<id>", "place:<area|i>",
   "area:<id>", "world:<id>", "shop:<id>", "job:<id>"). Written by Claude (API or copy/paste); DM only. It's original writing, so it can
   live in the public save, but it never includes book text: monsters are described from name, type and look only. */
const ReadAloud=(()=>{
  const store=()=>C.readAloud||(C.readAloud={});
  const paras=t=>String(t||"").split(/\n\s*\n|\n/).map(x=>x.trim()).filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join("");
  function prompt(o,req,prev){return `You are writing boxed "read-aloud" text for a D&D 5e game: the passage the DM reads word for word to the players, like the italic boxed text in a published adventure module or a well-written fantasy novel.
Campaign: one universal World Tree (Yggdrasil) whose branches reach worlds of every genre; a city sits at its base and inside its roots; the players belong to a young adventurers' guild. Tone: whimsical and strange with a hopeful heart, vivid but grounded.
WHAT TO DESCRIBE: ${o.what}
DETAILS (for you; the players don't know all of this):
${JSON.stringify(o.data,null,1)}
${o.context?`CONTEXT: ${o.context}\n`:""}${prev?`PREVIOUS VERSION (improve on it, don't repeat it):\n${prev}\n`:""}${req?`THE DM ASKS FOR: ${req}\n`:""}
Rules: write in second person, present tense, as if the players are experiencing it now ("You see…"). Lead with the strongest image, then use sight, sound, smell and motion; end on something the players can react to. 2 short paragraphs, about 90-160 words, unless the DM asks otherwise. No game terms or numbers (no AC, HP, CR, damage, DCs, condition names as rules). Never reveal secrets, hidden motives, stats or names the players wouldn't know yet; describe what they can perceive. Plain text, no headings, no quotation marks around the whole thing.
Return ONLY JSON: {"text": "the read-aloud text, paragraphs separated by a blank line"}`}
  /* o = {key, title, what, data, context} */
  function open(o){const cur=store()[o.key];
    const md=modal(`<div class="ra"><h2>📜 ${esc(o.title)}</h2><p class="muted">Read-aloud description: read it word for word to the players.</p>
      <div class="ra-box">${cur?paras(cur.text):'<p class="muted ra-empty">Nothing written yet.</p>'}</div>
      <label class="ra-req">Direction for Claude <span class="muted">(optional)</span><input placeholder="e.g. shorter · spookier · they arrive at night in the rain · focus on the smell"></label>
      <div class="actions"><button class="btn primary" data-r="go">${cur?"↻ Rewrite":"✦ Write it"}${AI.mode()==="none"?" (Claude prompt)":""}</button>${cur?'<button class="btn" data-r="copy">Copy</button><button class="btn ghost" data-r="del">Delete</button>':""}<button class="btn ghost" data-close>Close</button></div><div class="ra-fb"></div></div>`,"ra-modal");
    const el=md.el,fb=el.querySelector(".ra-fb"),go=el.querySelector('[data-r="go"]');
    const done=r=>{const t=String(r.text||r.data?.text||"").trim();if(!t){toast("No text in that reply");return}store()[o.key]={text:t,at:Date.now()};commit();md.close();open(o)};
    const manual=(pr,msg)=>{fb.innerHTML=`<p class="muted">${esc(msg)}</p><div class="actions"><button class="btn small">Copy Claude prompt</button></div>`;fb.querySelector("button").onclick=()=>copyText(pr);fb.appendChild(pasteBox(done));go.disabled=false;go.textContent="↻ Try again"};
    el.addEventListener("click",async e=>{const a=e.target.closest("[data-r]")?.dataset.r;if(e.target.closest("[data-close]"))return md.close();if(!a)return;
      if(a==="copy")return copyText(store()[o.key]?.text||"");
      if(a==="del"){if(!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent="Delete? Click again";return}delete store()[o.key];commit();md.close();return open(o)}
      if(a==="go"){const pr=prompt(o,el.querySelector(".ra-req input").value.trim(),store()[o.key]?.text);
        if(AI.mode()==="none")return manual(pr,"No Claude connection: copy the prompt into Claude, then paste its reply here.");
        go.disabled=true;go.innerHTML='<span class="spin">✦</span> Writing…';try{done(await AI.json(pr))}catch(err){manual(pr,`Claude couldn't do it (${err.message}). You can copy the prompt and paste a result.`)}}});
    el.querySelector(".ra-req input").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();go.click()}})}
  const has=key=>!!(C.readAloud&&C.readAloud[key]);
  const btn=(attrs,label)=>`<button class="btn small" ${attrs} title="Read-aloud description for the players">📜 ${label||"Describe"}${""}</button>`;

  /* ---------- builders for each kind of thing ---------- */
  const job=h=>({key:"job:"+h.id,title:Jobs.hookTitle(h),what:"the opening of this quest: the moment the party meets the patron (or reaches the place where it starts). Describe the patron and setting as the party first encounters them.",
    data:{quest:Jobs.hookTitle(h),objective:h.objective,patron:h.patron&&{name:h.patron.name,who:h.patron.arch,quirk:h.patron.quirk},where:h.location,world:h.world?.genre?h.world.line:"",meetingPlace:h.giverAt?Places.label(h.giverAt)+": "+Places.blurb(h.giverAt):"",site:h.site?Places.label(h.site)+": "+Places.blurb(h.site):"",summary:h.expanded?.summary||""},
    context:h.complication?`DM-only complication (hint at it at most, never reveal): ${h.complication}`:""});
  const npc=m=>({key:"npc:"+m.id,title:m.name,what:"this person as the party first meets them: appearance, bearing, voice and what they're doing. Don't state their name unless they'd introduce themselves.",
    data:{name:m.name,ancestry:m.ancestry||"",occupation:m.occupation||m.role||"",title:m.title||"",look:m.look||"",voice:m.voice||"",manner:m.manner||"",attitude:m.attitude||"",world:m.genre||"",public:m.public||"",label:m.label||""}});
  function mon(id,en){const m=Bestiary.get(id);if(!m)return null;const sk=en&&Bestiary.skinOf(en,id),n=sk?.name||m.name;
    return {key:"mon:"+id+(sk?"@"+en.id:""),title:n,what:"this creature as the party first sees it: size, shape, movement, sounds, smell and how it behaves. Don't name it.",
      data:{creature:n,officialCreature:m.name,size:m.size||"",type:m.type||"",look:sk?.look||"",abilities:[...(m.traits||[]),...(m.actions||[])].map(x=>(sk?.rename||{})[x[0]]||x[0]),group:en?en.groups.find(g=>g.mid===id)?.n||1:1},
      context:en?`It appears in the encounter "${en.name}"${en.note?`: ${en.note}`:""}.`:""}}
  function enc(en){return {key:"enc:"+en.id,title:en.name,what:"the start of this fight: the scene as the creatures appear or the ambush is sprung, so the players know what they face and where.",
    data:{encounter:en.name,description:en.note||"",creatures:Bestiary.summary(en)},context:(()=>{const j=en.jobId&&C.jobs.find(x=>x.id===en.jobId);return j?`Part of the quest "${Jobs.hookTitle(j)}": ${j.objective}. Location: ${j.location}.`:""})()}}
  const world=w=>({key:"world:"+w.id,title:w.name,what:"stepping through the gate into this world for the first time: the sky, land, air and the first signs of life.",
    data:{name:w.name,genre:w.genre||"",line:w.line||"",magic:w.block?.magic||"",localPower:w.block?.faction||"",state:w.status||""},context:w.block?.threat?`DM-only threat (hint at most): ${w.block.threat}`:""});
  function place(k){const [aid,pi]=k.split("|"),a=Places.areas().find(x=>x.id===aid);if(!a)return null;const p=pi!=null?a.places[+pi]:null;
    return {key:p?"place:"+k:"area:"+aid,title:cap(p?p.n:a.name),what:p?"arriving at this place in the city at the base of the World Tree.":"walking into this district of the city at the base of the World Tree.",
      data:p?{place:p.n,description:p.b,district:a.name,districtDescription:a.blurb}:{district:a.name,part:a.group||"",description:a.blurb,landmarks:(a.places||[]).map(x=>x.n)}}}
  const shop=s=>({key:"shop:"+s.id,title:s.name,what:"walking into this shop: the storefront, the smell and sound inside, the wares on display and the shopkeeper at work.",
    data:{name:s.name,type:s.type||s.kind||"",line:s.line||s.blurb||s.desc||"",staff:(s.staff||[]).map(x=>[x.name,x.role||x.job||"",x.look||x.quirk||""].filter(Boolean).join(", ")),wares:(s.stock||[]).slice(0,8).map(x=>x.name)}});
  return {open,has,btn,job,npc,mon,enc,world,place,shop}})();
