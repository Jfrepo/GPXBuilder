const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');const {fixture}=require('./helpers/map-performance-fixture.cjs');let browser;
test.before(async()=>{browser=await chromium.launch({headless:true,...(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{}),args:['--no-sandbox']});});test.after(()=>browser?.close());
test('Google receives animated zoom target before Leaflet transition ends, with unchanged geometry',async t=>{
 const {page:p,errors}=await fixture(browser,t);const result=await p.evaluate(async()=>{const before=buildGpx(state.current),events=[];map.on('zoomanim',()=>events.push(['animation',__mancardoGoogleMap.getZoom()]));map.on('zoomend',()=>events.push(['end',__mancardoGoogleMap.getZoom()]));map.setZoom(14,{animate:true});await new Promise(r=>setTimeout(r,450));return {events,unchanged:before===buildGpx(state.current)}});assert.equal(result.events[0][0],'animation');assert.equal(result.events[0][1],14);assert.equal(result.unchanged,true);assert.deepEqual(errors,[]);
});
test('threshold changes preserve line identity, point visibility and hit targets without render or save work',async t=>{
 const {page:p,errors}=await fixture(browser,t);const result=await p.evaluate(async()=>{const data=dataLayers[0],line=[...data.fs].find(f=>f.getProperty('kind')==='line'),before=buildGpx(state.current),library=JSON.stringify(state.library),rows=[];for(const z of [14,15,13,14,13]){metrics={};map.setZoom(z,{animate:false});await new Promise(requestAnimationFrame);rows.push({z,metrics:{...metrics},lineRetained:data.fs.has(line),points:[...data.fs].filter(f=>f.getProperty('kind')==='point').length,pointers:Object.values(map._layers).filter(l=>l instanceof L.CircleMarker).map(l=>l.getElement()?.style.pointerEvents)});}return {rows,unchanged:before===buildGpx(state.current)&&library===JSON.stringify(state.library)}});for(const a of result.rows){assert.equal(a.metrics.renders||0,0);assert.equal(a.metrics.clones||0,0);assert.equal(a.lineRetained,true);assert.equal(a.points,a.z>=14?100:0);assert.ok(a.pointers.every(x=>a.z>=14?x!=='none':x==='none'));}assert.equal(result.unchanged,true);assert.deepEqual(errors,[]);
});
test('unchanged selected track is not cloned by idle Save polling',async t=>{const {page:p}=await fixture(browser,t,{points:10000});await p.waitForTimeout(1100);const r=await p.evaluate(()=>({clones:metrics.clones||0,label:els.saveBtn.textContent}));assert.equal(r.clones,0);assert.equal(r.label,'Saved');});
test('Google-positioned markers update only from provider draw, while explicit coordinate changes still work',async t=>{const {page:p}=await fixture(browser,t);const r=await p.evaluate(()=>{metrics={};map.fire('viewreset');map.fire('zoom');const redundant=metrics.projections||0;__mancardoGoogleMap.draw();const draws=metrics.projections||0;const marker=Object.values(map._layers).find(l=>l instanceof L.Marker);marker.setLatLng([1.002,2]);return {redundant,draws,explicit:(metrics.projections||0)-draws}});assert.equal(r.redundant,0);assert.equal(r.draws,2);assert.equal(r.explicit,1);});
test('Save state follows notes, rename, geometry edit, undo/redo, save, import and unnamed routes without idle polling',async t=>{
 const {page:p,errors}=await fixture(browser,t);
 const r=await p.evaluate(()=>{
  const checks=[],label=()=>els.saveBtn.textContent,baseline=buildGpx(state.current),id=state.currentId;
  checks.push(['loaded',label()]);saveTrackNote(id,'Synthetic note');checks.push(['note',label()]);els.saveBtn.click();checks.push(['note saved',label()]);
  reverseTrack();checks.push(['reversed',label()]);const reversed=buildGpx(state.current);undo();checks.push(['undo geometry',JSON.stringify(state.current.segments)===JSON.stringify(state.library[0].segments)]);redo();checks.push(['redo geometry',buildGpx(state.current)===reversed]);els.saveBtn.click();checks.push(['geometry saved',label()]);checks.push(['persisted',JSON.stringify(state.current.segments)===JSON.stringify(JSON.parse(localStorage.getItem('switchback_local_tracks_v1'))[0].segments)]);
  const parsed=parseGpxFile(baseline,'Synthetic import.gpx');checks.push(['import count',parsed[0].segments[0].length]);state.library.push(parsed[0]);loadItem(parsed[0].id);checks.push(['import loaded',label()]);
  state.sharedPreview=true;render();checks.push(['preview',label()]);checks.push(['preview disabled',els.saveBtn.disabled]);state.sharedPreview=false;
  startNewRoute();map.fire('click',{latlng:L.latLng(1,2)});map.fire('click',{latlng:L.latLng(1.001,2.001)});checks.push(['unnamed',label()]);els.saveBtn.click();return {checks};
 });
 assert.deepEqual(r.checks,[['loaded','Saved'],['note','Save changes'],['note saved','Saved'],['reversed','Save changes'],['undo geometry',true],['redo geometry',true],['geometry saved','Saved'],['persisted',true],['import count',100],['import loaded','Saved'],['preview','Save'],['preview disabled',true],['unnamed','Save changes']]);
 await p.locator('#nameInput').fill('Synthetic named route');await p.locator('#nameSaveBtn').click();assert.equal(await p.locator('#saveBtn').textContent(),'Saved');
 p.once('dialog',d=>d.accept('Renamed synthetic'));await p.evaluate(()=>renameTrack(state.currentId));assert.equal(await p.locator('#saveBtn').textContent(),'Save changes');await p.locator('#saveBtn').click();assert.equal(await p.locator('#saveBtn').textContent(),'Saved');assert.deepEqual(errors,[]);
});
test('repeated zoom/pan keeps selected point and GPX export intact, including point styling after visibility returns',async t=>{
 const {page:p,errors}=await fixture(browser,t);const r=await p.evaluate(async()=>{map.setZoom(14,{animate:false});selectPoint(0,5);const selected=JSON.stringify(state.selection),gpx=buildGpx(state.current),library=JSON.stringify(state.library),data=dataLayers[0];const features=[...data.fs];const selectedFeature=features.find(f=>f.getProperty('kind')==='point'&&f.getProperty('radius')===8);for(let i=0;i<8;i++){map.setZoom(i%2?14:13,{animate:false});map.panBy([i%2?5:-5,0],{animate:false});await new Promise(requestAnimationFrame);}return {selection:JSON.stringify(state.selection)===selected,export:buildGpx(state.current)===gpx,library:JSON.stringify(state.library)===library,selectedFeature:!!selectedFeature&&data.fs.has(selectedFeature),radius:selectedFeature?.getProperty('radius')}});assert.deepEqual(r,{selection:true,export:true,library:true,selectedFeature:true,radius:8});assert.deepEqual(errors,[]);
});


test('continuous panning coalesces basemap sync without cancelling pending frames or changing GPX',async t=>{
 const {page:p,errors}=await fixture(browser,t);
 const r=await p.evaluate(async()=>{
  const before=buildGpx(state.current);
  const originalCancel=window.cancelAnimationFrame;
  let cancelled=0;
  window.cancelAnimationFrame=function(id){cancelled++;return originalCancel.call(window,id)};
  try{
   // An uninterrupted burst of Leaflet move events should not perpetually postpone Google.
   map.panBy([25,0],{animate:false});
   for(let i=0;i<120;i++)map.fire('move');
   await new Promise(requestAnimationFrame);
   const a=map.getCenter(),b=__mancardoGoogleMap.getCenter();
   return {cancelled,aligned:Math.abs(a.lat-b.lat())<1e-6&&Math.abs(a.lng-b.lng())<1e-6,unchanged:before===buildGpx(state.current)};
  }finally{window.cancelAnimationFrame=originalCancel}
 });
 assert.equal(r.cancelled,0,'map movement must not cancel and reschedule the pending sync frame');
 assert.equal(r.aligned,true);
 assert.equal(r.unchanged,true);
 assert.deepEqual(errors,[]);
});
