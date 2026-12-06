import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});for(const f of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('../dist/'+f,import.meta.url),'utf8'),c);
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

const saving={...base,glitterSaveGoal:4000,coins:700,silver:300000,gold:0,
 glitterII:0,glitterIII:0,glitterGold200:0,glitterGold500:0,glitterGold1000:0,
 weeks:13,shopTargets:{},priorityOrder:['glitterSave']};
r=c.CrystalEngine.plan(saving);
const markets=plan=>plan.rows.filter(row=>row.type==='event'&&row.event==='Glittering Market');
let savings=markets(r);
assert.equal(savings.length,4);
assert(savings.every(row=>row.coinsSpent===0&&row.mr===0),'saved coins must not be spent on milestones');
assert(savings[0].balance.coins>700+360&&savings[0].balance.coins<4000,'first event makes partial progress');
assert(savings.some(row=>row.coinSaveGoal===4000&&row.balance.coins>=4000),'goal is reached across events');
assert.equal(savings.at(-1).coinsBought,0,'saving stops once the inventory goal is reached');
assert(r.priorityOrder.includes('glitterSave')&&!r.priorityOrder.includes('glitter3'));
savings=markets(c.CrystalEngine.plan({...saving,weeks:1,coins:3500,silver:20000}));
assert.equal(savings[0].balance.coins,4020,'carryover and six daily pickups reduce required pack purchases');
assert.equal(savings[0].silver,10000);
savings=markets(c.CrystalEngine.plan({...saving,weeks:1,coins:3900,silver:20000}));
assert.equal(savings[0].coinsBought,0,'daily pickups can finish the saving goal without a purchase');
savings=markets(c.CrystalEngine.plan({...saving,weeks:1,silver:0,coins:200,asOf:'2026-12-05'}));
assert.equal(savings[0].balance.coins,260,'a current event only adds future daily pickups');

const competing={...saving,asOf:'2026-11-23',event:'Bounty Hunter',weeks:2,
 glitterSaveGoal:1000,coins:160,silver:30000,bountyII:6};
for(const first of ['glitterSave','bountyII']){
 const competition=c.CrystalEngine.plan({...competing,priorityOrder:[first,first==='glitterSave'?'bountyII':'glitterSave']});
 assert.equal(markets(competition)[0].coinsBought,first==='glitterSave'?480:0);
 const bounty=competition.rows.find(row=>row.type==='event'&&row.event==='Bounty Hunter');
 assert.equal(bounty.bountyPacks.valueII,first==='bountyII'?6:0);
}
const paidSaving=c.CrystalEngine.plan({...saving,weeks:1,coins:0,silver:0,goldMode:'gold',glitterStoredGoldOnly:false,
 glitterGold200:5,glitterGold500:2,glitterGold1000:2,
 goldDailyBudget:2000,goldWeeklyBudget:2000,goldMonthlyBudget:2000});
assert.equal(markets(paidSaving)[0].coinsBought,200,'Gold Tier can buy partial progress within the set budgets');
assert.equal(paidSaving.paidGold,2000);
console.log('Cumulative Glittering Market savings, current-event collections, purchase cutoff, priorities and Gold budgets passed.');
