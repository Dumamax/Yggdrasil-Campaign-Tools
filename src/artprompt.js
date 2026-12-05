/* ================= IMAGE PROMPTS (for Gemini or any image generator) =================
   Builds a text prompt from an NPC (head-and-shoulders portrait) or a monster (full body), shown in an editable box with Copy.
   The shared art style lives in S.artStyle so every image in the campaign looks like one set. */
const ArtPrompt=(()=>{
  const STYLE="Painterly fantasy illustration, whimsical and a little weird with a heroic edge, rich warm colors, soft dramatic lighting, detailed but readable at small sizes";
  const style=()=>S.artStyle||STYLE;
  const j=a=>a.filter(Boolean).join(" ");
  /* a saved 📜 read-aloud description (C.readAloud) is the best source for the look, so the picture matches what the DM reads out */
  const desc=key=>{const t=C.readAloud&&C.readAloud[key]?.text;return t?`Match this description of how they look (ignore anything that isn't visual): "${String(t).replace(/\s+/g," ").trim()}" `:""};
  const sent=s=>s?cap(String(s).trim().replace(/[.;,\s]+$/,""))+". ":"";
  function npc(m){const who=j([m.ancestry,m.occupation&&m.occupation.toLowerCase()!=="none"?m.occupation.toLowerCase():""])||"person";
    const world=m.genre&&m.genre!=="Tree-born"?` from a ${m.genre.toLowerCase()} world`:"";
    return `Head-and-shoulders character portrait of ${m.name||"a character"}, a ${who}${m.title?`, ${m.title}`:""}${world}. `
      +desc("npc:"+m.id)+sent(m.look&&"Appearance: "+m.look)+sent(m.label)+sent(m.manner&&"Demeanor: "+m.manner)
      +sent(m.attitude&&`Their expression fits someone ${m.attitude.toLowerCase()} toward strangers`)
      +`Style: ${style()}. Square 1:1 framing, face clearly visible, simple softly blurred background. No text, letters, names, borders or watermarks.`}
  function monster(m,key){const n=k=>(m[k]||[]).map(e=>e[0]).filter(x=>x&&!/^(multiattack|spellcasting)$/i.test(x));
    const traits=n("traits").slice(0,4),acts=n("actions").slice(0,5);
    return `Full-body creature illustration of a ${m.name}, a ${j([m.size,m.type])||"monster"}${m.align?` (${m.align})`:""}, shown head to toe in a clear, dynamic stance. `+(key?desc(key):"")+sent(m.look&&"Appearance: "+m.look)
      +(traits.length?sent("Show traits that suggest: "+traits.join(", ")):"")+(acts.length?sent("It fights with: "+acts.join(", ")):"")
      +`Style: ${style()}. Portrait 3:4 framing with the whole body in view, plain neutral background so it is easy to cut out. No text, letters, borders or watermarks.`}
  function open(build,name,key){const md=modal(`<h2>Image prompt: ${esc(name||"")}</h2>
      <p class="muted">One block, style included: copy it into Gemini (or any image generator), then add the picture back with Replace image / ＋ Image.${key&&C.readAloud?.[key]?" Uses the 📜 description so the picture matches it.":""}</p>
      <textarea class="ap-text" rows="9" style="width:100%"></textarea>
      <details style="margin-top:8px"><summary class="muted">Change the campaign art style <span>(already included in the prompt above)</span></summary><textarea class="ap-style" rows="2" style="width:100%;margin-top:6px"></textarea><p class="muted" style="font-size:13px;margin:2px 0 0">Used for every image prompt; changes are saved and update the prompt above.</p></details>
      <div class="actions"><button class="btn primary" data-ap="copy">Copy prompt</button><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Open Gemini ↗</a><button class="btn ghost" data-ap="reset">Default style</button><button class="btn ghost" data-close>Close</button></div>`,"ap-modal");
    const tx=md.el.querySelector(".ap-text"),st=md.el.querySelector(".ap-style"),fill=()=>{tx.value=build();st.value=style()};fill();
    st.onchange=()=>{S.artStyle=st.value.trim()&&st.value.trim()!==STYLE?st.value.trim():"";commit();tx.value=build()};
    md.el.addEventListener("click",e=>{const a=e.target.closest("[data-ap]")?.dataset.ap;if(e.target.closest("[data-close]"))return md.close();
      if(a==="copy")copyText(tx.value);else if(a==="reset"){S.artStyle="";commit();fill()}})}
  return {npc,monster,open,openNpc:m=>open(()=>npc(m),m.name,"npc:"+m.id),openMonster:(m,key)=>open(()=>monster(m,key),m.name,key)}})();
