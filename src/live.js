/* ================= LIVE TABLE (Firebase Realtime Database) =================
   Instant player-visible changes on top of the GitHub save. Firebase holds only tiny table state, never campaign content:
     live/<KEY>/vis/<npc|map>_<id> = {v, at}   reveal/hide; players apply it only when newer than the save they loaded
     live/<KEY>/present = {t, id, at}           DM "Show players": every player jumps to that NPC or map
   Anyone can read; only the DM Google accounts named in the database rules can write. GitHub stays the permanent save,
   so if Firebase is unreachable the app behaves exactly as before (ntfy ping + polling). */
const Live=(()=>{
  /* ?live=test (or any short name) points this copy at a sandbox branch of the database, for multi-device tests that must not touch the real table */
  const SANDBOX=(new URLSearchParams(location.search).get("live")||"").replace(/[^a-z0-9-]/gi,"").slice(0,20);
  const CDN="https://www.gstatic.com/firebasejs/13.4.0/",KEY=SANDBOX?"sandbox-"+SANDBOX:"yggdrasil";
  const CFG={apiKey:"AIzaSyB7tlCd_0JFag5U3tNcEXyTVe9_pGHIHE0",authDomain:"yggdrasil-companion-app.firebaseapp.com",
    databaseURL:"https://yggdrasil-companion-app-default-rtdb.firebaseio.com",projectId:"yggdrasil-companion-app",
    storageBucket:"yggdrasil-companion-app.firebasestorage.app",messagingSenderId:"1015242933670",appId:"1:1015242933670:web:31228e1dadea91db7a7b67"};
  const DMS=["dumamax@gmail.com","prettybirdcb6@gmail.com"]; // keep in sync with the database rules
  const TAB={npc:"p-council",map:"p-map",job:"p-board",shop:"p-map",pc:"p-party"},NEW=new Set();
  let ini=null,lastIni="",F=null,db=null,auth=null,user=null,up=false,failed=false,vis={},seen=+lsGet("ygh.presentSeen",0)||0,pendT=null;
  const signedIn=()=>!!user&&user.emailVerified&&DMS.includes((user.email||"").toLowerCase());
  const ready=()=>!!db&&signedIn();
  const R=p=>F.D.ref(db,`live/${KEY}/${p}`);
  const find=(t,id)=>({npc:C.roster,pc:C.roster,map:C.maps,job:C.jobs,shop:C.shops}[t]||[]).find(x=>x.id===id);
  const isOn=(t,o)=>t==="pc"?true:t==="npc"?!!o.shown:t==="map"?!o.hidden:t==="job"?!!o.final&&!o.done:!!o.kept; // what players can see
  const nameOf=(t,o)=>t==="job"?Jobs.playerTitle(o):o.name||(t==="map"?"Map":"it");
  const put=(t,o,v)=>{if(t==="npc")o.shown=v;else o.hidden=!v};
  const savedMs=()=>Date.parse(C.savedAt||0)||0;

  /* generic table state for other modules (Combat): anyone may read; writes depend on the database rules for that path */
  const subs=[];
  function sub(p,cb){subs.push([p,cb]);if(db)F.D.onValue(R(p),s=>cb(s.val()))}
  /* Firebase refuses a whole write if any field is undefined (and throws instead of rejecting): strip them first */
  const clean=v=>v==null?null:JSON.parse(JSON.stringify(v));
  function putPath(p,v){if(!db)return Promise.reject(new Error("Live table isn't connected"));try{return F.D.set(R(p),clean(v))}catch(e){return Promise.reject(e)}}
  /* private/<KEY>/… : DM-only data (book stat blocks); readable and writable only by the DM accounts, attached after sign-in */
  const privs=[];let privOn=false;
  const PR=p=>F.D.ref(db,`private/${KEY}/${p}`);
  function privAttach(){if(privOn||!db||!signedIn())return;privOn=true;privs.forEach(([p,cb])=>F.D.onValue(PR(p),s=>cb(s.val()),()=>{privOn=false}))}
  function priv(p,cb){privs.push([p,cb]);if(privOn)F.D.onValue(PR(p),s=>cb(s.val()))}
  function privPut(p,v){return ready()?F.D.set(PR(p),clean(v)):Promise.reject(new Error("Sign in with a DM Google account first: ⋯ → Settings → Live table"))}
  async function start(){if(F||failed)return;
    try{const [A,D,U]=await Promise.all(["app","database","auth"].map(n=>import(CDN+`firebase-${n}.js`)));
      F={A,D,U};const app=A.initializeApp(CFG);db=D.getDatabase(app);auth=U.getAuth(app);
      U.onAuthStateChanged(auth,u=>{user=u;refresh();privAttach();try{Book.connect()}catch(e){console.warn(e)}});
      D.onValue(D.ref(db,".info/connected"),s=>{up=!!s.val();refresh()});
      D.onValue(R("vis"),s=>onVis(s.val()||{}));
      D.onValue(R("present"),s=>onPresent(s.val()));
      D.onValue(R("init"),s=>{ini=s.val();strip();try{Sheet.onInit()}catch(e){console.warn(e)}try{Combat.refresh()}catch(e){}});
      subs.forEach(([p,cb])=>D.onValue(R(p),s=>cb(s.val())));
      /* phones put the connection to sleep with the screen and can take minutes to notice: reconnect (and re-read everything) on wake */
      let hid=0;const kick=()=>{try{D.goOffline(db);D.goOnline(db)}catch(e){}};
      document.addEventListener("visibilitychange",()=>{if(document.hidden){hid=Date.now();return}if(hid&&Date.now()-hid>10e3)kick();hid=0});
      addEventListener("online",kick);
    }catch(e){failed=true;F=null;console.warn("Live table unavailable",e)}}

  /* players: lay live reveals newer than the loaded save over it (runs before every Player View render) */
  function apply(){if(isDM())return [];const s=savedMs(),ch=[];
    for(const k in vis){const e=vis[k],i=k.indexOf("_"),t=k.slice(0,i),o=e&&e.at>s&&find(t,k.slice(i+1));
      if(o&&isOn(t,o)!==!!e.v){put(t,o,!!e.v);ch.push({t,v:!!e.v})}}
    return ch}
  function onVis(v){vis=v;if(isDM())return;const ch=apply();if(!ch.length)return;
    ch.forEach(c=>{if(c.v&&UI.tab!==TAB[c.t])NEW.add(TAB[c.t])});
    if(UI.tab.startsWith("p-"))App.render();else dots()}
  function onPresent(p,tries=0){if(!p||!p.at||(tries===0&&p.at<=seen))return;
    if(tries===0){seen=p.at;lsSet("ygh.presentSeen",p.at)}
    if(isDM()||Date.now()-p.at>120e3)return; // only fresh requests; never replay an old one on page load
    apply();const o=find(p.t,p.id);
    if(!o||(p.t==="job"||p.t==="shop")&&!isOn(p.t,o)){clearTimeout(pendT);if(tries<40)pendT=setTimeout(()=>onPresent(p,tries+1),3e3);return} // not in this copy yet: wait for the GitHub copy
    /* a busy player (touched the screen in the last few seconds, typing, or reading a pop-up) gets a banner instead of being yanked away */
    Attn.offer({key:"present",text:`The DM is showing you <b>${esc(nameOf(p.t,o))}</b>`,go:()=>{
    document.querySelectorAll(".qs:not(#qs)").forEach(w=>w.remove()); // close any open viewer first
    if(!back)back={tab:UI.tab,pNpc:UI.pNpc,pWorld:UI.pWorld,y:window.scrollY}; // where the player was before the DM interrupted (kept across several shows in a row)
    UI.tab=TAB[p.t];if(p.t==="job")UI.pJobOpen=p.id;if(p.t==="npc")UI.pNpc="people";if(p.t==="shop")UI.pWorld="shops";if(p.t==="map")UI.pWorld="maps";saveUI();App.render();window.scrollTo(0,0);
    if(p.t==="npc")NPCs.openBig(o);else if(p.t==="pc")PCs.openBig(o);else if(p.t==="map")App.openMap(o.img,o.name||"Map");else App.flash(`#tab-p [data-${p.t}="${p.id}"]`);
    toast(`The DM is showing you ${nameOf(p.t,o)}`);backChip(/^(npc|pc|map)$/.test(p.t))}})}
  /* "↩ Back to Combat": closing the shown pop-up returns automatically; for notices/shops a button stays until used (or 2 min) */
  let back=null,backT=null,backObs=null;const TABN={"p-char":"your character","p-board":"Quests","p-party":"Party","p-guild":"Guild","p-council":"NPCs","p-map":"World"};
  function goBack(){const b=back;back=null;clearTimeout(backT);backObs?.disconnect();$("#backChip")?.remove();if(!b)return;document.querySelectorAll(".qs:not(#qs)").forEach(w=>w.remove());
    UI.tab=b.tab;UI.pNpc=b.pNpc;if(b.pWorld)UI.pWorld=b.pWorld;saveUI();App.render();requestAnimationFrame(()=>window.scrollTo(0,b.y||0))}
  function backChip(modal){if(!back||back.tab===UI.tab&&!modal){if(back&&back.tab===UI.tab&&!modal)back=null;return}
    /* pop-ups (NPC, character, map): closing them (✕) already takes the player back, so no chip; notices/shops get the chip */
    clearTimeout(backT);backT=setTimeout(()=>{back=null;$("#backChip")?.remove()},120e3);
    if(!modal){let c=$("#backChip");if(!c){c=document.createElement("button");c.id="backChip";c.className="back-chip";document.body.appendChild(c);c.onclick=goBack}
      c.textContent=`↩ Back to ${TABN[back.tab]||"where you were"}`}else $("#backChip")?.remove();
    backObs?.disconnect();if(modal){const w=[...document.querySelectorAll(".qs:not(#qs)")].pop();if(w){backObs=new MutationObserver(()=>{if(!w.isConnected){backObs.disconnect();if(back)goBack()}});backObs.observe(document.body,{childList:true})}}}
  function dots(){NEW.delete(UI.tab);$$("#mainNav button").forEach(b=>b.classList.toggle("newdot",NEW.has(b.dataset.tab)))}

  /* initiative strip: the DM's first Home initiative tracker, mirrored to players while a fight is running (names and order only) */
  function initSync(st){if(!ready())return;const v=st&&st.started&&st.rows.length?{round:st.round,turn:st.turn,sid:st.sid||0,rows:st.rows.map(r=>String(r.n||"?"))}:null;
    const k=JSON.stringify(v);if(k===lastIni)return;lastIni=k;F.D.set(R("init"),v&&Object.assign(v,{at:Date.now()})).catch(()=>{lastIni=""})}
  /* players' turn-order bar: compact "now / next" line, tap to open the full order. Party = names matching an active PC
     (green), everyone else = foes (red); the player's own character is marked, and their turn gets a banner + buzz. */
  let stripOpen=lsGet("ygh.initOpen",false),lastTurnKey="";
  function strip(){let el=$("#initStrip");if(!el){el=document.createElement("div");el.id="initStrip";el.className="init-strip";$("#tab-p")?.before(el);
      el.addEventListener("click",()=>{stripOpen=!stripOpen;lsSet("ygh.initOpen",stripOpen);strip()})}
    const v=ini,on=v&&v.rows&&!isDM()&&Date.now()-(v.at||0)<12*3600e3;el.hidden=!on;try{Sheet.tops()}catch(e){}if(!on)return;
    const party=new Set(C.roster.filter(m=>/^(Active|Inactive|Retired) PC$/.test(m.kind||"")).map(m=>String(m.name).trim())),me=(PCs.list().find(m=>m.id===lsGet("ygh.myPc",""))||{}).name,R=v.rows,n=R.length,t=Math.min(v.turn||0,n-1);
    const kind=x=>(x=String(x).trim())===String(me||"").trim()?"me":party.has(x)?"pc":"foe",nx=n>1?(t+1)%n:-1,mine=me&&kind(R[t])==="me",until=me?R.map((x,i)=>kind(x)==="me"?(i-t+n)%n:1e9).reduce((a,b)=>Math.min(a,b),1e9):1e9;
    const chip=(x,cls)=>`<span class="is-n is-${kind(x)}${cls||""}">${kind(x)==="me"?"★ ":""}${esc(x)}</span>`;
    el.classList.toggle("mine",!!mine);el.classList.toggle("open",stripOpen);
    el.innerHTML=`<div class="is-line"><b class="is-round">Round ${v.round}</b>${chip(R[t]," is-now")}<span class="is-more">${stripOpen?"▴":"▾"}</span></div>
      <div class="is-sub">${nx>=0?`Next: <b class="is-${kind(R[nx])}">${esc(R[nx])}</b>`:""}${mine?' · <b class="is-me">Your turn!</b>':until>0&&until<1e9?` · You're up ${until===1?"next":`in ${until} turns`}`:""}</div>
      ${stripOpen?`<ol class="is-list">${R.map((x,i)=>`<li class="is-${kind(x)}${i===t?" on":""}"><span class="is-i">${i+1}</span>${kind(x)==="me"?"★ ":""}${esc(x)}${i===t?' <em>now</em>':i===nx?' <em>next</em>':""}</li>`).join("")}</ol>`:""}`;
    const key=v.round+":"+t;if(mine&&key!==lastTurnKey){try{navigator.vibrate&&navigator.vibrate([120,60,120])}catch(e){}}lastTurnKey=key}

  /* DM side */
  function setVis(t,id,v){if(!ready())return false;
    F.D.set(R(`vis/${t}_${id}`),{v:!!v,at:Date.now()}).catch(e=>toast("Live update failed: "+e.message));return true}
  function present(t,id){const o=find(t,id);if(!o)return;if(t==="npc"&&/^(Active|Inactive|Retired) PC$/.test(o.kind||""))t="pc"; // Home pins of party members use the npc type
    if(!ready()){toast(db?"Sign in with a DM Google account first: ⋯ → Settings → Live table":"Live table isn't connected");return}
    if(!isOn(t,o)){if(t==="job")return toast("Only quests on the board can be shown: mark it Final first");
      if(t==="shop"){o.kept=true;commit();Sync.soon();toast(`${nameOf(t,o)} is now kept; players will see it as soon as it saves`)}else{put(t,o,true);commit();setVis(t,id,true);Sync.soon()}}
    F.D.set(R("present"),{t,id,at:Date.now()}).then(()=>toast(`Showing ${nameOf(t,o)} on players' screens`)).catch(e=>toast("Couldn't reach players: "+e.message))}
  /* any Google account (players for book text); DM checks stay with signedIn() */
  const me=()=>user?{uid:user.uid,email:user.email||"",name:user.displayName||"",dm:signedIn()}:null;
  function signInAny(){if(!auth)return toast("Live table isn't connected");F.U.signInWithPopup(auth,new F.U.GoogleAuthProvider()).catch(e=>toast("Sign-in failed: "+e.message))}
  function signOutAny(){if(auth)F.U.signOut(auth)}
  function privWatch(p,cb,err){if(!db||!user)return ()=>{};return F.D.onValue(PR(p),s=>cb(s.val()),e=>{err&&err(e)})}
  function pubWatch(p,cb,err){if(!db)return ()=>{};return F.D.onValue(PR(p),s=>cb(s.val()),e=>{err&&err(e)})}
  function pubGet(p){return db?F.D.get(PR(p)).then(s=>s.val()):Promise.reject(new Error("Live table isn't connected"))}
  function privUpdate(p,v){if(!db||!user)return Promise.reject(new Error("Sign in first: ⋯ → Settings → Live table"));try{return F.D.update(PR(p),clean(v))}catch(e){return Promise.reject(e)}}
  function privSet(p,v){if(!db||!user)return Promise.reject(new Error("Sign in first: ⋯ → Settings → Live table"));try{return F.D.set(PR(p),clean(v))}catch(e){return Promise.reject(e)}}
  /* the database rules this app needs, built from the DM list (paste into the Firebase console) */
  function dbRules(){const dm="auth != null && auth.token.email_verified == true && ("+DMS.map(e=>`auth.token.email == '${e}'`).join(" || ")+")";
    /* players may write one character at a time (never the whole list) and can't delete one: only the DM can. Every write must carry a numeric at */
    const one={"$id":{".write":`newData.exists() || (${dm})`,".validate":"newData.hasChild('at') && newData.child('at').isNumber()"}};
    return JSON.stringify({rules:{live:{"$k":{".read":true,".write":dm,pc:one,pcspells:one}},
      private:{"$k":{".read":dm,".write":dm,"$bk":{".read":"$bk.beginsWith('book_')"}}}}},null,2)}
  function signIn(){if(!auth)return toast("Live table isn't connected");
    F.U.signInWithPopup(auth,new F.U.GoogleAuthProvider()).then(r=>{if(!signedIn())toast(`${r.user.email} isn't a DM account`)}).catch(e=>toast("Sign-in failed: "+e.message))}

  function settingsHTML(){const st=failed?"Couldn't load (offline or blocked)":!db?"Connecting…":up?"Connected":"Reconnecting…";
    return `<p class="hint">Reveals and <b>📺 Show players</b> reach every player's screen instantly, no refresh. Sign in once on each device the DM uses. GitHub is still the permanent save.</p>
      <p>Status: <b>${st}</b>${user?` · signed in as <b>${esc(user.email)}</b>${signedIn()?"":" (not a DM account)"}`:""}</p>
      <div class="actions">${user?'<button class="btn small" data-live="out">Sign out</button>':'<button class="btn primary small" data-live="in">Sign in with Google</button>'}</div>${(()=>{try{return Book.dmHTML()}catch(e){return ""}})()}`}
  function bindSettings(h){h.onclick=e=>{const a=e.target.closest("[data-live]")?.dataset.live;if(a==="in")signIn();else if(a==="out")F.U.signOut(auth);else Book.dmClick(e)}}
  function refresh(){const h=$("#liveSettings");if(h&&UI.tab==="settings")h.innerHTML=settingsHTML()}
  const label=()=>db&&up?" · ● Live":"";

  const initOn=()=>!!(ini&&ini.rows&&Date.now()-(ini.at||0)<12*3600e3);
  return {me,signInAny,signOutAny,privWatch,privSet,pubWatch,pubGet,privUpdate,dbRules,refresh,initOn,initInfo:()=>initOn()?ini:null,start,sub,priv,privPut,put:putPath,up:()=>!!db&&up,initSync,strip,apply,dots,vis:setVis,present,ready,settingsHTML,bindSettings,label,_sim:{priv:(p,v)=>privs.filter(x=>x[0]===p).forEach(x=>x[1](v)),onVis,onPresent,init:v=>{ini=v;strip();try{Combat.refresh()}catch(e){}try{Sheet.onInit()}catch(e){}}}}})(); // _sim: feed fake events when testing

/* ===== ATTN: don't yank a busy player's screen =====
   Busy = touched/scrolled/typed in the last 5 s, a text box focused, or a pop-up open. Idle players get the change right away;
   busy ones get a banner (View / Later). It opens by itself once they're idle with no pop-up open; Later keeps it in a
   "Shown by the DM" list (📬 chip) for the rest of the session. */
const Attn=(()=>{let last=0,cur=null,poll=null;const missed=[];
  ["pointerdown","keydown","wheel","touchmove","scroll"].forEach(t=>addEventListener(t,()=>{last=Date.now()},{passive:true,capture:true}));
  const typing=()=>{const a=document.activeElement;return !!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.type!=="checkbox"};
  const popup=()=>!!document.querySelector(".qs:not(#qs)");
  const busy=()=>Date.now()-last<5000||typing()||popup();
  function bar(){let b=$("#attnBar");if(!cur){b?.remove();clearInterval(poll);poll=null;return}
    if(!b){b=document.createElement("div");b.id="attnBar";b.className="attn-bar";document.body.appendChild(b);
      b.onclick=e=>{const k=e.target.closest("[data-a]")?.dataset.a;if(!k)return;const o=cur;cur=null;bar();if(k==="view")o.go();else{missed.unshift(o);chip()}}}
    b.innerHTML=`<span>${cur.text}</span><button class="btn small primary" data-a="view">View</button><button class="btn small ghost" data-a="later">Later</button>`;
    if(!poll)poll=setInterval(()=>{if(cur&&Date.now()-last>=5000&&!typing()&&!popup()){const o=cur;cur=null;bar();o.go()}},700)}
  function chip(){let c=$("#missedChip");if(!missed.length){c?.remove();return}
    if(!c){c=document.createElement("button");c.id="missedChip";c.className="missed-chip";document.body.appendChild(c);
      c.onclick=()=>{const w=modal(`<h2>Shown by the DM</h2><div class="missed-list">${missed.map((o,i)=>`<button class="btn" data-i="${i}">${o.text}</button>`).join("")}</div><div class="actions"><button class="btn ghost" data-clear>Clear</button><button class="btn" data-close>Close</button></div>`,"cb-modal");
        w.el.addEventListener("click",e=>{const b=e.target.closest("[data-i],[data-clear],[data-close]");if(!b)return;w.close();if(b.dataset.i!=null){const o=missed.splice(+b.dataset.i,1)[0];chip();o.go()}else if(b.hasAttribute("data-clear")){missed.length=0;chip()}})}}
    c.textContent=`📬 ${missed.length} shown`}
  /* o = {key, text (HTML), go()}; a newer offer with the same key replaces the waiting one */
  function offer(o){if(!busy()){if(cur&&cur.key===o.key){cur=null;bar()}return o.go()}
    if(cur&&cur.key!==o.key)missed.unshift(cur);cur=o;bar();chip()}
  return {offer,busy}})();
