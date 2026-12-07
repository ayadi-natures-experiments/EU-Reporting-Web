
// ======================================================================
// V1.3 — THE WEB: framework against framework.
//
// Every axis module records which ESRS modules it bridges to. Two modules
// of different frameworks are linked when those sets overlap, and the link
// is scored by how much they overlap (shared ESRS modules / all ESRS
// modules either one touches). A framework-level score is built from that:
//
//   coverage of X by Y = for each module of X, its best-scoring module in
//                        Y, averaged over all modules of X
//   overlap score      = the mean of the two directions
//
// This is derived, not authored: it travels through ESRS at module level.
// A shared ESRS module shows two requirements sit in the same topic, not
// that they ask the same question. Requirement-level catalogues would
// replace it; the structure here is built to take them.
// ======================================================================
const WEB = (function(){
  const axes = [];
  LEGAL_GROUPS.forEach(g=>g.members.forEach(id=>{ if(SPINES[id] && !axes.includes(id)) axes.push(id); }));
  Object.keys(SPINES).forEach(id=>{ if(!axes.includes(id)) axes.push(id); });
  const groupOf = id => { const g=LEGAL_GROUPS.find(g=>g.members.includes(id)); return g ? g.label.split(" — ")[0] : "Other instruments"; };
  const mods = id => id==="esrs"
    ? modules.map(m=>({id:m.id, code:m.code, name:modName(m), pillar:m.pillar, esrs:[m.id], n:""}))
    : (SPINES[id].modules||[]);
  const jac = (a,b) => { if(!a.length||!b.length) return 0; const s=new Set(a); let i=0; b.forEach(x=>{ if(s.has(x)) i++; }); return i/(a.length+b.length-i); };
  const dir = (X,Y) => { const mx=mods(X), my=mods(Y); if(!mx.length) return 0;
    return mx.reduce((t,x)=>t+my.reduce((best,y)=>Math.max(best,jac(x.esrs||[],y.esrs||[])),0),0)/mx.length; };
  const reach = id => new Set(mods(id).flatMap(m=>m.esrs||[]));
  const pairs = [];
  for(let i=0;i<axes.length;i++) for(let j=i+1;j<axes.length;j++){
    const a=axes[i], b=axes[j], ab=dir(a,b), ba=dir(b,a);
    const ra=reach(a), shared=[...reach(b)].filter(x=>ra.has(x));
    pairs.push({a, b, ab, ba, s:(ab+ba)/2, shared});
  }
  const pair = (a,b) => pairs.find(p=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a));
  const matches = (x, Y) => mods(Y).map(y=>({y, j:jac(x.esrs||[],y.esrs||[]), via:(x.esrs||[]).filter(e=>(y.esrs||[]).includes(e))}))
                                   .filter(o=>o.j>0).sort((p,q)=>q.j-p.j);
  return {axes, groupOf, mods, pairs, pair, matches, reach};
})();

(function(){
  const NS="http://www.w3.org/2000/svg", svgW=$("websvg"), W=1000, H=700, cx=500, cy=350, R=235;
  const st = {sel:null, other:null, min:0.2};
  const pct = v => Math.round(v*100)+"%";
  const lab = id => SPINES[id].label;
  const pos = {};
  WEB.axes.forEach((id,i)=>{ const t=-Math.PI/2 + i*2*Math.PI/WEB.axes.length; pos[id]={x:cx+R*Math.cos(t), y:cy+R*Math.sin(t), t}; });
  const el = (n,a,txt)=>{ const e=document.createElementNS(NS,n); Object.entries(a||{}).forEach(([k,v])=>e.setAttribute(k,v)); if(txt!=null) e.textContent=txt; return e; };

  function draw(){
    svgW.innerHTML="";
    const ink=cssVar("--ink"), hi=cssVar("--j-eu"), muted=cssVar("--muted"), surface=cssVar("--surface");
    // arcs marking each legal-form group, alternating so the boundaries read
    let gi=0, start=0;
    const n=WEB.axes.length, step=2*Math.PI/n;
    while(start<n){
      let end=start; const g=WEB.groupOf(WEB.axes[start]);
      while(end+1<n && WEB.groupOf(WEB.axes[end+1])===g) end++;
      const t0=-Math.PI/2+(start-0.38)*step, t1=-Math.PI/2+(end+0.38)*step, r=R+13;
      const a=el("path",{d:`M ${cx+r*Math.cos(t0)} ${cy+r*Math.sin(t0)} A ${r} ${r} 0 ${(t1-t0)>Math.PI?1:0} 1 ${cx+r*Math.cos(t1)} ${cy+r*Math.sin(t1)}`,
        fill:"none", stroke: gi%2?muted:ink, "stroke-width":2.5, "stroke-linecap":"round"});
      a.appendChild(el("title",null,g)); svgW.appendChild(a);
      gi++; start=end+1;
    }
    const shown = WEB.pairs.filter(p=>p.s>=st.min).sort((p,q)=>p.s-q.s);
    shown.forEach(p=>{
      const A=pos[p.a], B=pos[p.b], on = st.sel && (p.a===st.sel||p.b===st.sel);
      const k=0.22, qx=cx+(((A.x+B.x)/2)-cx)*k, qy=cy+(((A.y+B.y)/2)-cy)*k;
      const path=el("path",{d:`M ${A.x} ${A.y} Q ${qx} ${qy} ${B.x} ${B.y}`, fill:"none",
        stroke: on?hi:ink, "stroke-width":(0.4+6.5*p.s*p.s).toFixed(2),
        "stroke-opacity": st.sel ? (on?0.25+0.6*p.s:0.03) : (0.05+0.5*p.s*p.s).toFixed(3), "stroke-linecap":"round"});
      path.dataset.pair=p.a+"|"+p.b;
      path.appendChild(el("title",null,`${lab(p.a)} and ${lab(p.b)}: topic overlap ${pct(p.s)}`));
      if(on){ path.style.cursor="pointer"; path.setAttribute("pointer-events","stroke");
        path.addEventListener("click",()=>{ st.other = p.a===st.sel?p.b:p.a; render(); }); }
      svgW.appendChild(path);
    });
    WEB.axes.forEach(id=>{
      const P=pos[id], nm=WEB.mods(id).length, r=5+Math.sqrt(nm)*1.9;
      const linked = st.sel && id!==st.sel && (WEB.pair(st.sel,id).s>=st.min);
      const dim = st.sel && id!==st.sel && !linked;
      const g=el("g",{class:"webnode", tabindex:0, role:"button", "aria-label":`${lab(id)}, ${nm} modules, ${WEB.groupOf(id)}`, opacity:dim?0.3:1});
      g.style.cursor="pointer";
      g.appendChild(el("circle",{cx:P.x, cy:P.y, r, fill: id===st.sel?hi:(id===st.other?surface:ink), stroke: id===st.other?hi:surface, "stroke-width": id===st.other?3:1.5}));
      const right=Math.cos(P.t)>0.02, left=Math.cos(P.t)<-0.02, lx=cx+(R+26)*Math.cos(P.t), ly=cy+(R+26+10*Math.abs(Math.sin(P.t))+((right||left)?0:16))*Math.sin(P.t);
      const t=el("text",{x:lx, y:ly, "text-anchor": right?"start":left?"end":"middle", "dominant-baseline":"middle",
        "font-size":12, "font-family":"-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif",
        "font-weight": id===st.sel?700:400, fill:cssVar("--text")}, lab(id).replace(/ obligations| requirements| reporting duties| provisions| ESG disclosures| ESG and climate duties/,""));
      g.appendChild(t); g.appendChild(el("title",null,`${lab(id)} — ${nm} modules — ${WEB.groupOf(id)}`));
      const pick=()=>{ if(st.sel===id){ st.sel=null; st.other=null; } else if(st.sel && st.other!==id && false){} else { st.sel=id; st.other=null; } render(); };
      g.addEventListener("click",pick);
      g.addEventListener("keydown",e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); pick(); } });
      svgW.appendChild(g);
    });
  }

  function panel(){
    const p=$("webpanel");
    if(!st.sel){
      const top=[...WEB.pairs].sort((a,b)=>b.s-a.s).slice(0,10);
      p.innerHTML=`<div class="webh">Strongest topic overlaps</div>
        <table class="webt"><thead><tr><th>Pair</th><th>Topic overlap</th></tr></thead><tbody>${top.map(x=>
          `<tr><td><button type="button" class="weblink" data-a="${x.a}" data-b="${x.b}">${esc(lab(x.a))} · ${esc(lab(x.b))}</button></td><td class="num">${pct(x.s)}</td></tr>`).join("")}</tbody></table>
        <p class="webnote">Select a framework in the web to rank every other framework against it.</p>`;
      p.querySelectorAll(".weblink").forEach(b=>b.addEventListener("click",()=>{ st.sel=b.dataset.a; st.other=b.dataset.b; render(); }));
      return;
    }
    const X=st.sel, list=WEB.axes.filter(id=>id!==X).map(id=>{ const pr=WEB.pair(X,id); return {id, s:pr.s, xy: pr.a===X?pr.ab:pr.ba, yx: pr.a===X?pr.ba:pr.ab, shared:pr.shared}; }).sort((a,b)=>b.s-a.s);
    const nm=WEB.mods(X).length, rc=[...WEB.reach(X)].map(e=>modOf(e).code);
    p.innerHTML=`<div class="webh">${esc(lab(X))}</div>
      <div class="webmeta">${esc(WEB.groupOf(X))} · ${nm} modules · reaches ESRS ${rc.join(", ")||"—"}</div>
      <div class="webact"><button type="button" class="expbtn" id="webAxis">Use as the axis in the lattice</button> <button type="button" class="expbtn" id="webClear">Clear</button></div>
      <div class="tbl-scroll webscroll"><table class="webt"><thead><tr><th>Compared with</th><th title="Mean of the two directions">Topic overlap</th><th title="Share of this framework's modules that find a counterpart there, weighted by fit">Of this one</th><th title="Share of the other framework's modules that find a counterpart here, weighted by fit">Of the other</th><th>Shared ESRS modules</th></tr></thead><tbody>${list.map(r=>
        `<tr class="${r.id===st.other?"on":""}${r.s<st.min?" weak":""}"><td><button type="button" class="weblink" data-b="${r.id}">${esc(lab(r.id))}</button></td>
          <td class="num"><span class="webbar"><i style="width:${Math.round(r.s*100)}%"></i></span>${pct(r.s)}</td><td class="num">${pct(r.xy)}</td><td class="num">${pct(r.yx)}</td>
          <td class="mono">${r.shared.map(e=>modOf(e).code).join(" ")||"none"}</td></tr>`).join("")}</tbody></table></div>`;
    p.querySelectorAll(".weblink").forEach(b=>b.addEventListener("click",()=>{ st.other=b.dataset.b; render(); $("webpair").scrollIntoView({behavior:"smooth",block:"nearest"}); }));
    $("webClear").addEventListener("click",()=>{ st.sel=null; st.other=null; render(); });
    $("webAxis").addEventListener("click",()=>{ $("spineSel").value=X; $("spineSel").dispatchEvent(new Event("change")); $("diagram-wrap").scrollIntoView({behavior:"smooth",block:"start"}); });
  }

  function pairView(){
    const box=$("webpair");
    if(!st.sel||!st.other){ box.innerHTML=""; box.classList.remove("show"); return; }
    const X=st.sel, Y=st.other, pr=WEB.pair(X,Y), xy=pr.a===X?pr.ab:pr.ba, yx=pr.a===X?pr.ba:pr.ab;
    const side=(A,B)=>WEB.mods(A).map(x=>{
      const ms=WEB.matches(x,B);
      const cell = ms.length
        ? ms.slice(0,6).map(o=>`<span class="webchip" title="${esc(o.y.name)} — shares ESRS ${o.via.map(e=>modOf(e).code).join(", ")} — topic match ${pct(o.j)}"><b>${esc(o.y.code)}</b> ${esc(o.y.name.length>42?o.y.name.slice(0,40)+"…":o.y.name)} <em>${pct(o.j)}</em></span>`).join("")
          + (ms.length>6?`<span class="webmore">+${ms.length-6} more</span>`:"")
        : `<span class="webnone">${(x.esrs||[]).length?"no counterpart in "+esc(lab(B)):"no ESRS bridge, so nothing can link to it"}</span>`;
      const note = x.n ? `<div class="webnote2">${esc(x.n.length>190?x.n.slice(0,188)+"…":x.n)}</div>` : "";
      return `<tr><td><b class="mono">${esc(x.code)}</b>${x.code===x.name?"":" "+esc(x.name)}${note}</td><td class="mono">${(x.esrs||[]).map(e=>modOf(e).code).join(" ")||"—"}</td><td>${cell}</td></tr>`;
    }).join("");
    const tbl=(A,B)=>`<div class="tbl-scroll"><table class="webt webwide"><thead><tr><th style="width:36%">${esc(lab(A))} module</th><th style="width:12%">Bridges via ESRS</th><th>Modules of ${esc(lab(B))} in the same ESRS topics, closest first</th></tr></thead><tbody>${side(A,B)}</tbody></table></div>`;
    box.classList.add("show");
    box.innerHTML=`<div class="webh">${esc(lab(X))} against ${esc(lab(Y))}</div>
      <div class="webmeta">Topic overlap ${pct(pr.s)}. ${pct(xy)} of ${esc(lab(X))} finds a counterpart in ${esc(lab(Y))}; ${pct(yx)} the other way. Shared ESRS modules: ${pr.shared.map(e=>modOf(e).code).join(", ")||"none"}.</div>
      ${tbl(X,Y)}<div style="height:14px"></div>${tbl(Y,X)}`;
  }

  function render(){ draw(); panel(); pairView(); }
  $("webMin").addEventListener("input",e=>{ st.min=+e.target.value/100; $("webMinVal").textContent=e.target.value+"%"; render(); });
  $("webCsv").addEventListener("click",()=>{
    const out=WEB.pairs.map(p=>({framework_a:lab(p.a), framework_b:lab(p.b), topic_overlap:p.s.toFixed(3), a_covered_by_b:p.ab.toFixed(3), b_covered_by_a:p.ba.toFixed(3),
      shared_esrs_modules:p.shared.map(e=>modOf(e).code).join(" "), basis:"derived through ESRS at module level"}));
    download("lattice_web_framework_x_framework.csv", toCSV(out));
  });
  render();
})();
BUILD.version="V1.3";
