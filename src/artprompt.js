/* ================= IMAGE PROMPTS (for Gemini or any image generator) =================
   Builds a text prompt from an NPC (head-and-shoulders portrait) or a monster (full body), shown in an editable box with Copy.
   The shared art style lives in S.artStyle so every image in the campaign looks like one set. */
const ArtPrompt=(()=>{
  const STYLE="Painterly fantasy illustration, whimsical and a little weird with a heroic edge, rich warm colors, soft dramatic lighting, detailed but readable at small sizes";
  const style=()=>S.artStyle||STYLE;
  const j=a=>a.filter(Boolean).join(" ");
  const sent=s=>s?cap(String(s).trim().replace(/[.;,\s]+$/,""))+". ":"";
  /* basic prompts from the fields; the framing/style tail is shared with Claude-written prompts */
  const tailNpc=()=>`Style: ${style()}. Square 1:1 framing, face clearly visible, simple softly blurred background. No text, letters, names, borders or watermarks.`;
  const tailMon=()=>`Style: ${style()}. Portrait 3:4 framing with the whole body in view, plain neutral background so it is easy to cut out. No text, letters, borders or watermarks.`;
  function npcBody(m){const who=j([m.ancestry,m.occupation&&m.occupation.toLowerCase()!=="none"?m.occupation.toLowerCase():""])||"person";
    const world=m.genre&&m.genre!=="Tree-born"?` from a ${m.genre.toLowerCase()} world`:"";
    return `Head-and-shoulders character portrait of a ${who}${m.title?`, ${m.title}`:""}${world}. `
      +sent(m.look&&"Appearance: "+m.look)+sent(m.label)+sent(m.manner&&"Demeanor: "+m.manner)
      +sent(m.attitude&&`Their expression fits someone ${m.attitude.toLowerCase()} toward strangers`)}
  function monBody(m){const n=k=>(m[k]||[]).map(e=>e[0]).filter(x=>x&&!/^(multiattack|spellcasting)$/i.test(x));
    const traits=n("traits").slice(0,4),acts=n("actions").slice(0,5);
    return `Full-body creature illustration of a ${m.name}, a ${j([m.size,m.type])||"monster"}${m.align?` (${m.align})`:""}, shown head to toe in a clear, dynamic stance. `+sent(m.look&&"Appearance: "+m.look)
      +(traits.length?sent("Show traits that suggest: "+traits.join(", ")):"")+(acts.length?sent("It fights with: "+acts.join(", ")):"")}
  const npc=m=>npcBody(m)+tailNpc(),monster=m=>monBody(m)+tailMon();
  /* Claude-written prompt: a polished description built from the fields that never contradicts the saved 📜 description.
     Saved in C.artPrompts[key] = {text, descAt}; it's offered again until the description changes. */
  const saved=key=>{const a=C.artPrompts&&C.artPrompts[key],d=C.readAloud&&C.readAloud[key];return a&&(!d||a.descAt===d.at)?a.text:""};
  function claudePrompt(kind,data,key){const d=C.readAloud&&C.readAloud[key]?.text;
    return `Write a prompt for an AI image generator (Gemini) to paint this ${kind==="npc"?"character as a head-and-shoulders portrait":"creature as a full-body illustration"} for a whimsical-weird fantasy D&D campaign.
DETAILS: ${JSON.stringify(data)}
${d?`The DM reads this description to the players, so the picture must not contradict it (hair, skin, build, clothing, colors, features, age). Use its visual details where they help, in your own words; ignore sounds, smells and actions: "${d}"\n`:""}${data.ancestry||data.type?`SPECIES: the subject is a ${data.ancestry||data.creature+" ("+data.type+")"}. Name this species in the first sentence and describe its defining physical traits plainly (skin, fur, feathers, scales, ears, horns, size, build), because image generators often don't know D&D species (giff, plasmoid, tabaxi, aarakocra, goliath, firbolg…) and would otherwise draw a human or a different race.\n`:""}Write ONE vivid paragraph of 50-100 words: subject, species and framing first, then the most distinctive visual features, clothing or body details, pose and expression, and one or two background or lighting touches. Concrete visual words only; no names, no game terms, no style or art-medium words (the style is added separately), no quotation marks.
Return ONLY JSON: {"prompt": "the paragraph"}`}
  function open(o){const md=modal(`<h2>Image prompt: ${esc(o.name||"")}</h2>
      <p class="muted">One block, style included: copy it into Gemini (or any image generator), then add the picture back with Replace image / ＋ Image.</p>
      <textarea class="ap-text" rows="9" style="width:100%"></textarea>
      <div class="actions"><button class="btn primary" data-ap="copy">Copy prompt</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Open Gemini ↗</a>${o.setImg?`<label class="btn">${o.hasImg&&o.hasImg()?"Replace image":"＋ Add image"}<input type="file" accept="image/*" data-ap="img" hidden></label>`:""}
        <button class="btn" data-ap="ai">✦ ${saved(o.key)?"Rewrite":"Write a better prompt"} with Claude${C.readAloud?.[o.key]?" (matches the 📜 description)":""}</button><button class="btn ghost" data-close>Close</button></div><div class="ap-fb"></div>
      <details style="margin-top:8px"><summary class="muted">Change the campaign art style <span>(already included in the prompt above)</span></summary><textarea class="ap-style" rows="2" style="width:100%;margin-top:6px"></textarea><div class="actions"><button class="btn small ghost" data-ap="reset">Default style</button></div></details>`,"ap-modal");
    const tx=md.el.querySelector(".ap-text"),st=md.el.querySelector(".ap-style"),fb=md.el.querySelector(".ap-fb"),aiBtn=md.el.querySelector('[data-ap="ai"]');
    const sp=String(o.data.ancestry||"").trim(),lead=t=>sp&&!t.toLowerCase().includes(sp.toLowerCase())?`A ${sp}. `+t:t; // the species is never left out
    const build=()=>lead(saved(o.key)?saved(o.key).trim()+" ":o.body())+o.tail();const fill=()=>{tx.value=build();st.value=style()};fill();
    st.onchange=()=>{S.artStyle=st.value.trim()&&st.value.trim()!==STYLE?st.value.trim():"";commit();tx.value=build()};
    const done=r=>{const t=String(r.prompt||r.text||"").trim();if(!t)return toast("No prompt in that reply");(C.artPrompts=C.artPrompts||{})[o.key]={text:t,descAt:C.readAloud?.[o.key]?.at||0};commit();fb.innerHTML="";fill();aiBtn.disabled=false;aiBtn.textContent="✦ Rewrite with Claude";toast("Prompt written")};
    const manual=(pr,msg)=>{fb.innerHTML=`<p class="muted">${esc(msg)}</p><div class="actions"><button class="btn small">Copy Claude prompt</button></div>`;fb.querySelector("button").onclick=()=>copyText(pr);fb.appendChild(pasteBox(done));aiBtn.disabled=false};
    md.el.addEventListener("change",async e=>{if(e.target.dataset.ap!=="img"||!e.target.files[0])return;
      try{const v=await PCs.cropShrink(e.target.files[0],0,1000,0.8,true);e.target.value="";if(!v)return;o.setImg(v);commit();App.render();md.close();toast(`Picture added to ${o.name}`)}catch(err){toast("Couldn't read that image")}});
    md.el.addEventListener("click",async e=>{const a=e.target.closest("[data-ap]")?.dataset.ap;if(a==="img")return;if(e.target.closest("[data-close]"))return md.close();
      if(a==="copy")copyText(tx.value);else if(a==="reset"){S.artStyle="";commit();fill()}
      else if(a==="ai"){const pr=claudePrompt(o.kind,o.data,o.key);if(AI.mode()==="none")return manual(pr,"No Claude connection: copy this into Claude, then paste its reply here.");
        aiBtn.disabled=true;aiBtn.innerHTML='<span class="spin">✦</span> Writing…';try{done(await AI.json(pr))}catch(err){manual(pr,`Claude couldn't do it (${err.message}). You can copy the prompt and paste a result.`)}}})}
  const npcData=m=>({ancestry:m.ancestry||"",occupation:m.occupation||"",title:m.title||"",world:m.genre||"",look:m.look||"",label:m.label||"",manner:m.manner||"",attitude:m.attitude||"",level:m.level||""});
  const monData=m=>({creature:m.name,size:m.size||"",type:m.type||"",alignment:m.align||"",look:m.look||"",abilities:[...(m.traits||[]),...(m.actions||[])].map(e=>e[0]).filter(x=>!/^(multiattack|spellcasting)$/i.test(x)).slice(0,8)});
  return {npc,monster,open,
    openNpc:m=>open({name:m.name,key:"npc:"+m.id,kind:"npc",data:npcData(m),body:()=>npcBody(m),tail:tailNpc,hasImg:()=>!!m.img,setImg:v=>{m.img=v}}),
    openMonster:(m,key)=>open({name:m.name,key:key||"mon:"+m.id,kind:"mon",data:monData(m),body:()=>monBody(m),tail:tailMon,hasImg:()=>!!C.monsterImg[m.id],setImg:v=>{C.monsterImg[m.id]=v}})}})();
