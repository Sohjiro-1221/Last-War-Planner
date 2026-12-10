import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source=fs.readFileSync(new URL('../dist/app.js',import.meta.url),'utf8');
const persistence=source.slice(source.indexOf('let forecast=null'),source.indexOf('const today='));
const storage=new Map();
function openPage(settings, localStorage){
 const elements=new Map(),button={dataset:{}},pageBuild={dataset:{buildLabel:"Finish & Build My Timeline"}},next={dataset:{buildLabel:"Next: Timeline"}};
 const context=vm.createContext({
  localStorage:localStorage||{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  config:()=>settings,render:()=>vm.runInContext('forecast',context),
  button,pageBuild,next,validation:{},results:{hidden:true},
  document:{querySelectorAll:()=>[button,pageBuild,next],getElementById(id){if(!elements.has(id))elements.set(id,{});return elements.get(id);}},
 });
 vm.runInContext(persistence,context);
 return context;
}
const settings={asOf:'2026-12-02',silver:5000};
const plan={rows:[{date:'2026-12-02',type:'shop'}],end:{silver:5000}};
let page=openPage(settings);
assert(vm.runInContext('saveTimeline('+JSON.stringify(JSON.stringify(settings))+','+JSON.stringify(plan)+')',page));
page=openPage(settings);
vm.runInContext('restoreTimeline()',page);
assert.equal(page.validation.textContent,'Saved timeline restored.');
assert.equal(vm.runInContext('forecast.end.silver',page),5000);
assert.equal(page.button.textContent,'Rebuild timeline');
assert.equal(page.pageBuild.textContent,'Finish & Build My Timeline');
assert.equal(page.next.textContent,'Next: Timeline');
page=openPage({...settings,silver:0});
vm.runInContext('restoreTimeline()',page);
assert.equal(vm.runInContext('forecast',page),null);
assert.equal(storage.size,0);
storage.set('last-war-planner.timeline.v1','{invalid');
vm.runInContext('restoreTimeline()',page);
assert.equal(storage.size,0);
page=openPage(settings,{setItem(){throw Error('Storage unavailable');},removeItem(){throw Error('Storage unavailable');}});
assert.equal(vm.runInContext('saveTimeline("{}",{})',page),false);
console.log('Saved timeline reload, settings mismatch, corrupt data and unavailable storage passed.');
