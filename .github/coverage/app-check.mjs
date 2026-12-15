import A from 'node:assert/strict';import fs from 'node:fs';import {test,after} from 'node:test';
const html=fs.readFileSync('index.html','utf8');let seq=0;
async function boot(storage=new Map(),{search='',pixelRatio=1}={}){
 let approve=true, resize;
 const events=new Map(),downloads=[],draw=[];
 const doc={activeElement:{tagName:'BODY'}};
 const ctx=new Proxy({createRadialGradient:()=>({addColorStop(...args){draw.push(['gradientStop',...args]);}})},{get(t,k){return t[k]??((...a)=>draw.push([k,...a]));}});
 function node(tag){
  const attributes={}, classes=new Set();
  return {tagName:tag.toUpperCase(),dataset:{},style:{},children:[],value:'',setAttribute(k,v){attributes[k]=v},getAttribute:k=>attributes[k],classList:{toggle(k,b){classes[b?'add':'delete'](k)},contains:k=>classes.has(k)},
   append(...els){this.children.push(...els)},replaceChildren(){this.children=[]},focus(){doc.activeElement=this},click(){if(!this.disabled)this.onclick?.();if(this.download)downloads.push([this.download,this.href]);},remove(){},
   getContext:()=>ctx,getBoundingClientRect:()=>({width:900,height:700,left:0,top:0}),setPointerCapture(){}};
 }
 const ids=new Map([...html.matchAll(/<([\w-]+)[^>]*\bid="([^"]+)"/g)].map(([,type,id])=>[id,node(type)]));
 const all=(k)=>[...html.matchAll(new RegExp('data-'+k+'="([^"]+)"','g'))].map(([,v])=>{const e=node('button');e.dataset[k]=v;return e});
 const data={add:all('add'),view:all('view')},walk=e=>[e,...e.children.flatMap(walk)];
 Object.assign(doc,{getElementById:id=>ids.get(id),createElement:node,body:node('body'),addEventListener:(k,f)=>events.set(k,f),querySelectorAll(q){
  const key=q.match(/data-([\w-]+)/)?.[1];return data[key]??[...ids.values()].flatMap(walk).filter(x=>Object.hasOwn(x.dataset,key));}});
 Object.assign(globalThis,{document:doc,location:{search},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},ResizeObserver:class{constructor(f){resize=f}observe(){}},devicePixelRatio:pixelRatio,confirm:()=>approve});
 await import('./stage/src/app.js?fixture='+(++seq));resize();
 return {e:id=>ids.get(id),controls:k=>doc.querySelectorAll('[data-'+k+']'),key(k,extra={}){events.get('keydown')({key:k,preventDefault(){},...extra})},storage,draw,downloads,setConfirm(v){approve=v}};
}
test('edit, transform and undo/redo persist actual scene and reset regenerates starter',async()=>{
 const u=await boot(),{e}=u,count=()=>Number(e('object-count').textContent),n=count();
 u.controls('add')[0].click();A.equal(count(),n+1);
 e('name').value='Fixture shape';e('name').onchange();
 const tx=u.controls('prop').find(x=>x.dataset.prop==='position');tx.value='2';tx.onchange();
 e('visible').checked=false;e('visible').onchange();
 let saved=()=>JSON.parse(u.storage.get('kata-formyard-v1')).objects.at(-1);
 A.deepEqual([saved().name,saved().position[0],saved().hidden],['Fixture shape',2,true]);
 e('undo').click();A.equal(Boolean(saved().hidden),false);e('redo').click();A.equal(saved().hidden,true);
 e('duplicate').click();A.equal(count(),n+2);e('delete').click();A.equal(count(),n+1);
 u.setConfirm(false);e('new').click();A.equal(count(),n+1);u.setConfirm(true);e('new').click();A.equal(count(),0);e('starter').click();A.equal(count(),n);
});
test('viewport view modes and pointer drag delegate to actual rasterizer; malformed input is rejected',async()=>{
 const u=await boot(),{e}=u,v=e('viewport');A.ok(u.draw.some(x=>x[0]==='fillRect'));
 u.controls('view').find(x=>x.dataset.view==='top').click();A.match(e('view-label').textContent,/top/i);
 e('wire').click();A.equal(e('wire').getAttribute('aria-pressed'),'true');e('solid').click();A.equal(e('wire').getAttribute('aria-pressed'),'false');
 const p={button:0,pointerId:1,clientX:250,clientY:300};v.onpointerdown(p);v.onpointermove({...p,clientX:300});v.onpointerup({...p,clientX:300});v.onwheel({deltaY:-120,preventDefault(){}});e('fit').click();
 A.ok(u.draw.some(x=>x[0]==='lineTo'));e('file').files=[{size:4,text:async()=>'{bad'}];await e('file').onchange();A.match(e('status').textContent,/Could not open/);
});
test('exports visible geometry and saves a loadable document; shortcut undo and import recover a saved scene',async()=>{
 const u=await boot(),{e}=u;u.controls('add')[1].click();
 e('name').value='';e('name').onchange();A.equal(e('name').value,'Untitled shape');
 e('color').value='#123456';e('color').onchange();e('palette').children[0].click();
 const scale=u.controls('prop').find(x=>x.dataset.prop==='scale');scale.value='2';scale.onchange();
 e('reset-transform').click();A.equal(Number(scale.value),1);
 u.key('z',{ctrlKey:true});A.equal(Number(scale.value),2);u.key('z',{ctrlKey:true,shiftKey:true});A.equal(Number(scale.value),1);
 u.key('s',{metaKey:true});e('export').click();
 const {resolveObjectURL}=await import('node:buffer');const json=await resolveObjectURL(u.downloads[0][1]).text(),obj=await resolveObjectURL(u.downloads[1][1]).text();
 A.equal(u.downloads[0][0],'my-scene.formyard');A.match(obj,/^v /m);
 const previous=Number(e('object-count').textContent);u.key('Delete');A.equal(Number(e('object-count').textContent),previous-1);
 e('file').files=[{size:json.length,text:async()=>json}];await e('file').onchange();A.equal(e('status').textContent,'Project opened.');A.equal(Number(e('object-count').textContent),previous);
 const reopened=await boot(u.storage);A.equal(Number(reopened.e('object-count').textContent),previous);
});
test('oversized or canceled imports do not replace edits, and inspector input keeps keyboard focus',async()=>{
 const u=await boot(),{e}=u;u.controls('add')[0].click();
 const name=e('name');name.value='Keep my mesh';name.onchange();
 const save=()=>u.storage.get('kata-formyard-v1');const original=save();
 const count=Number(e('object-count').textContent);
 name.focus();u.key('Delete');A.equal(Number(e('object-count').textContent),count);
 const position=u.controls('prop').find(x=>x.dataset.prop==='position');
 const prior=position.value;position.value='';position.onchange();A.equal(position.value,prior);
 e('file').files=[];await e('file').onchange();A.equal(save(),original);
 e('file').files=[{size:1024*1024+1,text:async()=>A.fail('oversized file must not be read')}];
 await e('file').onchange();A.match(e('status').textContent,/must be under 1 MB/);A.equal(save(),original);
 u.setConfirm(false);
 const empty=JSON.stringify({format:'kata-formyard',version:1,name:'An empty workspace',objects:[]});
 e('file').files=[{size:empty.length,text:async()=>empty}];await e('file').onchange();
 A.equal(save(),original);A.equal(Number(e('object-count').textContent),count);
});
test('viewport ignores unrelated pointer buttons and cancels panning on pointer cancel',async()=>{
 const u=await boot(),v=u.e('viewport');
 const p={button:1,pointerId:3,clientX:220,clientY:250};
 const before=u.draw.length;v.onpointerdown(p);v.onpointermove({...p,clientX:340});A.equal(u.draw.length,before);
 v.onpointerdown({...p,button:2});v.onpointermove({...p,button:2,clientX:300,clientY:350});
 A.ok(u.draw.length>before);
 v.onpointercancel();const canceled=u.draw.length;v.onpointermove({...p,button:2,clientX:400});
 A.equal(u.draw.length,canceled);
});
test('a full project rejects add and duplicate without changing the saved document',async()=>{
 const original=JSON.stringify({format:'kata-formyard',version:1,name:'Full workspace',objects:Array.from({length:40},(_,i)=>({
  type:'cube',id:'cube'+i,name:'Cube '+i,color:'#afaeba',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],hidden:false
 }))});
 const u=await boot(new Map([['kata-formyard-v1',original]])),{e}=u;
 A.equal(e('object-count').textContent,'40');
 u.controls('add')[0].click();
 A.match(e('status').textContent,/up to 40 objects/);
 e('duplicate').click();
 A.equal(e('status').textContent,'Maximum 40 shapes.');
 A.equal(e('object-count').textContent,'40');
 A.equal(u.storage.get('kata-formyard-v1'),original);
});
test('empty projects retain empty selection through undo and redo',async()=>{
 const empty=JSON.stringify({format:'kata-formyard',version:1,name:'Empty workbench',objects:[]});
 const u=await boot(new Map([['kata-formyard-v1',empty]])),{e}=u;
 A.equal(e('duplicate').disabled,true);
 A.equal(e('undo').disabled,true);
 A.equal(e('redo').disabled,true);
 u.key('z',{ctrlKey:true});u.key('z',{ctrlKey:true,shiftKey:true});
 u.key('Delete');
 A.equal(e('object-count').textContent,'00');
 u.controls('add')[0].click();
 A.equal(e('duplicate').disabled,false);
 e('undo').click();
 A.equal(e('duplicate').disabled,true);
 A.equal(e('object-count').textContent,'00');
 e('redo').click();
 A.equal(e('duplicate').disabled,false);
 A.equal(e('object-count').textContent,'01');
 e('delete').click();
 e('undo').click();
 A.equal(e('object-count').textContent,'01');
 e('redo').click();
 A.equal(e('object-count').textContent,'00');
 A.equal(e('empty-selection').hidden,false);
});
test('cancelling starter reset preserves an edited project',async()=>{
 const u=await boot(),{e}=u;
 u.controls('add')[0].click();
 const previous=u.storage.get('kata-formyard-v1');
 u.setConfirm(false);
 e('starter').click();
 A.equal(e('object-count').textContent,'06');
 A.equal(u.storage.get('kata-formyard-v1'),previous);
});
test('isolated browser test mode ignores and preserves saved drafts',async()=>{
 const data=new Map([['kata-formyard-v1','{"format":"kata-formyard","version":1,"name":"Saved empty workspace","objects":[]}']]);
 const original=data.get('kata-formyard-v1');
 const u=await boot(data,{search:'?test',pixelRatio:0});
 A.equal(u.e('object-count').textContent,'05');
 A.ok(u.draw.some(call=>call[0]==='setTransform'&&call[1]===1));
 u.controls('add')[0].click();
 A.equal(u.e('object-count').textContent,'06');
 A.equal(data.get('kata-formyard-v1'),original);
});
test('picking selects geometry, not empty canvas or a canceled pointer',async()=>{
 const base={type:'cube',color:'#afaeba',position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],hidden:false};
 const doc={format:'kata-formyard',version:1,name:'Picking',objects:[{...base,id:'elsewhere',name:'Offset cube',position:[4,0,0]},{...base,id:'center',name:'Centered cube'}]};
 const u=await boot(new Map([['kata-formyard-v1',JSON.stringify(doc)]]));
 const v=u.e('viewport'),p={button:0,pointerId:1,clientX:450,clientY:350};
 A.equal(u.e('name').value,'Offset cube');
 const blank={...p,clientX:12,clientY:12};
 v.onpointerdown(blank);v.onpointerup(blank);
 A.equal(u.e('name').value,'Offset cube');
 v.onpointerdown(p);v.onpointercancel();v.onpointerup(p);
 A.equal(u.e('name').value,'Offset cube');
 v.onpointerdown(p);v.onpointerup(p);
 A.equal(u.e('name').value,'Centered cube');
 u.draw.length=0;
 u.key('f');
 const viaKey=u.draw.slice();
 A.ok(viaKey.some(([op])=>op==='lineTo'));
 u.draw.length=0;
 u.e('fit').click();
 A.deepEqual(u.draw,viaKey);
});
test('viewport options control background gradient and grid rendering',async()=>{
 const u=await boot();
 const {Viewport}=await import('./stage/src/core.js');
 const viewport=new Viewport(u.e('viewport'),{light:'#112233',dark:'#445566',grid:false});
 viewport.resize();u.draw.length=0;
 viewport.render([]);
 A.deepEqual(u.draw.filter(([op])=>op==='gradientStop'),[['gradientStop',0,'#112233'],['gradientStop',1,'#445566']]);
 A.equal(u.draw.filter(([op])=>op==='lineTo').length,3,'only the orientation axes draw');
});
after(()=>fs.writeFileSync('stage/ui.json',JSON.stringify(globalThis.__coverage__??{})));
