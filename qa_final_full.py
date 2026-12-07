import asyncio, json, os, sys
PAGE='file://'+os.path.abspath(sys.argv[1] if len(sys.argv)>1 else 'index.html')
from playwright.async_api import async_playwright

RENDER="""() => {
  var wrap=document.getElementById('diagram-wrap').getBoundingClientRect();
  var els=[].slice.call(document.querySelectorAll('.fw-node,.spine-node'));
  var cards=els.map(function(e){return e.getBoundingClientRect();});
  var g=[].slice.call(document.querySelectorAll('svg#lines g'));
  var lines=[].slice.call(document.querySelectorAll('svg#lines path')).filter(function(p){return +p.getAttribute('stroke-opacity')>0.5;}).length;
  var it=g.map(function(x){var m=x.getAttribute('transform').match(/translate\\(([-\\d.]+),([-\\d.]+)\\)/);
    return {x:+m[1],y:+m[2],w:+x.querySelector('rect').getAttribute('width')};});
  var coll=0,ov=0,off=0;
  for(var i=0;i<it.length;i++)for(var j=i+1;j<it.length;j++){var a=it[i],b=it[j];
    if(Math.abs(a.x-b.x)<(a.w+b.w)/2&&Math.abs(a.y-b.y)<19)coll++;}
  it.forEach(function(a){var bl=wrap.left+a.x-a.w/2,br=wrap.left+a.x+a.w/2,by=wrap.top+a.y;
    cards.forEach(function(cd){if(by>cd.top-9&&by<cd.bottom+9)ov=Math.max(ov,Math.max(0,Math.min(br,cd.right)-Math.max(bl,cd.left)));});
    if(bl<-1||br>wrap.width+1)off++;});
  var co=0; els.forEach(function(el){if(el.scrollWidth>el.clientWidth+1)co++;});
  var untag=0;
  if(state.selEsrs&&state.bridgeMode==='cards'&&derivedSpine()){
    conns().filter(function(c){return c.sm===state.selEsrs&&connVisible(c);}).forEach(function(c){
      var el=document.querySelector('.fw-node[data-fw="'+c.fw+'"]');
      if(!el||!el.querySelector('.route-tags')) untag++;});}
  return {mismatch:Math.abs(g.length-lines),
    scopeCard:[].slice.call(document.querySelectorAll('.rtag')).filter(function(t){return /⊆|⊇|≈|=/.test(t.textContent);}).length,
    coll:coll, ov:Math.round(ov), off:off, cardOverflow:co, untag:untag};}"""

DATA="""() => {
  var out={};
  // structural
  var bad=0; rows.forEach(function(r){ if(!modules.find(m=>m.id===r.esrs)||!frameworks[r.fw]) bad++; });
  var req=['threshold','reason','submitted','rel','scopeRel','scopeConf','shared','esrsOnly','fwOnly','scopeCiteLabel'];
  var incomplete=rows.filter(function(r){return req.some(function(k){return !r[k];});}).length;
  var dup=rows.length-new Set(rows.map(function(r){return r.esrs+'|'+r.fw;})).size;
  var orphan=Object.keys(frameworks).filter(function(k){return !rows.some(function(r){return r.fw===k;});}).length;
  // bridge
  var bridgeBad=0, bridgeNoBasis=0, n=0;
  Object.entries(SPINES).forEach(function(p){ if(p[0]==='esrs') return;
    (p[1].modules||[]).forEach(function(m){ n++;
      (m.esrs||[]).forEach(function(e){ if(!modules.find(x=>x.id===e)) bridgeBad++; });
      if(!m.n) bridgeNoBasis++; });});
  // nace
  var naceBad=Object.entries(fwMeta).filter(function(p){var a=p[1].app;
    return a.hint&&a.hint.some(function(d){return !NACE_DIV.find(function(x){return x[0]===d;});});}).length;
  var falseEx=0;
  NACE_DIV.forEach(function(x){ state.profile={emp:"e6",turn:"t5",list:"private",nace:x[1],div:x[0]};
    Object.keys(frameworks).forEach(function(k){var r=evalApp(k),a=fwMeta[k].app;
      if(a.tr&&!a.nStrict&&r.s==='out'&&/Sector test/.test(r.why)) falseEx++;});});
  state.profile={emp:"",turn:"",list:"",nace:"",div:""};
  // derivation back-test
  state.spine='esrs'; CONNKEY=null; var ok=0, ko=0;
  conns().forEach(function(c){var lr=lineRel(c); if(lr&&lr.r===c.parts[0].r.scopeRel) ok++; else ko++;});
  // vintage
  var s1=rows.filter(function(r){return r.vintage==='set1';});
  out={badRefs:bad, incompleteRows:incomplete, duplicateRows:dup, orphanInstruments:orphan,
    bridgeBadTargets:bridgeBad, bridgeWithoutBasis:bridgeNoBasis, bridgeModules:n,
    naceBadDivisions:naceBad, naceFalseExclusions:falseEx,
    backtestOk:ok, backtestBad:ko,
    set1Rows:s1.length, set1WithDrRef:s1.filter(hasDrRef).length,
    rows:rows.length, instruments:Object.keys(frameworks).length, axes:Object.keys(SPINES).length};
  return out;}"""

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); errs=[]
        pg=await b.new_page(viewport={'width':1600,'height':1200}); pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(PAGE); await pg.wait_for_timeout(500)
        print('DATA:', json.dumps(await pg.evaluate(DATA), indent=1))
        axes=await pg.eval_on_selector_all('#spineSel option','e=>e.map(o=>o.value)')
        worst={'mismatch':0,'scopeCard':0,'coll':0,'ov':0,'off':0,'cardOverflow':0,'untag':0}; n=0
        for ax in axes:
            await pg.select_option('#spineSel',ax); await pg.wait_for_timeout(80)
            mods=await pg.eval_on_selector_all('.spine-node:not(.empty)','e=>e.map(x=>x.dataset.esrs)')
            for mid in mods[:6]:
                await pg.locator(f'.spine-node[data-esrs="{mid}"]').click(); await pg.wait_for_timeout(22); n+=1
                r=await pg.evaluate(RENDER)
                for k in worst: worst[k]=max(worst[k],r[k])
            fws=await pg.eval_on_selector_all('.fw-node','e=>e.map(x=>x.dataset.fw)')
            for f in fws[:6]:
                loc=pg.locator(f'.fw-node[data-fw="{f}"]')
                if await loc.count()==0: continue
                await loc.first.click(); await pg.wait_for_timeout(22); n+=1
                r=await pg.evaluate(RENDER)
                for k in worst: worst[k]=max(worst[k],r[k])
        print('RENDER worst across', n, 'states:', json.dumps(worst))
        # both bridge modes
        await pg.locator('#f-bridge .fchip', has_text='On the lines').click(); await pg.wait_for_timeout(200)
        await pg.select_option('#spineSel','oecd'); await pg.wait_for_timeout(150)
        await pg.locator('.spine-node:not(.empty)').first.click(); await pg.wait_for_timeout(150)
        print('line mode:', json.dumps(await pg.evaluate(RENDER)))
        print('JS errors:', errs)
        pm=await b.new_page(viewport={'width':390,'height':844}); await pm.goto(PAGE); await pm.wait_for_timeout(350)
        print('mobile scrollWidth:', await pm.evaluate('document.documentElement.scrollWidth'))
        await b.close()
asyncio.run(main())
