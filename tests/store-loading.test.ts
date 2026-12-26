import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function rig() {
 const elements = new Map<string,any>();
 const element=(id:string)=>{ if(!elements.has(id))elements.set(id,{style:{},attributes:{},textContent:'',classes:new Set<string>(),classList:{contains:()=>true,add(c:string){elements.get(id).classes.add(c)},remove(c:string){elements.get(id).classes.delete(c)}},setAttribute(k:string,v:string){this.attributes[k]=v},removeAttribute(k:string){delete this.attributes[k]}});return elements.get(id)};
 const paint={fillStyle:'',fillRect(){}};
 element('store-loading-fill').getContext=()=>paint;
 const window:any={addEventListener(){}};let tick:Function=()=>{};
 const document={getElementById:element,currentScript:{src:'https://example.test/store/loading-screen.js'},querySelectorAll:()=>[{src:'https://example.test/store/main.js'}]};
 const context={window,document,URL,Set,Number,Math,performance:{getEntriesByType:()=>[]},PerformanceObserver:class{observe(){}disconnect(){}},MutationObserver:class{observe(){}},setTimeout:(fn:Function)=>{tick=fn;return 1},clearTimeout:()=>{}};
 runInNewContext(readFileSync(new URL('../public/loading-screen.js',import.meta.url),'utf8'),context);
 return {ui:window.halcyonLoading,element,next:()=>tick()};
}
test('loading reports actual monotonic work, preserves early downloads, resets after completion',()=>{
 const r=rig();r.ui.update(18);r.ui.reset();assert.equal(r.element('store-loading-fill').style.width,'18%');
 r.ui.update(45,'Stocking shelves');r.ui.update(25);assert.equal(r.element('store-loading-progress').attributes['aria-valuenow'],'45');
 assert.equal(r.element('store-loading-status').textContent,'Stocking shelves');r.ui.update(100);r.ui.reset();assert.equal(r.element('store-loading-fill').style.width,'0%');
 r.ui.update(70);r.ui.reset();assert.equal(r.element('store-loading-fill').style.width,'0%','a retried build starts new work');
 assert.equal(r.element('store-loading-label').textContent,'LOADING');
 assert.equal(r.element('store-loading-percent').textContent,'0%');
});
test('failed graphics stay visible even if background work completes',()=>{
 const r=rig();r.ui.fail();r.ui.update(100,'Done');assert.equal(r.element('store-loading-retry').hidden,false,'there is a way out');assert.equal(r.element('store-loading-label').attributes.role,'alert');assert.match(r.element('store-loading-label').textContent,/Unable/);
});
test('a question has two answers and no meter; the next load starts clean',()=>{
 const r=rig();let said='';r.ui.fail('Stay or go?',{label:'GO',run:()=>{said='go'}},{label:'STAY',run:()=>{said='stay'}});
 const stay=r.element('store-loading-stay');assert.equal(stay.hidden,false);assert.equal(stay.textContent,'STAY');stay.onclick();assert.equal(said,'stay');
 r.element('store-loading-retry').onclick();assert.equal(said,'go');assert.ok(r.element('boot-overlay').classes.has('asking'));
 r.ui.reset();assert.equal(stay.hidden,true);assert.ok(!r.element('boot-overlay').classes.has('asking'));
 r.ui.fail('Dead end');assert.equal(stay.hidden,true,'a dead end keeps its single way out');
});
test('slideshow waits for image load, uses subpath-safe assets and changes tips',()=>{
 const r=rig();r.next();const back=r.element('store-loading-view-b');assert.equal(back.src,'https://example.test/store/loading/store-shelves.webp');assert.notEqual(back.style.opacity,'1');back.onload();assert.equal(back.style.opacity,'1');assert.match(r.element('store-loading-tip').textContent,/self-host/);
});
