/* ---------- Theme: player view accent colour follows the signed-in character (class colour by default; per-device override in ⚙) ---------- */
const Theme=(()=>{
  const GOLD="#d6a84a";
  const CLASS={Artificer:"#45bfae",Barbarian:"#e0663c",Bard:"#de82bd",Cleric:"#ecd690",Druid:"#93c35c",Fighter:"#bcc4cf",Monk:"#e9a23f",Paladin:"#86cbe0",Ranger:"#6fb07e",Rogue:"#a8a3dc",Sorcerer:"#e8586f",Warlock:"#c064c6",Wizard:"#7393f0"};
  const KEY="ygh.theme";
  const hex=h=>{h=String(h).replace("#","");if(h.length===3)h=h.replace(/./g,c=>c+c);return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))};
  const out=a=>"#"+a.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0")).join("");
  const mix=(a,b,t)=>out(hex(a).map((v,i)=>v+(hex(b)[i]-v)*t));
  const classOf=m=>{const s=String(m&&m.ancestry||"");return Object.keys(CLASS).find(c=>new RegExp("\\b"+c+"\\b","i").test(s))||""};
  const saved=id=>(lsGet(KEY,{})||{})[id]||"";
  /* what a character uses: own pick on this device, else class colour, else classic gold */
  const colorOf=m=>{const v=m&&saved(m.id);if(v==="gold")return GOLD;return v||CLASS[classOf(m)]||GOLD};
  function set(c){const r=document.documentElement.style;
    if(!c||c===GOLD){["--gold","--gold-rgb","--glow","--gold-dk","--gold-mid","--gold-lt"].forEach(k=>r.removeProperty(k));return}
    r.setProperty("--gold",c);r.setProperty("--gold-rgb",hex(c).join(","));
    r.setProperty("--glow",mix("#1d1a16",c,.2));r.setProperty("--gold-dk",mix("#1d1a16",c,.15));r.setProperty("--gold-mid",mix("#1d1a16",c,.38));r.setProperty("--gold-lt",mix(c,"#ffffff",.45))}
  /* players only: the DM's own screens keep the guild's gold */
  function apply(){const id=document.body.classList.contains("player")&&!(isDM()&&!UI.preview)?lsGet("ygh.myPc",""):"";
    const m=id&&PCs.list().find(x=>x.id===id);set(m?colorOf(m):"")}
  function choose(m,v){const o=lsGet(KEY,{})||{};if(v)o[m.id]=v;else delete o[m.id];lsSet(KEY,o);apply()}
  /* ⚙ settings section */
  function settingsHTML(m){const cur=saved(m.id),cls=classOf(m),now=colorOf(m);
    const sw=(v,c,l)=>`<button class="th-sw${cur===v?" on":""}" data-th="${v}" style="--c:${c}" title="${esc(l)}" aria-label="${esc(l)}"></button>`;
    return `<h3 class="ch-seth">Colors</h3><div class="th-row">${sw("",CLASS[cls]||GOLD,cls?`${cls} (class color)`:"Class color")}${sw("gold",GOLD,"Classic gold")}${Object.entries(CLASS).filter(([k])=>k!==cls).map(([k,c])=>sw(c,c,k)).join("")}<label class="th-own" title="Pick any color"><input type="color" data-thc value="${now}"><span>Own</span></label></div>
      <p class="muted ch-segd">${cur?(cur==="gold"?"Classic guild gold.":"Your own pick."):cls?`Matches ${esc(m.name)}'s class (${cls}).`:"Classic guild gold (no class found on the sheet)."} Only changes this device.</p>`}
  return {apply,choose,colorOf,classOf,settingsHTML,CLASS}
})();
