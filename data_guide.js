
// ======================================================================
// V1.4 — METHODOLOGY PANE and FIRST-OPEN TOUR.
//
// The pane holds every method the page uses, in plain words, and every
// dataset behind it as a CSV built in the browser from the live data, so
// a download can never drift from what the page shows.
//
// The tour opens once, on a reader's first visit (remembered in this
// browser only), and can be replayed from the header at any time.
// ======================================================================
const METHODS = [
  ["Unit of comparison","Each instrument is compared with one ESRS module at a time. A comparison is one row: instrument, module, status, threshold, authority, relation and citation.","All authored rows","In use"],
  ["Scope relation","Split both sides into what they require. Nothing left over on either side: co-extensive. Only ESRS has requirements left: narrower. Only the instrument has: broader. Both have: partial overlap.","All authored rows","In use"],
  ["Relation consistency","Where a row's stated relation contradicted its own ESRS-only and framework-only fields, the relation is recomputed from those two fields. The original value is kept beside it.","94 of 325 rows","In use since V1.2"],
  ["Relation under review","A row stays narrower but is flagged when its own text describes a permit, register, declaration or filing while its framework-only field is empty.","17 rows","Open"],
  ["Element computation","Both sides are broken into their published requirements, a crosswalk records which instrument requirement satisfies which ESRS requirement, and the relation follows from what is unmatched.","4 pairs: E4 and S3 with the EUDR, E2 with BImSchG, E3 with the WHG","Prototype"],
  ["Bridge","A module of another framework is linked to the ESRS modules it corresponds to. Marked verified where an official interoperability document supports it, otherwise reasoned.","Every axis module","In use"],
  ["Derived line","On any axis other than ESRS, an instrument meets an axis module through the ESRS modules that module bridges to. The relation is narrower if the instrument reaches only part of them or any part is narrower, broader if any part is broader, partial if both.","All lines on non-ESRS axes","In use"],
  ["Coverage share","ESRS modules the instrument reaches, divided by ESRS modules the axis module spans. Carried by line weight.","All lines on non-ESRS axes","In use since V1.2"],
  /*WEB*/["Topic overlap","For two frameworks: each module's best match in the other framework, scored as shared ESRS modules over all ESRS modules either touches, averaged over the modules, then the mean of both directions. Measures shared topics, not shared questions.","The web","In use since V1.3"],
  ["Applicability","The entity profile tests each instrument's headline size, listing and sector conditions. Activity, site and product triggers are shown as 'applies if', never as out of scope. A sector tag can raise a verdict to 'likely applies' and never excludes.","All instruments","Screening aid, not legal advice"],
  ["Confidence","Official: a published mapping, or the instrument incorporates ESRS by reference. Reasoned: our own reading, no official mapping exists. Derived: produced by joining two authored links.","All rows, bridges and lines","In use"],
  ["Fact verification","An instrument carries a date and a source link where its facts were re-checked against a primary or competent-authority source. All others carry the 20 Sep 2026 snapshot.","Per instrument","Partial"],
  ["ESRS vintage","Rows written against ESRS Set 1 are marked, with phase-in notes from the revised standard. Rows citing a Set 1 requirement number are flagged because some were renumbered.","Rows marked Set 1","In use"]
];

const GUIDE = (function(){
  const code = id => modOf(id).code;
  const sets = {
    methods: {label:"Methods", note:"Every method on this page, what it applies to and its status.",
      rows:()=>METHODS.map(m=>({method:m[0], definition:m[1], applies_to:m[2], status:m[3]}))},
    sources: {label:"Sources", note:"The official text of every instrument, the citation behind every comparison, and every verification and sector-tag source.",
      rows:()=>{ const out=[];
        Object.entries(frameworks).forEach(([k,f])=>out.push({type:"instrument text", id:k, name:f.name, citation:f.full, url:f.url||"", checked_on:VERIFIED[k]?VERIFIED[k].on:""}));
        Object.entries(VERIFIED).forEach(([k,v])=>out.push({type:"fact verification", id:k, name:frameworks[k]?frameworks[k].name:k, citation:"Re-checked against a primary or competent-authority source", url:v.url, checked_on:v.on}));
        const seen=new Set(); rows.forEach(r=>{ const key=r.fw+"|"+r.scopeCiteLabel; if(seen.has(key)) return; seen.add(key);
          out.push({type:"scope comparison", id:r.fw, name:frameworks[r.fw].name, citation:r.scopeCiteLabel, url:r.scopeCiteUrl||"", checked_on:""}); });
        Object.entries(SPINES).forEach(([k,sp])=>{ if(sp.bridgeUrl) out.push({type:"axis structure", id:k, name:sp.label, citation:sp.bridge, url:sp.bridgeUrl, checked_on:""}); });
        Object.entries(HINTS).forEach(([k,h])=>out.push({type:"sector tag", id:k, name:frameworks[k]?frameworks[k].name:k, citation:h.src, url:h.url||"", checked_on:""}));
        Object.entries(UNCERTAIN).forEach(([k,u])=>(u.sources||[]).forEach(x=>out.push({type:"known uncertainty", id:k, name:frameworks[k]?frameworks[k].name:k, citation:x[0], url:x[1], checked_on:""})));
        return out; }},
    legA: {label:"Instrument × ESRS module", note:"Every authored comparison, with the asserted and corrected relation.",
      rows:()=>rows.map(r=>{ const f=frameworks[r.fw], mt=fwMeta[r.fw]; return {esrs_module:code(r.esrs), instrument_id:r.fw, instrument:f.name, jurisdiction:JUR[f.j].name,
        kind:kindOf(r.fw), status:r.status, scope_relation:r.scopeRel, scope_relation_asserted:r.scopeRelAsserted||r.scopeRel, relation_under_review:relationReview(r)?"yes":"no",
        confidence:r.scopeConf, vintage:r.vintage==="set1"?"ESRS Set 1":"authored 2026", threshold:r.threshold, reason:r.reason, submitted_to:r.submitted,
        shared:r.shared, esrs_only:r.esrsOnly, framework_only:r.fwOnly, citation:r.scopeCiteLabel, citation_url:r.scopeCiteUrl||""}; })},
    legB: {label:"Framework module × ESRS module", note:"Every bridge from another framework's module to ESRS, with its basis.",
      rows:()=>{ const out=[]; Object.entries(SPINES).forEach(([sid,s])=>{ if(sid==="esrs") return; (s.modules||[]).forEach(m=>out.push({framework_id:sid, framework:s.label, module_id:m.id, module_code:m.code, module_name:m.name,
        bridges_via_esrs:(m.esrs||[]).map(code).join(" "), verification:m.v||"", basis:m.n||""})); }); return out; }},
    lines: {label:"Instrument × framework module (derived)", note:"Every derived line on every axis, with its coverage share.",
      rows:()=>{ const out=[], prev=state.spine;
        Object.keys(SPINES).forEach(sid=>{ state.spine=sid; CONNKEY=null; const ms = sid==="esrs"?modules:SPINES[sid].modules;
          conns().forEach(c=>{ const m=ms.find(x=>x.id===c.sm); if(!m) return; const lr=lineRel(c); if(!lr) return;
            out.push({framework_id:sid, framework:SPINES[sid].label, module:m.code, instrument_id:c.fw, instrument:frameworks[c.fw].name, spans_esrs:lr.A.map(code).join(" "), reaches_esrs:lr.have.map(code).join(" "),
              coverage_share:lr.cov.toFixed(2), relation:lr.r, basis:lr.derived?"derived":"authored", confidence:lr.conf}); }); });
        state.spine=prev; CONNKEY=null; return out; }},
/*WEBSET>*/
    web: {label:"Framework × framework (topic overlap)", note:"All pairs in the web, both directions.",
      rows:()=>WEB.pairs.map(p=>({framework_a:SPINES[p.a].label, framework_b:SPINES[p.b].label, topic_overlap:p.s.toFixed(3), a_covered_by_b:p.ab.toFixed(3), b_covered_by_a:p.ba.toFixed(3),
        shared_esrs_modules:p.shared.map(code).join(" "), basis:"derived through ESRS at module level"}))},
/*<WEBSET*/
    corrections: {label:"Relation corrections", note:"The rows whose relation was recomputed from their own fields.",
      rows:()=>REL_CORRECTED.map(c=>({instrument_id:c.fw, instrument:frameworks[c.fw].name, esrs_module:code(c.esrs), asserted:c.asserted, corrected:c.corrected, basis:"row's own ESRS-only and framework-only fields"}))},
    elements: {label:"Element layer (prototype)", note:"The four pairs computed requirement by requirement.",
      rows:()=>ELEMENT_COMPUTED.map(e=>({pair:e.pair, asserted:e.asserted, computed:e.computed}))},
    sector: {label:"Sector tags", note:"NACE division hints per instrument, with status and source. A tag never excludes.",
      rows:()=>Object.entries(HINTS).map(([k,h])=>({instrument_id:k, instrument:frameworks[k]?frameworks[k].name:k, divisions:h.divs.join(" "), status:h.v, basis:h.src, source:h.url||""}))},
    coverage: {label:"Open coverage questions", note:"Instruments where a second ESRS module is plausible but not yet sourced.",
      rows:()=>Object.entries(COVERAGE_REVIEW).map(([k,q])=>({instrument_id:k, instrument:frameworks[k]?frameworks[k].name:k, open_question:q}))},
    uncertain: {label:"Known uncertainties", note:"Where sources conflict or the answer is not known.",
      rows:()=>Object.entries(UNCERTAIN).map(([k,u])=>({instrument_id:k, instrument:frameworks[k]?frameworks[k].name:k, issue:u.issue, detail:u.detail, sources:(u.sources||[]).map(x=>x[1]).join(" ")}))},
    backlog: {label:"Verification backlog", note:"What is queued for checking against a source, in order of consequence.",
      rows:()=>BACKLOG.map(b=>Object.assign({}, b))}
  };
  return {sets, csv:k=>download(`lattice_${k}.csv`, toCSV(sets[k].rows()))};
})();

(function(){
  // ---------------------------------------------------------- methodology pane
  const pane=$("methPane"), back=$("methBack"); let lastFocus=null;
  function fill(){
    const nVer=Object.keys(VERIFIED).length, nIns=Object.keys(frameworks).length;
    const nMod=Object.entries(SPINES).reduce((n,[k,s])=>n+(k==="esrs"?0:(s.modules||[]).length),0);
    $("methBody").innerHTML =
      `<p class="mlead">Build ${esc(BUILD.version)}, ${esc(BUILD.date)}. ${rows.length} authored comparisons across ${nIns} instruments and ${modules.length} ESRS modules; ${Object.keys(SPINES).length} frameworks with ${nMod} modules of their own; ${nVer} of ${nIns} instruments re-checked against a source. This is a mapping tool, not legal advice.</p>
       <h3>Methods</h3>
       <dl class="mdl">${METHODS.map(m=>`<dt>${esc(m[0])} <span>${esc(m[3])}</span></dt><dd>${esc(m[1])}<em>Applies to: ${esc(m[2])}.</em></dd>`).join("")}</dl>
       <h3>Sources</h3>
       <p class="mtext">Every instrument links to its official text, and every comparison names the provision or mapping it rests on. Bridges for GRI and IFRS S1/S2 follow the published EFRAG interoperability documents; other bridges are reasoned readings of each framework's own structure. The full list, with what each source supports and when it was checked, is in the Sources file below.</p>
       <h3>Data to download</h3>
       <p class="mtext">Each file is built now, from the data this page is showing.</p>
       <ul class="mdown">${Object.entries(GUIDE.sets).map(([k,s])=>`<li><button type="button" class="expbtn" data-k="${k}">${esc(s.label)} (CSV)</button><span>${esc(s.note)}</span></li>`).join("")}
         <li><button type="button" class="expbtn" id="methJson">Full database (JSON)</button><span>All layers in one file.</span></li></ul>`;
    $("methBody").querySelectorAll("button[data-k]").forEach(b=>b.addEventListener("click",()=>GUIDE.csv(b.dataset.k)));
    $("methJson").addEventListener("click",()=>$("expDb").click());
  }
  function openPane(){ lastFocus=document.activeElement; fill(); pane.classList.add("show"); back.classList.add("show"); pane.setAttribute("aria-hidden","false"); $("methClose").focus(); }
  function closePane(){ pane.classList.remove("show"); back.classList.remove("show"); pane.setAttribute("aria-hidden","true"); if(lastFocus&&lastFocus.focus) lastFocus.focus(); }
  $("methBtn").addEventListener("click",openPane); $("methClose").addEventListener("click",closePane); back.addEventListener("click",closePane);

  document.addEventListener("keydown",e=>{ if(e.key==="Escape" && pane.classList.contains("show") && !(($("tourOv")||{}).classList||{contains:()=>false}).contains("show")) closePane(); });
})();
/*TOUR>*/
(function(){
  const KEY="lattice_tour_seen_v1";
  const seen=()=>{ try{ return localStorage.getItem(KEY)==="1"; }catch(e){ return false; } };
  const mark=()=>{ try{ localStorage.setItem(KEY,"1"); }catch(e){} };
  const STEPS=[
    {t:"Start with a country", sel:"#cstrip", at:".ccard", b:"Each card shows where that country stands on transposing the CSRD. Click one to load its laws into the map. Tick “Compare two countries” to put a second beside it."},
    {t:"Describe the reporting entity", sel:"section.profile", at:"#pEmp", b:"Set employees, turnover, listing and sector. Every instrument then says whether it applies, likely applies, applies only if a trigger is met, or is out of scope."},
    {t:"Choose what to compare against", sel:"#spineSel", b:"ESRS is the default. Pick any other framework here, such as GRI, IFRS S1/S2, CDP or the EUDR, and the whole map re-hangs on that framework's own modules."},
    {t:"Read the map", sel:".cols", at:".spine-node:not(.empty)", block:"start", b:"Instruments sit on the left by jurisdiction; the chosen framework's modules sit on the right. Click a module or an instrument to light up its connections. The symbol on each line says whether the instrument is narrower, broader, partly overlapping or the same in scope, and the detail opens underneath."},
    {t:"Narrow it down", sel:"#filterpanel", at:"#f-scope .fchip", b:"Filter by status, scope relation, confidence, level and rail. “Reset filters” brings everything back."},
    {t:"See how frameworks connect to each other", sel:"#websvg", at:".webnode circle", b:"The web sets every framework against every other. Click one to rank the rest against it, then a second to see their modules side by side."},
    {t:"Tables and notes roll up", sel:"#fold-equiv > summary", at:"#fold-equiv > summary h2", b:"Equivalents across countries, the underlying schema, the reading notes and the change log open when you click their heading."},
    {t:"Methods, sources and data", sel:"#methBtn", b:"This button opens a side pane with every method in plain words and every dataset as a CSV download. “Take the tour” beside it replays this walkthrough."}
  ];
  const ov=$("tourOv"), spot=$("tourSpot"), tip=$("tourTip"), ptr=$("tourPtr"), wel=$("tourWelcome");
  let i=-1, tFocus=null;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function place(){
    if(i<0) return;
    const el=document.querySelector(STEPS[i].sel); if(!el) return;
    const r=el.getBoundingClientRect(), vw=innerWidth, vh=innerHeight, pad=8;
    const top=Math.max(8,r.top-pad), left=Math.max(8,r.left-pad), right=Math.min(vw-8,r.right+pad), bottom=Math.min(vh-8,r.bottom+pad);
    Object.assign(spot.style,{top:top+"px",left:left+"px",width:Math.max(0,right-left)+"px",height:Math.max(0,bottom-top)+"px"});
    const tw=Math.min(380,vw-24), th=tip.offsetHeight||190;
    let ty, tx=Math.min(Math.max(12,left),vw-tw-12);
    if(bottom+14+th<=vh-8) ty=bottom+14; else if(top-14-th>=8) ty=top-14-th; else { ty=vh-th-16; tx=vw-tw-16; }
    Object.assign(tip.style,{top:ty+"px",left:tx+"px",width:tw+"px"});
    // the pointer sits on a real control inside the target, so it shows where to click
    const a=STEPS[i].at ? document.querySelector(STEPS[i].at) : null, ar=a ? a.getBoundingClientRect() : null;
    const ok = ar && ar.top>=top && ar.bottom<=bottom+1 && ar.width>0;
    Object.assign(ptr.style, ok ? {top:(ar.top+ar.height/2)+"px", left:(ar.left+Math.min(ar.width/2,60))+"px"}
                                : {top:(top+Math.min(bottom-top,120)/2)+"px", left:(left+Math.min(right-left,260)/2)+"px"});
  }
  function show(n){
    i=n; const s=STEPS[i], el=document.querySelector(s.sel);
    $("tourCount").textContent=`${i+1} of ${STEPS.length}`; $("tourTitle").textContent=s.t; $("tourText").textContent=s.b;
    $("tourBack").disabled = i===0; $("tourNext").textContent = i===STEPS.length-1 ? "Finish" : "Next";
    // jump, do not glide: a long smooth scroll leaves the highlight behind its target
    if(el) el.scrollIntoView({block:s.block||"center", behavior:"auto"});
    if(s.block==="start") scrollBy(0,-70);
    place(); setTimeout(place, 60); setTimeout(place, 400);
    $("tourNext").focus();
  }
  function startTour(){ wel.classList.remove("show"); ov.classList.add("show"); show(0); }
  function endTour(){ i=-1; ov.classList.remove("show"); wel.classList.remove("show"); mark(); scrollTo({top:0, behavior:"auto"}); if(tFocus&&tFocus.focus) tFocus.focus(); }
  function welcome(){ tFocus=document.activeElement; wel.classList.add("show"); $("tourStart").focus(); }
  $("tourStart").addEventListener("click",startTour);
  $("tourSkip").addEventListener("click",endTour); $("tourEnd").addEventListener("click",endTour);
  $("tourNext").addEventListener("click",()=>{ i===STEPS.length-1 ? endTour() : show(i+1); });
  $("tourBack").addEventListener("click",()=>{ if(i>0) show(i-1); });
  $("tourBtn").addEventListener("click",welcome);
  window.addEventListener("resize",place); window.addEventListener("scroll",place,{passive:true});
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape" && (wel.classList.contains("show")||ov.classList.contains("show"))) endTour();
    if(ov.classList.contains("show")){ if(e.key==="ArrowRight") $("tourNext").click(); if(e.key==="ArrowLeft") $("tourBack").click(); }
  });
  // First visit only. Not shown to automated browsers, so test runs are not blocked.
  if(!seen() && !navigator.webdriver) setTimeout(welcome, 500);
})();
/*<TOUR*/
BACKLOG.forEach(b=>{ if(/^instrument structures/.test(b.item)) b.status="done 7 Dec 2026 (V1.2); every new bridge is a reasoned reading"; });
BUILD.version="V1.4";
