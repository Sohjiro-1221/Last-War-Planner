import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});for(const f of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('./dist/'+f,import.meta.url),'utf8'),c);
const base={asOf:'2026-11-30',phase:'offseason',event:'Glittering Market',nextSeasonDate:'unknown',finished:'no',amethyst:0,silver:250000,gold:100000,vouchers:0,ammo:0,coins:0,shopSilver:0,shopGold:0,shopVouchers:0,capSilver:0,capGold:0,capVoucher:0,tmPacks:40,weekly:0,bullseyeValue:135,bountyII:0,bountyIII:0,reward1000:true,mr4:true,mr5:true,remainingAmmo:0,remainingCoins:360,weeks:1,passSeason:5,boundedForecast:true,goldMode:'free',glitterII:6,glitterIII:0,glitterCustomGoal:4000,glitterStoredGoldOnly:true,glitterPackTargets:{},priorityOrder:['glitterCustom','glitter5']};
let r=c.CrystalEngine.plan(base),e=r.rows.find(x=>x.type==='event');assert.equal(e.coinsSpent,4000);assert.equal(e.customCoinGoal,4000);assert.equal(e.mr,5);assert(e.gold>0);
r=c.CrystalEngine.plan({...base,glitterGold200:0,glitterGold500:0,glitterGold1000:0});e=r.rows.find(x=>x.type==='event');assert(e.coinsSpent<4000);assert.equal(e.status,'Shortfall');assert.equal(e.gold,0);
r=c.CrystalEngine.plan({...base,gold:0,amethyst:500000,shopGold:24});assert(r.rows.filter(x=>x.type==='event').every(x=>!x.gold));
r=c.CrystalEngine.plan({...base,glitterCustomGoal:0,reward1000:false,mr4:false,mr5:false,glitterPackTargets:{gold1000:2},priorityOrder:['glitterPack_gold1000','glitter3']});e=r.rows.find(x=>x.type==='event');assert.equal(e.glitterPacks.gold1000,2);
const savedCoins={...base,coins:1500,silver:0,gold:0,glitterCustomGoal:0,glitterGold200:0,glitterGold500:0,glitterGold1000:0,priorityOrder:['glitter5','glitterSix','glitterIII']};
for(const targets of [{glitterII:6,glitterIII:0},{glitterII:0,glitterIII:5}]){
 r=c.CrystalEngine.plan({...savedCoins,...targets});
 e=r.rows.find(x=>x.type==='event');
 assert.equal(e.coinsSpent,1500,'unfunded Silver pack targets must not block spending available coins');
 assert.equal(e.mr,5);
 assert.equal(e.glitterPacks.valueII+e.glitterPacks.valueIII,0);
 assert.equal(e.status,'Shortfall','the separate Silver pack target is still unfunded');
}
for(const first of ['glitterSix','glitterIII']){
 r=c.CrystalEngine.plan({...savedCoins,silver:50000,glitterII:6,glitterIII:5,priorityOrder:[first,'glitter5']});
 e=r.rows.find(x=>x.type==='event');
 assert.equal(e.mr,5);
 assert.equal(first==='glitterSix'?e.glitterPacks.valueII:e.glitterPacks.valueIII,first==='glitterSix'?6:5);
}
console.log('Custom spending, explicit Gold pack targets, Silver pack versus spending priorities, disabled Gold fallback and stored-Gold-only fallback passed.');
