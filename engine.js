
// ======================================================================
// ENGINE
// ======================================================================
const $ = id => document.getElementById(id);
// One place decides a module's display name. ESRS modules carry the revised
// (2026) title; the Set 1 title is kept for the tooltip so the change is visible.
const modName = m => (ESRS2026.renames[m.id] ? ESRS2026.renames[m.id].now : m.name);
const modSet1Name = m => (ESRS2026.renames[m.id] ? ESRS2026.renames[m.id].set1 : null);
// Phase-in provisions come from the adopted revised standard itself
// (ESRS 1 (2026) paras 125-127), not from secondary reporting.
const PHASEIN = ESRS2026.phaseIn;
// A Set 1 row only goes stale where it cites a specific disclosure requirement,
// because the revised standard renumbered some of them. Detect that per row
// rather than caveating all 112 indiscriminately.
const DR_REF = /\b(?:ESRS ?2|E[1-5]|S[1-4]|G1)-\d+\b/;
function hasDrRef(r){ return DR_REF.test(`${r.shared} ${r.esrsOnly} ${r.fwOnly}`); }
const esc = s => String(s).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const colorFor = j => cssVar(`--j-${j.toLowerCase()}`);
const slotName = id => SLOTS.find(s=>s.id===id).name;
const modOf = id => modules.find(m=>m.id===id);

const COUNTRY_STATUS = {
  DE:{k:"no", t:"Not transposed", d:"HGB / CSR-RUG still binds. Bill BT-Drs. 21/1857 before the Bundestag."},
  AT:{k:"in", t:"In force", d:"NaBeG since 19 Feb 2026, with Omnibus thresholds built in."},
  CH:{k:"own",t:"Own regime", d:"Art. 964a–c CO. NUFG draft consulted until 9 Jul 2026."},
  FR:{k:"in", t:"In force", d:"Since Dec 2023. New scope awaits a 2026 DDADUE law."},
  ES:{k:"no", t:"Not transposed", d:"Ley 11/2018 still binds from 250 employees. LIES bill in Congress."},
  IT:{k:"in", t:"In force", d:"D.Lgs. 125/2024. New scope due by 19 Mar 2027."},
  PL:{k:"in", t:"In force", d:"Since 1 Jan 2025. Omnibus amendment drafted."},
  NL:{k:"no", t:"Not transposed", d:"2017 NFRD decree still binds. Bill 36 678 in the Tweede Kamer."}
};

const state = {
  primary:"DE", secondary:null, compare:false,
  profile:{emp:"",turn:"",list:"",nace:"",div:""}, hideOut:false,
  spine:"esrs", bridgeMode:"cards", selEsrs:null, selFw:null
};

// ---------------------------------------------------------------- spine (axis)
function spineDef(){ return SPINES[state.spine]; }
function spineModules(){ return state.spine==="esrs" ? modules : spineDef().modules; }
function moduleOf(id){ return spineModules().find(m=>m.id===id); }
const derivedSpine = () => state.spine!=="esrs";

// A connection is one spine module tied to one requirement. With ESRS as the
// axis that is exactly one row; with any other axis it is every row that the
// spine module reaches through its bridging ESRS modules, kept together so the
// route stays visible.
let CONNS=[], CONNKEY=null;
function conns(){
  if(CONNKEY===state.spine) return CONNS;
  CONNKEY=state.spine;
  if(!derivedSpine()){ CONNS = rows.map(r=>({sm:r.esrs, fw:r.fw, parts:[{r,via:null}]})); return CONNS; }
  const self=new Set(spineDef().self||[]), map=new Map();
  spineModules().forEach(sm=>sm.esrs.forEach(m=>{
    rows.forEach(r=>{
      if(r.esrs!==m || self.has(r.fw)) return;
      const k=sm.id+"|"+r.fw; let c=map.get(k);
      if(!c){ c={sm:sm.id, fw:r.fw, parts:[]}; map.set(k,c); }
      c.parts.push({r, via:m});
    });
  }));
  CONNS=[...map.values()]; return CONNS;
}
const shownJur = () => ["GL","EU",state.primary].concat(state.compare && state.secondary ? [state.secondary] : []);

// ---------------------------------------------------------------- applicability
function profileActive(){ const p=state.profile; return !!(p.emp||p.turn||p.list||p.nace||p.div); }
function cmpBand(band, thr){
  if(thr==null) return "none";            // law has no such threshold
  if(!band) return "unknown";             // law has one, profile silent
  if(band.min>=thr) return "in";
  if(band.max<=thr) return "out";      // turnover bands share edges, so the upper bound is exclusive
  return "edge";
}
function evalApp(fwId){
  if(!profileActive()) return null;
  const a = fwMeta[fwId].app, p = state.profile;
  if(a.v) return {s:"vol", why:"Voluntary: open to any entity."};
  // A division implies its section, so either can satisfy a sector test.
  const sec = p.nace || (p.div ? DIV_SECTION[p.div] : "");
  // Sector may exclude only where the instrument is genuinely sector-defined
  // (nStrict, e.g. the financial-sector disclosure rules). Where an instrument
  // has an activity trigger, its section list is indicative only: a builder or
  // a retailer can still operate a permitted installation, and excluding them
  // on sector alone would be a false negative.
  if(sec && a.n!=="all" && !a.n.includes(sec)){
    if(!a.tr || a.nStrict) return {s:"out", why:`Sector test: limited to NACE ${a.n.join(", ")}.`};
  }
  if(p.list){
    if(a.l==="only" && p.list!=="listed") return {s:"out", why:"Listed companies only."};
    if(a.l==="pie" && p.list==="private") return {s:"out", why:"Listed companies, banks and insurers only."};
  }
  const eb = EMP_BANDS.find(b=>b.id===p.emp), tb = TURN_BANDS.find(b=>b.id===p.turn);
  const ce = cmpBand(eb,a.e), ct = cmpBand(tb,a.t);
  const parts = [ce,ct].filter(x=>x!=="none");
  let size = "in";
  if(parts.length){
    if((a.lg||"and")==="and"){
      size = parts.includes("out") ? "out" : (parts.includes("edge")||parts.includes("unknown")) ? "edge" : "in";
    } else {
      size = parts.includes("in") ? "in" : (parts.includes("edge")||parts.includes("unknown")) ? "edge" : "out";
    }
  }
  if(size==="out") return {s:"out", why:"Below the size threshold."};
  // softE: a duty that binds everyone, but whose reporting tier starts at a
  // headcount. At or above it the verdict is definite; below it the trigger governs.
  if(a.tr && a.softE && eb && eb.min>=a.softE)
    return {s:"in", why:`At or above ${a.softE.toLocaleString("en")} employees the reporting duty applies directly. ${a.tr}.`};
  if(a.tr){
    // A division hint RAISES confidence; it never excludes. These triggers
    // attach to an activity, installation, product or import, not to the
    // reporter's own NACE class — an automotive plant importing steel is in
    // CBAM scope even though CBAM is not an "automotive" instrument.
    if(p.div && a.hint && a.hint.includes(p.div))
      return {s:"likely", why:`Likely in scope for NACE ${p.div}: ${a.tr}.`};
    return {s:"cond", why:`Applies if ${a.tr}.`};
  }
  if(size==="edge") return {s:"cond", why:"Check threshold: your band straddles it, or a second size test was left empty."};
  return {s:"in", why:"Headline size, listing and sector tests are met."};
}
function appSummary(fwId){
  const a = fwMeta[fwId].app, bits=[];
  if(a.v) bits.push("Voluntary");
  const sz=[]; if(a.e!=null) sz.push(`${a.e.toLocaleString("en")}+ employees`); if(a.t!=null) sz.push(`€${a.t.toLocaleString("en")}m+ turnover`);
  if(sz.length) bits.push(sz.join(a.lg==="or"?" or ":" and "));
  if(a.l==="only") bits.push("listed only"); else if(a.l==="pie") bits.push("listed, banks, insurers");
  if(a.n!=="all") bits.push(`NACE ${a.n.join(", ")}`);
  if(a.hint) bits.push(`typically NACE ${a.hint.join(", ")}`);
  let out = bits.length ? bits.join(" · ") : "No size or sector test";
  if(a.tr) out += `. Applies if ${a.tr}`;
  if(a.note) out += `. ${a.note}`;
  return out;
}

// ---------------------------------------------------------------- filters
const filterFacets = {
  status:[{id:"mand",label:"Mandatory"},{id:"pend",label:"Pending"},{id:"vol",label:"Voluntary"}],
  scope:[{id:"narrower",label:"⊆ narrower"},{id:"broader",label:"⊇ broader"},{id:"partial",label:"≈ partial"},{id:"coext",label:"= co-extensive"}],
  conf:[{id:"high",label:"Official / by reference"},{id:"moderate",label:"Reasoned"}],
  level:[{id:"nat",label:"National / EU / global"},{id:"sub",label:"Sub-national"}],
  rail:[{id:"GL",label:"Global"},{id:"EU",label:"EU"},{id:"CC",label:"Country"}]
};
const filterState = {};
Object.keys(filterFacets).forEach(k=>filterState[k]=new Set(filterFacets[k].map(f=>f.id)));
Object.keys(filterFacets).forEach(key=>{
  const wrap = $(`f-${key}`);
  filterFacets[key].forEach(opt=>{
    const c = document.createElement("button");
    c.type="button"; c.className="fchip on"; c.textContent=opt.label; c.setAttribute("aria-pressed","true");
    c.addEventListener("click",()=>{
      const set=filterState[key]; set.has(opt.id)?set.delete(opt.id):set.add(opt.id);
      c.classList.toggle("on",set.has(opt.id)); c.setAttribute("aria-pressed",set.has(opt.id));
      refresh();
    });
    wrap.appendChild(c);
  });
});
$("freset").addEventListener("click",()=>{
  Object.keys(filterFacets).forEach(k=>filterState[k]=new Set(filterFacets[k].map(f=>f.id)));
  document.querySelectorAll(".fchip").forEach(c=>{c.classList.add("on");c.setAttribute("aria-pressed","true");});
  clearSelection(); refresh();
});

function fwShown(id){
  const f = frameworks[id], m = fwMeta[id];
  if((spineDef().self||[]).includes(id)) return false;      // it is the axis, not a rail item
  if(!shownJur().includes(f.j)) return false;
  const railKey = f.j==="GL"?"GL":f.j==="EU"?"EU":"CC";
  if(!filterState.rail.has(railKey)) return false;
  if(!filterState.level.has(m.level||"nat")) return false;
  if(state.hideOut){ const ev=evalApp(id); if(ev && ev.s==="out") return false; }
  return true;
}
const rowPasses = r => filterState.status.has(r.status) && filterState.scope.has(r.scopeRel) && filterState.conf.has(r.scopeConf);
const liveParts = c => c.parts.filter(p=>rowPasses(p.r));
const connVisible = c => fwShown(c.fw) && liveParts(c).length>0;
function connStatus(c){ const st=liveParts(c).map(p=>p.r.status); return st.includes("mand")?"mand":st.includes("pend")?"pend":"vol"; }

// ---------------------------------------------------------------- country strip
function renderStrip(){
  const el = $("cstrip"); el.innerHTML="";
  COUNTRIES.forEach(c=>{
    const st = COUNTRY_STATUS[c];
    const b = document.createElement("button");
    b.type="button"; b.className="ccard"; b.style.borderTopColor=`var(--j-${c.toLowerCase()})`;
    if(c===state.primary) b.classList.add("primary");
    if(state.compare && c===state.secondary) b.classList.add("secondary");
    const role = c===state.primary ? "shown" : (state.compare && c===state.secondary) ? "compared" : "";
    b.innerHTML = `<div class="cn">${JUR[c].name}</div><span class="cs ${st.k}">${st.t}</span><div class="cd">${st.d}</div><div class="role">${role}</div>`;
    b.setAttribute("aria-pressed", role?"true":"false");
    b.addEventListener("click",()=>pickCountry(c));
    el.appendChild(b);
  });
  $("stripNote").textContent = state.compare
    ? "Compare is on. Click a country to set the one being compared; click the shown country again to swap the two."
    : "Click a country to show its rail. Turn on compare to set a second country beside it, with topic slots aligned row by row.";
  $("jurLegend").innerHTML = shownJur().map(j=>`<span style="margin-right:10px"><span class="swatch" style="background:var(--j-${j.toLowerCase()})"></span>${JUR[j].name}</span>`).join("");
}
function pickCountry(c){
  if(!state.compare){ state.primary=c; }
  else if(c===state.primary){ if(state.secondary){ [state.primary,state.secondary]=[state.secondary,state.primary]; } }
  else { state.secondary=c; }
  clearSelection(); rebuild();
}
$("cmpToggle").addEventListener("change",e=>{
  state.compare=e.target.checked;
  if(state.compare && !state.secondary) state.secondary = COUNTRIES.find(c=>c!==state.primary);
  clearSelection(); rebuild();
});

// ---------------------------------------------------------------- rails
function fwNode(id){
  const f = frameworks[id], m = fwMeta[id];
  const statuses = rows.filter(r=>r.fw===id).map(r=>r.status);
  const worst = statuses.includes("mand")?"mand":statuses.includes("pend")?"pend":"vol";
  const div = document.createElement("div");
  div.className = `fw-node ${worst==="mand"?"status-mandatory":worst==="pend"?"status-pending":"status-voluntary"}`;
  div.style.borderLeftColor = div.style.color = `var(--j-${f.j.toLowerCase()})`;
  div.dataset.fw=id; div.tabIndex=0; div.setAttribute("role","button");
  let badges="";
  if(m.level==="sub") badges += `<span class="bdg sub"><span>${esc(m.region||"sub-national")}</span></span>`;
  const ev = evalApp(id);
  if(ev){
    const lbl = {in:"applies",likely:"likely applies",cond:"applies if…",out:"out of scope",vol:"voluntary"}[ev.s];
    badges += `<span class="bdg ap-${ev.s}" data-why="${esc(ev.why)}" aria-label="${esc(lbl)}: ${esc(ev.why)}" tabindex="0">${lbl}</span>`;
    if(ev.s==="out") div.classList.add("is-out");
  }
  const kd = KIND_DEF[kindOf(id)];
  div.innerHTML = `<b><span class="kglyph" title="${esc(kd.label)} — ${esc(kd.note)}">${kd.glyph}</span><a href="${f.url}" target="_blank" rel="noopener" title="Open official source">${esc(f.name)} <span class="lnk">↗</span></a></b><span class="fw-code">${esc(f.full)}</span>${badges?`<div class="badges">${badges}</div>`:""}`;
  div.querySelector("a").addEventListener("click",e=>e.stopPropagation());
  div.addEventListener("click",()=>selectFramework(id));
  div.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){e.preventDefault();selectFramework(id);} });
  return div;
}
function visibleFwIds(){
  const s=new Set(); conns().forEach(c=>{ if(connVisible(c)) s.add(c.fw); }); return s;
}
function renderRail(containerId, jurs, withHeaders){
  const el = $(containerId); el.innerHTML="";
  el.style.gridTemplateColumns = `repeat(${jurs.length}, minmax(0,1fr))`;
  el.classList.toggle("two", jurs.length>1);
  const vis = visibleFwIds();
  if(withHeaders){
    jurs.forEach(j=>{
      const h=document.createElement("div"); h.className="col-title"; h.style.color=`var(--j-${j.toLowerCase()})`;
      h.textContent = JUR[j].name; el.appendChild(h);
    });
  }
  const byJurSlot = (j,s)=>Object.keys(frameworks).filter(k=>frameworks[k].j===j && fwMeta[k].slot===s && vis.has(k));
  let first=true;
  SLOTS.forEach(s=>{
    const lists = jurs.map(j=>byJurSlot(j,s.id));
    if(!lists.some(l=>l.length)) return;
    const lab=document.createElement("div"); lab.className="slot-label"+(first?" first":""); lab.textContent=s.name; el.appendChild(lab); first=false;
    lists.forEach(list=>{
      const cell=document.createElement("div"); cell.className="slot-cell";
      if(list.length) list.forEach(id=>cell.appendChild(fwNode(id)));
      else if(jurs.length>1){ const e=document.createElement("div"); e.className="slot-empty"; e.textContent="no instrument mapped"; cell.appendChild(e); }
      el.appendChild(cell);
    });
  });
  if(first){ const e=document.createElement("div"); e.className="slot-empty"; e.style.gridColumn="1/-1"; e.textContent="Nothing matches the current filters. Reset filters or clear the profile."; el.appendChild(e); }
}
function renderSpine(){
  const el=$("spine"); el.innerHTML="";
  const visMods = new Set(conns().filter(connVisible).map(c=>c.sm));
  let pillar=null;
  spineModules().forEach(m=>{
    if(derivedSpine() && m.pillar!==pillar){
      pillar=m.pillar;
      const h=document.createElement("div"); h.className="slot-label"+(el.childElementCount?"":" first"); h.textContent=pillar; el.appendChild(h);
    }
    const live=visMods.has(m.id);
    const d=document.createElement("div"); d.className="spine-node"+(live?"":" empty"); d.dataset.esrs=m.id;
    const rn = !derivedSpine() && modSet1Name(m);
    d.innerHTML=`<div class="code">${esc(m.code)}</div><div class="name">${esc(derivedSpine()?m.name:modName(m))}</div>`
      + (rn?`<div class="pillar" title="Renamed by the revised ESRS (Appendix A of ESRS 1 (2026)). ESRS Set 1 called it &quot;${esc(rn)}&quot;.">${esc(m.pillar)} · renamed 2026</div>`
           :`<div class="pillar">${live?esc(m.pillar):"nothing in this map maps to it"}</div>`);
    if(live){
      d.tabIndex=0; d.setAttribute("role","button");
      d.addEventListener("click",()=>selectModule(m.id));
      d.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){e.preventDefault();selectModule(m.id);} });
    }
    el.appendChild(d);
  });
}

// ---------------------------------------------------------------- lines
const svg=$("lines"), dwrap=$("diagram-wrap");
function drawLines(){
  const wr=dwrap.getBoundingClientRect();
  svg.setAttribute("width",wr.width); svg.setAttribute("height",wr.height); svg.innerHTML="";
  if(window.matchMedia("(max-width:980px)").matches) return;
  const NS="http://www.w3.org/2000/svg", surface=cssVar("--surface"), txtCol=cssVar("--text"), amber=cssVar("--amber-ink");
  const anySel = state.selEsrs||state.selFw;
  // Real empty gaps between the rendered columns — the only places a badge can
  // sit without landing on top of a card's own text, however far apart the
  // two ends of a connection are (e.g. Global straight to the spine, skipping
  // over the EU and country columns entirely).
  const gutters=[...document.querySelectorAll(".cols > .col")]
    .filter(el=>el.offsetParent!==null)
    .map(el=>el.getBoundingClientRect())
    .reduce((acc,r,i,arr)=>{ if(i>0) acc.push((arr[i-1].right+r.left)/2 - wr.left); return acc; }, []);
  // Cards are capped narrower than their columns, so there is free space to the
  // right of each card inside its own column. That is the best place for a
  // badge: hard against the card it describes, where the curve still carries
  // that card's own height, so badges separate the way the cards do.
  const cardRects=[...document.querySelectorAll(".fw-node,.spine-node")].map(el=>{
    const r=el.getBoundingClientRect();
    return {l:r.left-wr.left, r:r.right-wr.left, t:r.top-wr.top, b:r.bottom-wr.top};
  });
  const clearOfCards=(bx,by,w)=>!cardRects.some(c=>
    bx+w/2>c.l-3 && bx-w/2<c.r+3 && by+11>c.t && by-11<c.b);
  const badges=[];
  conns().forEach(c=>{
    if(!connVisible(c)) return;
    const parts=liveParts(c);
    const eEl=document.querySelector(`.spine-node[data-esrs="${c.sm}"]`), fEl=document.querySelector(`.fw-node[data-fw="${c.fw}"]`);
    if(!eEl||!fEl) return;
    const eR=eEl.getBoundingClientRect(), fR=fEl.getBoundingClientRect();
    const x1=eR.left-wr.left, y1=eR.top-wr.top+eR.height/2, x2=fR.right-wr.left, y2=fR.top-wr.top+fR.height/2, midX=(x1+x2)/2;
    const on = state.selEsrs ? c.sm===state.selEsrs : state.selFw ? c.fw===state.selFw : false;
    const p=document.createElementNS(NS,"path");
    p.setAttribute("d",`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`);
    p.setAttribute("fill","none"); p.setAttribute("stroke",colorFor(frameworks[c.fw].j));
    p.setAttribute("stroke-opacity", anySel ? (on?0.85:0.045) : 0.26);
    // On a derived axis the line is no longer binary: its weight carries the
    // share of the axis module's ESRS span that this instrument reaches.
    const lrW = derivedSpine() ? lineRel(c) : null, covW = lrW ? lrW.cov : 1;
    p.setAttribute("stroke-width", derivedSpine() ? (on ? 1.2+1.8*covW : 0.6+1.1*covW) : (on?2:1.1));
    if(connStatus(c)==="pend") p.setAttribute("stroke-dasharray","5,4"); else if(connStatus(c)==="vol") p.setAttribute("stroke-dasharray","1,4");
    svg.appendChild(p);
    // The badge states how this instrument compares with the module the line
    // LANDS ON — instrument vs axis module — on every axis, not instrument vs
    // ESRS. The ESRS bridge is carried by the "via" tag in the card.
    const lr = lineRel(c);
    if(!lr) return;
    const WORD={narrower:"narrower than",broader:"broader than",partial:"partially overlaps",coext:"co-extensive with"};
    let label = {narrower:"\u2286",broader:"\u2287",partial:"\u2248",coext:"="}[lr.r];
    let col = lr.derived ? amber : (lr.conf==="high"?txtCol:amber);
    let dashed = lr.derived || lr.conf!=="high";
    const axisMod = moduleOf(c.sm);
    const haveTxt = lr.have.map(x=>modOf(x).code).join(", ");
    const spanTxt = lr.A.map(x=>modOf(x).code).join(", ");
    let tip = `${frameworks[c.fw].name} is ${WORD[lr.r]} ${axisMod.code}`
      + (lr.derived
          ? ` \u2014 derived. ${axisMod.code} spans ${spanTxt}; this instrument reaches ${lr.have.length===lr.A.length?"all of it":haveTxt} (${lr.have.length} of ${lr.A.length} ESRS modules).`
          : ` \u2014 authored relation (${lr.conf==="high"?"official mapping or incorporated by reference":"reasoned"}).`);
    if(state.bridgeMode==="lines" && lr.derived){
      // Keep the label narrow enough to sit inside the gutter — a long "via A+B+C"
      // string overflows it and forces the badge onto a card. Full list is in the tooltip.
      const cds = lr.have.map(x=>modOf(x).code);
      label += " " + (cds.length>1 ? `${cds[0]}+${cds.length-1}` : cds[0]);
    }
    if(!label) return;
    // Only draw the text badge when something is selected and this connection
    // is part of the highlighted set. A "hub" instrument like CSRD legally
    // underpins nearly every module of nearly every standard, so on a derived
    // axis it alone can have 8+ simultaneous connections — rendering every
    // badge for every connection at once, always, doesn't scale past a
    // handful of frameworks and is what was producing dozens of repeated
    // "E1" labels stacked on screen together. Selecting a module or framework
    // narrows this to just its own connections, each still individually
    // clickable for the full detail.
    if(!(anySel && on)) return;
    // Candidate anchor points for this line: the true point on the CURVE at
    // each gap it crosses. The path is a cubic Bézier, so interpolating
    // linearly between the endpoints puts the badge where a straight line
    // would be — visibly off the line it is meant to label. Solve the curve.
    const bezX = u => { const v=1-u; return v*v*v*x1 + 3*v*v*u*midX + 3*v*u*u*midX + u*u*u*x2; };
    const bezY = u => { const v=1-u; return v*v*v*y1 + 3*v*v*u*y1   + 3*v*u*u*y2   + u*u*u*y2; };
    const lo=Math.min(x1,x2), hi=Math.max(x1,x2);
    const atX = g => {                            // the true point on the curve at x=g
      let a=0,bb=1;
      for(let i=0;i<40;i++){ const mid=(a+bb)/2; (bezX(mid)<g)===(bezX(1)>bezX(0)) ? a=mid : bb=mid; }
      return {gx:g, y:bezY((a+bb)/2)};
    };
    // Preference: sit just past the end the line ORIGINATES from — the end
    // opposite whatever is selected — then fall back to the gaps between
    // columns. Selecting a module anchors beside each framework card; selecting
    // a framework anchors beside each module.
    const originX = state.selFw ? x1-18 : x2+18;
    const ordered = state.selFw
      ? [originX, ...[...gutters].sort((p,q)=>q-p)]
      : [originX, ...[...gutters].sort((p,q)=>p-q)];
    const anchors = ordered.filter(g=>g>lo+8 && g<hi-8).map(atX);
    if(!anchors.length) return;
    // One badge per LINE, carrying that line's own scope verdict: instrument vs
    // the axis module it lands on. The ESRS bridge is deduped into the card tag,
    // so nothing is repeated here and nothing is lost.
    badges.push({anchors, key:`${c.sm}|${c.fw}`, ci:0, label, col, dashed, tip, fw:c.fw, op:1,
                 curve:{atX, lo, hi}});
  });

  // Anchor at the gap at the END OPPOSITE the selection. Every line converges
  // on whatever you clicked, so anchoring at that end piles all the badges on
  // top of each other; at the far end the lines are spread apart by their own
  // cards. Selecting a module therefore puts each badge beside the framework
  // card it comes from; selecting a framework puts them beside the modules.
  {
    const merged=new Map();
    badges.forEach(b=>{
      const w=Math.max(20,b.label.length*7.2+11);
      // Where one axis module bridges via several ESRS modules, those bubbles
      // all describe the SAME line and would land on one point. Any point on
      // that line is equally valid for any of them, so step each one further
      // along its own line by its position in the via-list.
      const cands = b.anchors.slice(Math.min(b.ci, b.anchors.length-1))
                             .concat(b.anchors.slice(0, Math.min(b.ci, b.anchors.length-1)));
      const pick = cands.find(a=>clearOfCards(a.gx,a.y,w)) || cands[cands.length-1];
      const hit=merged.get(b.key);
      const p={...pick, curve:b.curve};
      if(hit){ hit.pts.push(p); hit.n++; }
      else merged.set(b.key,{...b, pts:[p], n:1});
    });
    badges.length=0;
    merged.forEach(m=>{
      m.pts.sort((p,q)=>p.y-q.y);
      const pick=m.pts[Math.floor(m.pts.length/2)];   // a real point on a real line
      m.curve=pick.curve;
      badges.push({x:pick.gx, y:pick.y, curve:m.curve, label:m.label, col:m.col,
                   dashed:m.dashed, fw:m.fw, op:1, tip:m.tip});
    });
  }

  // Every badge sits on a line, but two badges on the SAME line (an axis module
  // bridging via several ESRS modules) still land together. Any point on that
  // line is equally valid, so walk each collider along its own curve until it
  // clears both the cards and the badges already placed. Nothing leaves its line.
  {
    const placed=[];
    const hits=(x,y,w)=>placed.some(q=>Math.abs(q.x-x)<(q.w+w)/2+6 && Math.abs(q.y-y)<22)
                        || !clearOfCards(x,y,w);
    badges.forEach(b=>{
      const w=Math.max(20,b.label.length*7.2+11);
      if(!hits(b.x,b.y,w)){ placed.push({x:b.x,y:b.y,w}); return; }
      const cv=b.curve; let moved=false;
      if(cv){
        const span=cv.hi-cv.lo;
        for(let step=1; step<=48 && !moved; step++){
          for(const dir of [1,-1]){
            const x=b.x + dir*step*(span/60);
            if(x<cv.lo+10 || x>cv.hi-10) continue;
            const pt=cv.atX(x);
            if(!hits(pt.gx,pt.y,w)){ b.x=pt.gx; b.y=pt.y; moved=true; break; }
          }
        }
      }
      placed.push({x:b.x,y:b.y,w});
    });
  }

  badges.forEach(b=>{
    const w=Math.max(20,b.label.length*7.2+11);
    // Never let a badge's own box extend past the diagram's own edges,
    // whatever gutter it landed in or however long its label is.
    const bx = Math.max(w/2+2, Math.min(wr.width-w/2-2, b.x));
    const g=document.createElementNS(NS,"g");
    g.setAttribute("transform",`translate(${bx},${b.y})`);
    g.setAttribute("opacity",b.op);
    g.setAttribute("pointer-events","auto"); g.style.cursor="pointer";
    g.addEventListener("click",()=>selectFramework(b.fw));
    const tt=document.createElementNS(NS,"title"); tt.textContent=b.tip; g.appendChild(tt);
    const bg=document.createElementNS(NS,"rect");
    bg.setAttribute("x",-w/2); bg.setAttribute("y",-9.5); bg.setAttribute("width",w); bg.setAttribute("height",19); bg.setAttribute("rx",9.5);
    bg.setAttribute("fill",surface); bg.setAttribute("stroke",b.col); bg.setAttribute("stroke-width","1.4");
    if(b.dashed) bg.setAttribute("stroke-dasharray","3,2"); g.appendChild(bg);
    const tx=document.createElementNS(NS,"text"); tx.setAttribute("text-anchor","middle"); tx.setAttribute("dominant-baseline","middle"); tx.setAttribute("y","1");
    tx.setAttribute("font-size",derivedSpine()?"10":"13"); tx.setAttribute("font-weight","600");
    tx.setAttribute("font-family","ui-monospace, Consolas, monospace"); tx.setAttribute("fill",b.col); tx.textContent=b.label;
    g.appendChild(tx); svg.appendChild(g);
  });
}

// ---------------------------------------------------------------- selection + detail
// ---------------------------------------------------------------- bridge in cards
// The route between an instrument and an axis module is shown inside the
// destination card rather than on the curve. Cards have room; curves do not,
// which is why labels on the line kept colliding.
// Instrument vs the axis module the line LANDS ON, derived from leg A only.
// A = the ESRS modules that axis module spans; B = the subset the instrument
// actually connects to. Nothing outside A is considered. Back-tested: on the
// ESRS axis (A is a single module) this reproduces the authored relation exactly.
function lineRel(c){
  const A = derivedSpine() ? (moduleOf(c.sm).esrs||[]) : [c.sm];
  const parts = liveParts(c);
  if(!parts.length || !A.length) return null;
  const have = [...new Set(parts.map(p=>p.via||c.sm))];
  const rels = parts.map(p=>p.r.scopeRel);
  const less = have.length < A.length || rels.includes("narrower");
  const more = rels.includes("broader");
  const r = (less&&more) ? "partial" : less ? "narrower" : more ? "broader"
          : rels.includes("partial") ? "partial" : "coext";
  return {r, conf: parts.every(p=>p.r.scopeConf==="high") ? "high" : "moderate",
          derived: derivedSpine(), have, A, cov: have.length/A.length};
}
function bridgeTags(c){
  // Cards carry the ESRS bridge only. The scope verdict belongs on the line,
  // where it compares the instrument with the module the line actually lands on.
  if(!derivedSpine()) return [];
  return [...new Set(liveParts(c).map(p=>modOf(p.via).code))].map(code=>({
    t:`via ${code}`, cls:"via",
    title:`Bridged through ESRS ${code}. The scope verdict on the line compares this instrument with the axis module itself.`
  }));
}
function putTags(el, tags){
  if(!el || !tags.length) return;
  const d=document.createElement("div"); d.className="route-tags";
  d.innerHTML=tags.map(t=>`<span class="rtag ${t.cls}" title="${esc(t.title||t.t)}">${esc(t.t)}</span>`).join("");
  el.appendChild(d);
}
// A fixed 11-slot strip of every ESRS module, filled where this instrument
// connects — same slots in the same order on every card, so two cards can be
// compared by shape alone without selecting anything.
function putFingerprint(el){
  const id=el.dataset.fw; if(!id) return;
  const hit=new Set(rows.filter(r=>r.fw===id).map(r=>r.esrs));
  if(!hit.size) return;
  const d=document.createElement("div"); d.className="fp";
  d.title=`Connects to ESRS ${modules.filter(m=>hit.has(m.id)).map(m=>m.code).join(", ")}`;
  d.innerHTML=modules.map(m=>`<i class="${hit.has(m.id)?"on":""}"></i>`).join("");
  el.appendChild(d);
}
function renderCardExtras(){
  document.querySelectorAll(".route-tags,.fp").forEach(n=>n.remove());
  if(state.bridgeMode!=="cards") return;
  if(state.selEsrs){
    conns().filter(c=>c.sm===state.selEsrs && connVisible(c))
      .forEach(c=>putTags(document.querySelector(`.fw-node[data-fw="${c.fw}"]`), bridgeTags(c)));
  } else if(state.selFw){
    conns().filter(c=>c.fw===state.selFw && connVisible(c))
      .forEach(c=>putTags(document.querySelector(`.spine-node[data-esrs="${c.sm}"]`), bridgeTags(c)));
  } else {
    document.querySelectorAll(".fw-node").forEach(putFingerprint);
  }
}

function applyHighlight(){
  document.querySelectorAll(".fw-node,.spine-node").forEach(n=>n.classList.remove("dim","hi"));
  if(state.selEsrs){
    const con=new Set(conns().filter(c=>c.sm===state.selEsrs&&connVisible(c)).map(c=>c.fw));
    document.querySelectorAll(".spine-node").forEach(n=>{const o=n.dataset.esrs===state.selEsrs;n.classList.toggle("hi",o);n.classList.toggle("dim",!o);});
    document.querySelectorAll(".fw-node").forEach(n=>{const o=con.has(n.dataset.fw);n.classList.toggle("hi",o);n.classList.toggle("dim",!o);});
  } else if(state.selFw){
    const con=new Set(conns().filter(c=>c.fw===state.selFw).map(c=>c.sm));
    document.querySelectorAll(".fw-node").forEach(n=>{const o=n.dataset.fw===state.selFw;n.classList.toggle("hi",o);n.classList.toggle("dim",!o);});
    document.querySelectorAll(".spine-node").forEach(n=>{const o=con.has(n.dataset.esrs);n.classList.toggle("hi",o);n.classList.toggle("dim",!o);});
  }
  $("clearBtn").style.display = (state.selEsrs||state.selFw) ? "block":"none";
  renderCardExtras();
}
function clearSelection(){ state.selEsrs=null; state.selFw=null; $("detail").classList.remove("show"); }
function selectModule(id){ state.selEsrs=id; state.selFw=null; applyHighlight(); showDetailForModule(id); drawLines(); }
function selectFramework(id){
  const j=frameworks[id].j;
  if(JUR[j].kind==="country" && !shownJur().includes(j)){ state.primary=j; if(state.secondary===j) state.secondary=COUNTRIES.find(c=>c!==j); state.selFw=id; state.selEsrs=null; rebuild(true); }
  else { state.selFw=id; state.selEsrs=null; applyHighlight(); drawLines(); }
  showDetailForFramework(id);
}
const statusTag = s => `<span class="tag ${s}">${s==="mand"?"MANDATORY":s==="pend"?"PENDING":"VOLUNTARY"}</span>`;
const jTag = j => `<span class="tag j" style="background:var(--j-${j.toLowerCase()})">${j}</span>`;
const scopeSymbols = {narrower:"⊆ narrower", broader:"⊇ broader", partial:"≈ partial overlap", coext:"= co-extensive"};
function scopeBlock(r){
  const conf = r.scopeConf==="high" ? '<span class="tag conf">OFFICIAL / BY REFERENCE</span>' : '<span class="tag pend">REASONED · NO OFFICIAL MAPPING</span>';
  const vintage = r.vintage==="set1"
    ? `<div class="field"><b>Datapoint vintage</b><span>Written against <b>ESRS Set 1</b> (Delegated Regulation (EU) 2023/2772). The revised ESRS adopted 3 Jul 2026 replace Annexes I and II in full, cutting mandatory datapoints by 61% and removing every voluntary datapoint. They apply to financial years beginning on or after 1 Jan 2027, with voluntary early application for FY2026; until the act clears scrutiny, <b>Set 1 remains the legal baseline</b>. Module structure is unchanged, so the connection holds; the ESRS-only text may list datapoints that fall away.${PHASEIN[r.esrs]?" <b>Phase-in:</b> "+esc(PHASEIN[r.esrs]):""}</span></div>`
    : "";
  const drRef = (r.vintage==="set1" && hasDrRef(r))
    ? `<div class="field"><b>Set 1 DR references</b><span>The text above cites disclosure requirements using <b>ESRS Set 1 numbering</b>, and the revised standard renumbered some. Confirmed from the adopted act: gross Scope 1, 2 and 3 GHG emissions moved from E1-6 to <b>E1-8</b>, and anticipated climate financial effects from E1-9 to <b>E1-11</b>. Other citations here have not been re-resolved, so check any DR number against the current text.</span></div>`
    : "";
  const unc = UNCERTAIN[r.fw]
    ? `<div class="field" style="border-left:3px solid var(--amber-ink);padding-left:9px"><b style="color:var(--amber-ink)">Known uncertainty</b><span><b>${esc(UNCERTAIN[r.fw].issue)}</b><br>${esc(UNCERTAIN[r.fw].detail)}<br>${UNCERTAIN[r.fw].sources.map(x=>`<a href="${esc(x[1])}" target="_blank" rel="noopener">${esc(x[0])} \u2197</a>`).join("<br>")}</span></div>`
    : "";
  const cv = coverageOf(r.fw);
  const cov = cv.v==="multi" ? "" :
    `<div class="field"><b>ESRS coverage</b><span>${esc(COVERAGE_LABEL[cv.v])}${cv.v==="review"?` <b>Open question:</b> ${esc(cv.q)}`:""}</span></div>`;
  const rcn = relCorrectionNote(r);
  const rcBlock = rcn ? `<div class="field" style="border-left:3px solid var(--amber-ink);padding-left:9px"><b style="color:var(--amber-ink)">Relation corrected</b><span>${esc(rcn)}</span></div>` : "";
  const rr = relationReview(r);
  const rrBlock = rr ? `<div class="field" style="border-left:3px solid var(--out);padding-left:9px"><b style="color:var(--out)">Relation under review</b><span>${esc(rr)}</span></div>` : "";
  const ver = VERIFIED[r.fw]
    ? `<div class="field"><b>Fact verification</b><span>Re-checked against a primary or competent-authority source on ${esc(VERIFIED[r.fw].on)} — <a href="${esc(VERIFIED[r.fw].url)}" target="_blank" rel="noopener">source \u2197</a>.</span></div>`
    : `<div class="field"><b>Fact verification</b><span><b>Not re-verified.</b> This instrument carries the 20 September 2026 snapshot and was not re-checked against a source. Confirm against the applicable law before relying on it.</span></div>`;
  return `<div class="field"><b>Scope relation</b><span>${scopeSymbols[r.scopeRel]} &nbsp; ${conf}</span></div>
    <div class="field"><b>Shared scope</b><span>${r.shared}</span></div>
    <div class="field"><b>ESRS-only</b><span>${r.esrsOnly}</span></div>
    <div class="field"><b>Framework-only (additionality)</b><span>${r.fwOnly}</span></div>
    <div class="field"><b>Scope-comparison source</b><span>${r.scopeCiteUrl?`<a href="${r.scopeCiteUrl}" target="_blank" rel="noopener">${r.scopeCiteLabel} \u2197</a>`:r.scopeCiteLabel}</span></div>
    ${vintage}${drRef}${cov}${rcBlock}${rrBlock}${unc}${ver}`;
}

const coreFields = r => `<div class="field"><b>Threshold</b><span>${r.threshold}</span></div>
  <div class="field"><b>Reason</b><span>${r.reason}</span></div>
  <div class="field"><b>Submitted to</b><span>${r.submitted}</span></div>
  <div class="field"><b>Relationship</b><span>${r.rel}</span></div>`;
function viaLine(parts){
  if(!derivedSpine()) return "";
  const v=[...new Set(parts.map(p=>p.via))];
  return `<div class="field"><b>Bridged via</b><span>ESRS ${v.map(id=>`${modOf(id).code} — ${modName(modOf(id))}`).join("; ")}. The fields below compare ${v.length>1?"each of those modules":"that module"} with this requirement.</span></div>`;
}
function partBlock(parts){
  const many = parts.length>1;
  return parts.map(p=>`${many&&derivedSpine()?`<div class="viahead">via ESRS ${modOf(p.via).code}</div>`:""}${coreFields(p.r)}${scopeBlock(p.r)}`).join(many?'<div class="viasep"></div>':"");
}
function showDetailForModule(id){
  const m=moduleOf(id), cs=conns().filter(c=>c.sm===id&&connVisible(c));
  const order=j=>shownJur().indexOf(j);
  cs.sort((a,b)=>order(frameworks[b.fw].j)-order(frameworks[a.fw].j));
  $("dtitle").textContent=`${m.code}${m.code===modName(m)?"":" — "+modName(m)}`;
  $("dmeta").innerHTML=`<div class="dmeta">
    <b>Axis</b><span>${esc(spineDef().label)}${derivedSpine()?` · ${esc(m.pillar)}`:""}</span>
    ${derivedSpine()?`<b>Bridged via</b><span>ESRS ${m.esrs.map(e=>modOf(e).code).join(", ")||"— nothing in this map maps to this module"}. ${esc(spineDef().bridge)}</span>`:""}
    <b>Showing</b><span>${cs.length} connections for ${shownJur().map(j=>JUR[j].name).join(", ")}. Country instruments are listed first.</span></div>`;
  $("drows").innerHTML=cs.map(c=>{
    const f=frameworks[c.fw], mt=fwMeta[c.fw], ev=evalApp(c.fw), parts=liveParts(c);
    return `<div class="drow"><div><div class="fwname"><a href="${f.url}" target="_blank" rel="noopener">${esc(f.name)} ↗</a></div><div class="meta">${esc(f.full)}</div>
      <div style="margin-top:6px">${jTag(f.j)}${statusTag(connStatus(c))}${mt.level==="sub"?`<span class="tag vol">${esc(mt.region)}</span>`:""}</div>
      ${ev?`<div class="meta" style="margin-top:6px">Your entity: ${esc(ev.why)}</div>`:""}</div>
      <div>${viaLine(parts)}${partBlock(parts)}</div></div>`;
  }).join("");
  $("detail").classList.add("show");
}
function showDetailForFramework(id){
  const f=frameworks[id], mt=fwMeta[id], cs=conns().filter(c=>c.fw===id), ev=evalApp(id);
  $("dtitle").innerHTML=`${esc(f.name)} &nbsp; <a href="${f.url}" target="_blank" rel="noopener">source ↗</a>`;
  $("dmeta").innerHTML=`<div class="dmeta">
    <b>Instrument</b><span>${esc(f.full)}</span>
    <b>Jurisdiction · slot</b><span>${JUR[f.j].name} · ${slotName(mt.slot)}</span>
    <b>Level</b><span>${mt.level==="sub"?`Sub-national — ${esc(mt.region)}`:(f.j==="EU"?"EU":f.j==="GL"?"Global":"National")}${mt.subNote?`. ${esc(mt.subNote)}.`:""}</span>
    <b>Applies to</b><span>${esc(appSummary(id))}</span>
    ${ev?`<b>Your entity</b><span>${esc(ev.why)}</span>`:""}
    <b>Compared against</b><span>${esc(spineDef().label)}${derivedSpine()?`. ${esc(spineDef().bridge)}`:""}</span></div>`;
  $("drows").innerHTML=cs.map(c=>{const m=moduleOf(c.sm);
    return `<div class="drow"><div><div class="fwname">${esc(m.code)}${m.code===modName(m)?"":" — "+esc(modName(m))}</div><div class="meta">${esc(m.pillar)}</div><div style="margin-top:6px">${statusTag(connStatus(c))}</div></div>
      <div>${viaLine(c.parts)}${partBlock(c.parts)}</div></div>`;}).join("");
  $("detail").classList.add("show");
}
[$("dclose"),$("clearBtn")].forEach(b=>b.addEventListener("click",()=>{clearSelection();applyHighlight();drawLines();}));

// ---------------------------------------------------------------- profile
function fillSelect(el, first, opts){ el.innerHTML=`<option value="">${first}</option>`+opts.map(o=>`<option value="${o[0]}">${esc(o[1])}</option>`).join(""); }
fillSelect($("pEmp"),"Any size",EMP_BANDS.map(b=>[b.id,b.label]));
fillSelect($("pTurn"),"Any turnover",TURN_BANDS.map(b=>[b.id,b.label]));
fillSelect($("pList"),"Any",LISTING.map(b=>[b.id,b.label]));
fillSelect($("pNace"),"Any sector",NACE.map(n=>[n[0],`${n[0]} — ${n[1]}`]));
function fillDivisions(){
  const sec=state.profile.nace;
  const list=NACE_DIV.filter(d=>!sec||d[1]===sec);
  fillSelect($("pDiv"), sec?"Any division in this section":"Any division", list.map(d=>[d[0],`${d[0]} — ${d[2]}`]));
  $("pDiv").value = list.some(d=>d[0]===state.profile.div) ? state.profile.div : "";
  state.profile.div = $("pDiv").value;
}
fillDivisions();
[["pEmp","emp"],["pTurn","turn"],["pList","list"],["pNace","nace"],["pDiv","div"]].forEach(([id,k])=>$(id).addEventListener("change",e=>{
  state.profile[k]=e.target.value;
  if(k==="nace"){ if(state.profile.div && DIV_SECTION[state.profile.div]!==e.target.value) state.profile.div=""; fillDivisions(); }
  if(k==="div" && e.target.value && !state.profile.nace){ state.profile.nace=DIV_SECTION[e.target.value]; $("pNace").value=state.profile.nace; fillDivisions(); }
  rebuild(true);
}));
$("pHide").addEventListener("change",e=>{state.hideOut=e.target.checked;rebuild(true);});
$("pReset").addEventListener("click",()=>{state.profile={emp:"",turn:"",list:"",nace:"",div:""};state.hideOut=false;["pEmp","pTurn","pList","pNace","pDiv"].forEach(i=>$(i).value="");$("pHide").checked=false;fillDivisions();rebuild(true);});

function laneFor(c){
  const p=state.profile, eb=EMP_BANDS.find(b=>b.id===p.emp), tb=TURN_BANDS.find(b=>b.id===p.turn);
  if(!eb||!tb) return "Choose employees and turnover to see which reporting lane the entity falls into.";
  const name=JUR[c].name;
  if(JUR[c].nonEU){
    const ch = (eb.min>=500 && p.list!=="private") ? "Art. 964a–c CO applies if the entity is a public-interest company (500 FTE plus CHF 20m assets or CHF 40m revenue)." : "Below the Art. 964a CO test (public-interest company with 500 FTE).";
    return `${name}: ${ch} The EU CSRD reaches a Swiss group only through EU subsidiaries over 1,000 employees and €450m, or through the third-country test (over €450m EU turnover with an EU subsidiary or branch over €200m).`;
  }
  const inScope = eb.min>=1000 && tb.min>=450, wave1 = eb.min>=500 && p.list && p.list!=="private";
  const legacy = Object.keys(frameworks).filter(k=>frameworks[k].j===c && fwMeta[k].slot==="sr" && rows.some(r=>r.fw===k&&r.status==="mand") && (evalApp(k)||{}).s==="in").map(k=>frameworks[k].name);
  let s;
  const untransposed = COUNTRY_STATUS[c].k==="no";
  if(inScope) s=`In CSRD scope. Revised ESRS are mandatory for FY2027${wave1?(untransposed?`; as a wave-1 filer it reports today under ${name}'s legacy law, where applying ESRS is still a choice`:"; as a wave-1 filer the entity is already reporting under ESRS Set 1"):""}.`;
  else if(wave1) s = untransposed
    ? `Wave-1 size today, out of CSRD scope from FY2027. ${name} has not transposed the CSRD, so only the legacy national law binds meanwhile.`
    : "Wave 1 today, out of CSRD scope from FY2027. Whether FY2025–26 reports are still owed depends on this Member State using the exemption option.";
  else s="Outside CSRD, which needs more than 1,000 employees and more than €450m turnover together. The voluntary standard (VSME) is the lane, and in-scope customers may not ask for more than it contains.";
  if(legacy.length) s+=` Binding in ${name} today: ${legacy.join(", ")}.`;
  else if(untransposed && !inScope && !wave1) s+=` ${name} has not transposed the CSRD; the legacy national law does not reach this entity.`;
  return s;
}
function renderLane(){
  const cs=[state.primary].concat(state.compare&&state.secondary?[state.secondary]:[]);
  $("laneText").innerHTML = cs.map(c=>`<div>${cs.length>1?`<b>${JUR[c].short}</b> · `:""}${esc(laneFor(c))}</div>`).join("");
  if(!profileActive()){ $("laneCounts").textContent=""; return; }
  const ids=Object.keys(frameworks).filter(k=>shownJur().includes(frameworks[k].j)), n={in:0,likely:0,cond:0,out:0,vol:0};
  ids.forEach(k=>n[evalApp(k).s]++);
  $("laneCounts").textContent=`Across the rails shown: ${n.in} apply · ${n.likely} likely apply · ${n.cond} apply if… · ${n.out} out of scope · ${n.vol} voluntary`;
}

// ---------------------------------------------------------------- matrix
function renderMatrix(){
  $("mhead").innerHTML=`<tr><th class="slotcol">Topic slot</th><th>EU parent</th>${COUNTRIES.map(c=>`<th><button type="button" data-c="${c}">${JUR[c].name}</button></th>`).join("")}</tr>`;
  $("mhead").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{pickCountry(b.dataset.c);$("cstrip").scrollIntoView({behavior:"smooth",block:"start"});}));
  const chip=id=>{const f=frameworks[id],m=fwMeta[id],st=rows.filter(r=>r.fw===id).map(r=>r.status),w=st.includes("mand")?"mandatory":st.includes("pend")?"pending":"voluntary";
    return `<button type="button" class="mchip status-${w}" data-fw="${id}" style="border-left-color:var(--j-${f.j.toLowerCase()})">${esc(f.name)}<small>${w}${m.level==="sub"?` · ${esc(m.region)}`:""}</small></button>`;};
  $("mbody").innerHTML=SLOTS.map(s=>{
    const cell=j=>{const ids=Object.keys(frameworks).filter(k=>frameworks[k].j===j&&fwMeta[k].slot===s.id);return `<td>${ids.length?ids.map(chip).join(""):'<span class="mnone">—</span>'}</td>`;};
    return `<tr><td class="slotcol">${s.name}</td>${cell("EU")}${COUNTRIES.map(cell).join("")}</tr>`;}).join("");
  $("mbody").querySelectorAll(".mchip").forEach(b=>b.addEventListener("click",()=>{selectFramework(b.dataset.fw);$("diagram-wrap").scrollIntoView({behavior:"smooth",block:"start"});}));
}

// ---------------------------------------------------------------- schema table
function renderTableControls(){
  $("fJur").innerHTML=`<option value="__shown">Rails shown above</option><option value="">All jurisdictions</option>`+Object.keys(JUR).map(j=>`<option value="${j}">${JUR[j].name}</option>`).join("");
  $("fSlot").innerHTML=`<option value="">All topic slots</option>`+SLOTS.map(s=>`<option value="${s.id}">${s.name}</option>`).join("");
}
const TCOLS = [
  ["150px", ()=>`${spineDef().label} module`],
  ["150px", ()=>"Instrument vs axis module", true],
  ["170px", ()=>"Bridge basis (axis module \u2192 ESRS)", true],
  ["120px", ()=>"Bridged via ESRS", true],
  ["190px", ()=>"Connected requirement"],["120px", ()=>"Topic slot"],["120px", ()=>"Jurisdiction · level"],["90px", ()=>"Status"],
  ["200px", ()=>"Applies to (size · listing · sector · trigger)"],["230px", ()=>"Mandatory threshold / trigger"],["230px", ()=>"Reason for the mandate"],
  ["175px", ()=>"Submitted to / overseen by"],["185px", ()=>"Relationship to ESRS"],["100px", ()=>"Scope relation"],
  ["290px", ()=>"Shared / ESRS-only / framework-only"],["205px", ()=>"Scope-comparison source"]
];
function renderTableHead(){
  const cols=TCOLS.filter(c=>!c[2]||derivedSpine());
  $("scols").innerHTML=cols.map(c=>`<col style="width:${c[0]}">`).join("");
  $("shead").innerHTML=`<tr>${cols.map(c=>`<th>${c[1]()}</th>`).join("")}</tr>`;
  $("schema").style.minWidth = (cols.reduce((n,c)=>n+parseInt(c[0]),0)+40)+"px";
}
function renderTable(){
  const q=$("search").value.toLowerCase(), fj=$("fJur").value, fs=$("fStatus").value, fsl=$("fSlot").value, shown=shownJur();
  const fb=$("fBasis") ? $("fBasis").value : "";
  const flat=[]; conns().forEach(c=>{
    if((spineDef().self||[]).includes(c.fw)) return;
    const lr=lineRel(c);
    c.parts.forEach(p=>flat.push({sm:c.sm, fw:c.fw, via:p.via, r:p.r, lr}));
  });
  const list=flat.filter(x=>{
    const f=frameworks[x.fw], mt=fwMeta[x.fw], m=moduleOf(x.sm), r=x.r;
    if(fj==="__shown"){ if(!shown.includes(f.j)) return false; } else if(fj && f.j!==fj) return false;
    if(fs && r.status!==fs) return false;
    if(fsl && mt.slot!==fsl) return false;
    if(state.hideOut){ const ev=evalApp(x.fw); if(ev&&ev.s==="out") return false; }
    if(fb==="derived" && !(x.lr&&x.lr.derived)) return false;
    if(fb==="authored" && (x.lr&&x.lr.derived)) return false;
    if(q){ const hay=`${m.code} ${m.name} ${m.pillar} ${x.via?modOf(x.via).code:""} ${f.name} ${f.full} ${r.threshold} ${r.reason} ${r.submitted} ${r.shared} ${r.esrsOnly} ${r.fwOnly} ${mt.region||""}`.toLowerCase(); if(!hay.includes(q)) return false; }
    return true;
  });
  LAST_TABLE = list;
  // A search that matches nothing on the rails currently shown usually means the
  // row exists under another jurisdiction, not that the data is missing. Say so.
  let hint="";
  if(!list.length && q && fj==="__shown"){
    const elsewhere=flat.filter(x=>{
      const f=frameworks[x.fw], mt=fwMeta[x.fw], m=moduleOf(x.sm), r=x.r;
      const hay=`${m.code} ${m.name} ${m.pillar} ${x.via?modOf(x.via).code:""} ${f.name} ${f.full} ${r.threshold} ${r.reason} ${r.submitted} ${r.shared} ${r.esrsOnly} ${r.fwOnly} ${mt.region||""}`.toLowerCase();
      return hay.includes(q);
    });
    const jurs=[...new Set(elsewhere.map(x=>JUR[frameworks[x.fw].j].name))];
    if(elsewhere.length) hint = ` — ${elsewhere.length} match${elsewhere.length>1?"es":""} in ${jurs.join(", ")}; switch the jurisdiction filter to "All jurisdictions" to see them`;
  }
  $("tcount").textContent=`${list.length} of ${flat.length} rows${hint}`;
  $("tbody").innerHTML=list.map(x=>{
    const m=moduleOf(x.sm), f=frameworks[x.fw], mt=fwMeta[x.fw], ev=evalApp(x.fw), r=x.r;
    const stL=r.status==="mand"?"Mandatory":r.status==="pend"?"Pending":"Voluntary";
    const lvl=mt.level==="sub"?`Sub-national<br><span style="color:var(--muted);font-size:11px">${esc(mt.region)}</span>`:(f.j==="EU"?"EU":f.j==="GL"?"Global":"National");
    const via=x.via?modOf(x.via):null;
    return `<tr>
      <td class="code">${esc(m.code)}<br><span style="font-weight:400;font-family:var(--sans);color:var(--muted);font-size:11px;">${esc(m.name)}</span></td>
      ${derivedSpine()?(()=>{
        const lr=x.lr, SYM={narrower:"\u2286 narrower than",broader:"\u2287 broader than",partial:"\u2248 partially overlaps",coext:"= co-extensive with"};
        const am=moduleOf(x.sm);
        const bm=(spineDef().modules||[]).find(z=>z.id===x.sm)||{};
        return `<td>${lr?`${SYM[lr.r]} ${esc(am.code)}<br><span class="stpill" style="background:var(--amber)">DERIVED</span>${lr.A.length>1?`<br><span style="color:var(--muted);font-size:11px;">reaches ${lr.have.length} of ${lr.A.length} ESRS modules it spans</span>`:""}`:"—"}</td>`
          +`<td><b>${esc(bm.v||"—")}</b><br><span style="color:var(--muted);font-size:11px;">${esc((bm.n||"").slice(0,150))}</span></td>`
          +`<td class="code">${via?esc(via.code):"—"}<br><span style="font-weight:400;font-family:var(--sans);color:var(--muted);font-size:11px;">${via?esc(via.name):""}</span></td>`;
      })():""}
      <td><b><a href="${f.url}" target="_blank" rel="noopener">${esc(f.name)} ↗</a></b><br><span style="color:var(--muted);font-size:11px;">${esc(f.full)}</span></td>
      <td>${slotName(mt.slot)}</td>
      <td><span class="jdot" style="background:var(--j-${f.j.toLowerCase()})"></span>${JUR[f.j].name}<br>${lvl}</td>
      <td class="status"><span class="st-${r.status}">${stL}</span></td>
      <td>${esc(appSummary(x.fw))}${ev?`<br><span style="font-family:var(--mono);font-size:10px;color:var(--muted)">Your entity: ${esc(ev.why)}</span>`:""}</td>
      <td>${r.threshold}</td><td>${r.reason}</td><td>${r.submitted}</td><td>${r.rel}</td>
      <td>${scopeSymbols[r.scopeRel]}<br><span class="stpill" style="background:${r.scopeConf==="high"?"#5B6570":"var(--amber)"}">${r.scopeConf==="high"?"OFFICIAL":"REASONED"}</span>${r.scopeRelAsserted?`<br><span class="stpill" style="background:var(--amber)" title="${esc(relCorrectionNote(r))}">CORRECTED · WAS ${r.scopeRelAsserted.toUpperCase()}</span>`:""}</td>
      <td><b>Shared:</b> ${r.shared}<br><b>ESRS-only:</b> ${r.esrsOnly}<br><b>Framework-only:</b> ${r.fwOnly}${r.vintage==="set1"?`<br><span class="stpill" style="background:var(--amber)">ESRS SET 1</span>${PHASEIN[r.esrs]?` <span class="stpill" style="background:var(--grey-tag)" title="${esc(PHASEIN[r.esrs])}">PHASE-IN</span>`:""}${hasDrRef(r)?` <span class="stpill" style="background:var(--out)" title="Cites a disclosure requirement using Set 1 numbering; some DRs were renumbered.">SET 1 DR REF</span>`:""}`:""}</td>
      <td>${r.scopeCiteUrl?`<a href="${r.scopeCiteUrl}" target="_blank" rel="noopener">${r.scopeCiteLabel} ↗</a>`:r.scopeCiteLabel}</td></tr>`;
  }).join("");
}
["search"].forEach(i=>$(i).addEventListener("input",renderTable));
["fJur","fStatus","fSlot","fBasis"].forEach(i=>$(i).addEventListener("change",renderTable));

// ---------------------------------------------------------------- export
let LAST_TABLE = [];
function toCSV(rows_){
  if(!rows_.length) return "";
  const cols=Object.keys(rows_[0]);
  const esc2=v=>`"${String(v==null?"":v).replace(/"/g,'""')}"`;
  return "\ufeff"+[cols.join(",")].concat(rows_.map(r=>cols.map(c=>esc2(r[c])).join(","))).join("\r\n");
}
function download(name, text, type){
  const blob=new Blob([text],{type:type||"text/csv;charset=utf-8"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},0);
}
function exportTable(){
  const out=LAST_TABLE.map(x=>{
    const m=moduleOf(x.sm), f=frameworks[x.fw], mt=fwMeta[x.fw], r=x.r, lr=x.lr;
    return {axis:spineDef().label, axis_module:m.code, axis_module_name:m.name,
      instrument_vs_axis_module: lr?lr.r:"", relation_basis: lr?(lr.derived?"derived":"authored"):"",
      esrs_modules_spanned: lr?lr.A.length:"", esrs_modules_reached: lr?lr.have.length:"", coverage_share: lr?lr.cov.toFixed(2):"",
      bridged_via_esrs: x.via?modOf(x.via).code:"",
      instrument:f.name, instrument_full:f.full, jurisdiction:JUR[f.j].name,
      level: mt.level==="sub"?("sub-national — "+(mt.region||"")):"national/EU/global",
      topic_slot:slotName(mt.slot), status:r.status, applies_to:appSummary(x.fw),
      threshold:r.threshold, reason:r.reason, submitted_to:r.submitted, relationship_to_esrs:r.rel,
      esrs_scope_relation:r.scopeRel, esrs_scope_relation_asserted:r.scopeRelAsserted||r.scopeRel,
      esrs_scope_relation_basis:r.scopeRelAsserted?"corrected from the row's own ESRS-only and framework-only fields":"as asserted",
      esrs_scope_confidence:r.scopeConf,
      shared:r.shared, esrs_only:r.esrsOnly, framework_only:r.fwOnly,
      datapoint_vintage: r.vintage==="set1" ? "ESRS Set 1 (2023/2772)" : "authored 2026",
      esrs2026_phase_in: PHASEIN[r.esrs] || "none",
      fact_verification: VERIFIED[x.fw] ? `re-checked ${VERIFIED[x.fw].on}` : "not re-verified — 20 Sep 2026 snapshot",
      esrs_coverage: coverageOf(x.fw).v,
      relation_under_review: relationReview(x.r) ? "yes — asserted narrower, instrument has its own filing or permit duty" : "no",
      esrs_coverage_question: coverageOf(x.fw).q || "",
      known_uncertainty: UNCERTAIN[x.fw] ? UNCERTAIN[x.fw].issue : "none recorded",
      cites_set1_dr_numbering: (r.vintage==="set1" && hasDrRef(r)) ? "yes — check DR numbers against the revised standard" : "no",
      citation:r.scopeCiteLabel, citation_url:r.scopeCiteUrl||""};
  });
  download(`lattice_${state.spine}_table.csv`, toCSV(out));
}
function exportDatabase(){
  const legA=rows.map(r=>({esrs:modOf(r.esrs).code, instrument:r.fw, instrument_name:frameworks[r.fw].name,
    jurisdiction:frameworks[r.fw].j, status:r.status, scope_relation:r.scopeRel, scope_relation_asserted:r.scopeRelAsserted||r.scopeRel,
    relation_corrected:r.scopeRelAsserted?"yes":"no", relation_under_review:relationReview(r)?"yes":"no", confidence:r.scopeConf,
    vintage:r.vintage==="set1"?"ESRS Set 1":"authored 2026", citation:r.scopeCiteLabel, url:r.scopeCiteUrl||""}));
  const legB=[]; Object.entries(SPINES).forEach(([sid,s])=>{ if(sid==="esrs") return;
    (s.modules||[]).forEach(m=>legB.push({axis:sid, axis_label:s.label, module_id:m.id, module_code:m.code,
      module_name:m.name, bridges_via:(m.esrs||[]).map(x=>modOf(x).code).join(" "), verification:m.v||"", basis:m.n||""}));});
  const lines=[]; const prev=state.spine;
  Object.keys(SPINES).forEach(sid=>{ state.spine=sid; CONNKEY=null;
    const mods = sid==="esrs"?modules:SPINES[sid].modules;
    conns().forEach(c=>{ const m=mods.find(x=>x.id===c.sm); if(!m) return;
      const lr=lineRel(c); if(!lr) return;
      lines.push({axis:sid, axis_module_id:m.id, axis_module:m.code, instrument:c.fw,
        spans:lr.A.map(x=>modOf(x).code).join(" "), covers:lr.have.map(x=>modOf(x).code).join(" "),
        relation:lr.r, basis:lr.derived?"derived":"authored", confidence:lr.conf,
        esrs_modules_spanned:lr.A.length, esrs_modules_reached:lr.have.length, coverage_share:+lr.cov.toFixed(2)});});});
  state.spine=prev; CONNKEY=null;
  const hints=Object.entries(HINTS).map(([k,h])=>({instrument:k, divisions:h.divs.join(" "), status:h.v, basis:h.src, source:h.url}));
  download("lattice_database.json", JSON.stringify({generated:new Date().toISOString(), build:BUILD,
    counts:{legA:legA.length, legB:legB.length, lines:lines.length, instruments:Object.keys(frameworks).length, axes:Object.keys(SPINES).length,
      relationsCorrected:REL_CORRECTED.length, relationsUnderReview:rows.filter(r=>relationReview(r)).length},
    relationCorrections:REL_CORRECTED,
    derivationRule:"Line relation = instrument vs axis module, derived from leg A within the ESRS modules that axis module spans. less = coverage incomplete or any constituent narrower; more = any constituent broader; both -> partial. Back-tested: reproduces all authored relations on the ESRS axis.",
    legA, legB, lines, naceHints:hints}, null, 1), "application/json");
}
$("expTable").addEventListener("click", exportTable);
$("expDb").addEventListener("click", exportDatabase);

// ---------------------------------------------------------------- orchestration
function refresh(){
  $("col-GL").style.display = filterState.rail.has("GL")?"":"none";
  $("col-EU").style.display = filterState.rail.has("EU")?"":"none";
  $("col-country").style.display = filterState.rail.has("CC")?"":"none";
  const cs=[state.primary].concat(state.compare&&state.secondary?[state.secondary]:[]);
  $("col-country").classList.toggle("two",cs.length>1);
  renderRail("rail-GL",["GL"],false); renderRail("rail-EU",["EU"],false); renderRail("rail-country",cs,true); renderSpine();
  const all=conns(), vis=all.filter(connVisible), pool=all.filter(c=>shownJur().includes(frameworks[c.fw].j)&&!(spineDef().self||[]).includes(c.fw));
  $("fcount").textContent = (vis.length===pool.length ? `${vis.length} connections shown` : `${vis.length} of ${pool.length} connections shown`)
    + (derivedSpine() ? ` · bridged through ESRS` : "");
  applyHighlight(); renderLane(); requestAnimationFrame(drawLines);
}
function rebuild(keepSelection){
  if(!keepSelection) clearSelection();
  if(state.selFw && !shownJur().includes(frameworks[state.selFw].j)) clearSelection();
  renderStrip(); refresh(); renderTable();
  if(state.selEsrs && !moduleOf(state.selEsrs)) state.selEsrs=null;
  if(state.selFw) showDetailForFramework(state.selFw); else if(state.selEsrs) showDetailForModule(state.selEsrs);
}
window.addEventListener("resize",()=>{clearTimeout(window._rt);window._rt=setTimeout(drawLines,120);});

// Any EU or Global instrument can act as the axis, not only the nine curated
// standards. Auto-generate a one-module spine for each one: its single
// "module" is the instrument itself, bridging through whichever ESRS codes
// its own rows already carry — no new authored content needed.
function buildInstrumentSpines(){
  // A curated axis already represents its own instrument (the GRI axis stands
  // for the gri305 card, the IFRS axis for issbs2). Those instruments are
  // listed in each axis's `self`, so skip them here — otherwise the same
  // standard appears twice in the dropdown, once as a full multi-module axis
  // and once as a single-node instrument.
  const covered=new Set();
  Object.values(SPINES).forEach(sp=>(sp.self||[]).forEach(id=>covered.add(id)));
  Object.keys(frameworks).forEach(fwId=>{
    const f=frameworks[fwId];
    if(f.j!=="EU" && f.j!=="GL") return;
    if(SPINES[fwId] || covered.has(fwId)) return;  // already a curated, richer axis
    if(NOT_AN_AXIS.has(fwId)) return;              // see data_kinds.js for why
    const codes=[...new Set(rows.filter(r=>r.fw===fwId).map(r=>r.esrs))];
    if(!codes.length) return;
    SPINES[fwId] = {
      label:f.name, self:[fwId], instrument:true,
      full:f.full,
      bridge:"A single instrument, not a multi-module standard: it has no published module structure of its own, so the axis is one node and everything bridges through the ESRS modules that instrument already connects to.",
      modules:[{id:fwId, code:f.name, name:f.name, pillar:slotName(fwMeta[fwId].slot), esrs:codes,
                v:"derived",
                n:`Derived, not authored: this axis bridges through exactly the ESRS modules this instrument already connects to in the dataset (${codes.length}), each carrying its own leg-A evidence.`}]
    };
  });
}
function renderSpinePicker(){
  // Grouped by what each axis legally IS, hardest law first. Any axis not
  // placed in LEGAL_GROUPS falls into a final catch-all so nothing is lost.
  const opt=id=>{
    const sp=SPINES[id]; if(!sp) return "";
    const n=(sp.modules||modules).length;
    return `<option value="${id}">${esc(sp.label)}${n>1?` — ${n} modules`:""}</option>`;
  };
  const placed=new Set();
  let html="";
  LEGAL_GROUPS.forEach(g=>{
    const ids=g.members.filter(id=>SPINES[id]);
    if(!ids.length) return;
    ids.forEach(id=>placed.add(id));
    html += `<optgroup label="${esc(g.label)}">${ids.map(opt).join("")}</optgroup>`;
  });
  const rest=Object.keys(SPINES).filter(id=>!placed.has(id))
    .sort((a,b)=>SPINES[a].label.localeCompare(SPINES[b].label));
  if(rest.length) html += `<optgroup label="Other instruments">${rest.map(opt).join("")}</optgroup>`;
  $("spineSel").innerHTML = html;
  $("spineSel").value = state.spine;
}

function renderSpineNote(){
  const d=spineDef();
  $("spineNote").classList.toggle("show", derivedSpine());
  const singleNode = d.instrument
    ? `<br>${esc(d.label)} is modelled as one node: its obligations have not yet been broken out into their constituent articles here. Everything bridges through the ESRS modules it touches. Structuring it is on the verification backlog.`
    : "";
  $("spineNote").innerHTML = derivedSpine()
    ? `${esc(d.full)}<br><b>Bridged through ESRS.</b> ${d.bridgeUrl?`<a href="${d.bridgeUrl}" target="_blank" rel="noopener">${esc(d.bridge)} ↗</a>`:esc(d.bridge)} Each line carries the ESRS module it travels through; open a connection to see it.${singleNode}`
    : "";
  // Derived-axis badges spell out an ESRS code ("ESRS 2+10") rather than a
  // single symbol, so they need a visibly wider gap to sit centered in
  // without crowding the cards on either side.
  document.documentElement.style.setProperty("--col-gap", derivedSpine() ? "112px" : "72px");
}
$("spineSel").addEventListener("change",e=>{
  state.spine=e.target.value; clearSelection(); renderSpineNote(); renderTableHead(); rebuild();
});
applyHints(); buildInstrumentSpines(); (function(){
  const wrap=$("f-bridge");
  [["cards","In the cards"],["lines","On the lines"]].forEach(([id,label])=>{
    const c=document.createElement("button");
    c.type="button"; c.className="fchip"+(state.bridgeMode===id?" on":"");
    c.textContent=label; c.setAttribute("aria-pressed", state.bridgeMode===id);
    c.addEventListener("click",()=>{
      state.bridgeMode=id;
      wrap.querySelectorAll(".fchip").forEach(x=>{
        const onx = x.textContent===label; x.classList.toggle("on",onx); x.setAttribute("aria-pressed",onx);
      });
      applyHighlight(); drawLines();
    });
    wrap.appendChild(c);
  });
})();
renderSpinePicker(); renderSpineNote(); renderTableControls(); renderTableHead(); renderMatrix(); rebuild(); setTimeout(drawLines,80);

