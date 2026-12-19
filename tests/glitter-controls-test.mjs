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

const marketSettings={
 ...base,shopTargets:{},silver:0,gold:0,coins:0,glitterII:0,glitterIII:0,glitterMilestoneGoal:1000,
 glitterPurchaseGoal:'mythic5',glitterGold200:0,glitterGold500:0,glitterGold1000:0,
 priorityOrder:['glitterMilestone1000','glitter3','glitter4','glitter5'],
};
const fromBalance=markets(c.CrystalEngine.plan({...marketSettings,coins:4000}))[0];
assert.equal(fromBalance.coinsSpent,1500);
assert.equal(fromBalance.glitterMilestoneCoins,360,'Spending saved Coins does not unlock purchase milestones.');
assert.deepEqual(Array.from(fromBalance.glitterMilestoneRewards, entry=>entry.coins),[100]);

const buyWithoutSpending=markets(c.CrystalEngine.plan({...marketSettings,silver:5000,glitterMilestoneGoal:400}))[0];
assert.equal(buyWithoutSpending.coinsSpent,0);
assert.equal(buyWithoutSpending.glitterMilestoneCoins,440);
assert.deepEqual(Array.from(buyWithoutSpending.glitterMilestoneRewards, entry=>entry.coins),[100,400]);

const noBuyingSettings={...marketSettings,silver:5000,coins:1500,glitterMilestoneGoal:undefined,glitterPurchaseGoal:'none'};
const noBuying=c.CrystalEngine.plan(noBuyingSettings);
assert.equal(markets(noBuying)[0].coinsSpent,0,'No buying goal keeps Glitter Coins in inventory.');
assert.equal(markets(noBuying)[0].balance.coins,1940);
assert.equal(markets(noBuying)[0].glitterMilestoneGoal,1000);
assert.deepEqual(Array.from(noBuying.priorityOrder).filter(id=>id.startsWith('glitter')),['glitterMilestone1000','glitterMilestone400']);

const continued=markets(c.CrystalEngine.plan({...marketSettings,asOf:'2026-12-04',silver:0,glitterMilestoneGoal:400,
 completedActions:{progress:{start:'2026-12-01',freeCoins:240,valueII:2}}}))[0];
assert.equal(continued.glitterMilestoneCoins,520);
assert.equal(continued.glitterMilestoneRewards.length,0,'Only newly reached milestones produce reward instructions.');

const inProgress={...marketSettings,asOf:'2026-12-04',glitterPurchaseGoal:'none',currentEventStatus:'partial',
 completedActions:{progress:{start:'2026-12-01',freeCoins:240,valueII:2,coinsBought:880}}};
const recordedPurchases=markets(c.CrystalEngine.plan(inProgress))[0];
assert.equal(recordedPurchases.glitterMilestoneCoins,1000,'Add future daily pickups to recorded purchases once.');
assert.equal(recordedPurchases.balance.coins,120,'Historical acquisition does not refill the current balance.');
assert.deepEqual(Array.from(recordedPurchases.glitterMilestoneRewards, entry=>entry.coins),[1000]);
const editedPurchases=markets(c.CrystalEngine.plan({...inProgress,glitterCurrentCoinsBought:0,coins:4000}))[0];
assert.equal(editedPurchases.glitterMilestoneCoins,120,'An entered tally can correct past assumed daily purchases.');
assert.equal(editedPurchases.balance.coins,4120,'Carried Coins do not contribute to purchase progress.');
assert.deepEqual(Array.from(editedPurchases.glitterMilestoneRewards, entry=>entry.coins),[100]);

const highestMilestone=markets(c.CrystalEngine.plan({...marketSettings,glitterMilestoneGoal:4000,
 silver:180000,gold:40000,glitterGold200:5,glitterGold500:2,glitterGold1000:2,
 priorityOrder:['glitterMilestone4000','glitter5'],
}))[0];
assert(highestMilestone.glitterMilestoneCoins>=4000);
assert.deepEqual(Array.from(highestMilestone.glitterMilestoneRewards, entry=>[entry.coins,entry.amount]),
 [[100,10],[400,1],[1000,1],[2500,150],[4000,1000]]);
const silverFunding=markets(c.CrystalEngine.plan({...marketSettings,glitterMilestoneGoal:4000,
 silver:180000,gold:40000,glitterFunding:'silver',glitterGold200:5,glitterPackTargets:{gold200:1},
 priorityOrder:['glitterMilestone4000','glitterPack_gold200','glitter5'],
}))[0];
assert.equal(silverFunding.gold,2000,'Silver-only milestone funding still allows explicit Gold pack targets.');
assert(silverFunding.glitterMilestoneCoins<4000);

const bases=c.CrystalEngine.plan({...marketSettings,weeks:13,glitterPurchaseGoal:'dualPropeller',glitterMilestoneGoal:400,
 silver:540000,earlyPurchases:true,priorityOrder:['glitterBase','glitterMilestone400','glitter5']});
const baseGoals=Array.from(c.CrystalEngine.priorityGoals({...marketSettings,glitterPurchaseGoal:'dualPropeller'}))
 .filter(({id})=>/^glitter(?:Base|[345])$/.test(id));
assert.deepEqual(baseGoals.map(({id})=>id),['glitterBase','glitter3','glitter4','glitter5']);
assert.equal(baseGoals[0].label,'Glittering Market — Dual Propeller Base');
assert.deepEqual(Array.from(bases.priorityOrder).filter(id=>/^glitter(?:Base|[345])$/.test(id)),
 ['glitterBase','glitter5','glitter3','glitter4'],'Each priority honors its custom rank.');
const baseIndex=markets(bases).findIndex(row=>row.glitterBasePurchased==='dualPropeller');
assert(baseIndex>0&&baseIndex<markets(bases).length-1,'Bank Coins over multiple markets before switching to Mythics.');
const baseRow=markets(bases)[baseIndex];
assert.equal(baseRow.coinsSpent,4000);
assert.equal(baseRow.mr,0);
assert.equal(markets(bases).filter(row=>row.glitterBasePurchased).length,1);
assert(markets(bases).slice(0,baseIndex).every(row=>row.coinsSpent===0&&row.status==='Saving'));
assert(markets(bases).slice(baseIndex+1).every(row=>row.mr===5));
assert(bases.rows.filter(row=>row.type==='event_purchase').every(row=>!row.glitterBasePurchased&&!row.glitterMilestoneRewards));
assert(bases.rows.every(row=>row.balance.coins>=0));

const milestoneReserve=markets(c.CrystalEngine.plan({
 ...marketSettings,asOf:'2027-01-11',seasonTiming:'post',phaseWeek:3,passSeason:6,timelineSeason:6,weeks:5,
 amethyst:160000,coins:1080,gold:100000,ammo:1000,vouchers:20,shopSilver:50,capSilver:10,bountyGoal:0,
 glitterPurchaseGoal:'dualPropeller',glitterFunding:'silver',glitterII:6,
 priorityOrder:['glitterMilestone1000','glitterSix','glitterBase'],
}));
assert.equal(milestoneReserve.length,2);
assert(milestoneReserve.every(row=>row.glitterMilestoneCoins>=1000),'A base purchase must preserve the higher-priority acquisition milestone.');
assert.deepEqual(Array.from(milestoneReserve,row=>row.glitterPacks.valueIII),[11,2]);
assert.equal(milestoneReserve[0].coinsSpent,0);
assert.equal(milestoneReserve[0].status,'Saving');
assert.equal(milestoneReserve[1].date,'2027-02-14');
assert.equal(milestoneReserve[1].glitterBasePurchased,'dualPropeller');

const marketSavingOnly={...marketSettings,weeks:1,glitterPurchaseGoal:'dualPropeller',glitterMilestoneGoal:400,silver:5000};
const savingOnly=c.CrystalEngine.plan(marketSavingOnly);
assert.equal(markets(savingOnly)[0].status,'Saving');
assert.equal(savingOnly.eventMisses,0);
for(const settings of [{glitterMilestoneGoal:1000},{glitterII:6}]){
 const mixedGap=c.CrystalEngine.plan({...marketSavingOnly,...settings});
 assert.equal(markets(mixedGap)[0].status,'Shortfall','Only the unmet event target is a shortfall while Coins are being saved.');
 assert.equal(mixedGap.eventMisses,1);
}

for(const priorityOrder of [[],['glitter5','glitter4','glitter3','glitterBase']]){
 const affordableNow=markets(c.CrystalEngine.plan({...marketSettings,weeks:5,silver:100000,ammo:1000,
  glitterMilestoneGoal:0,glitterPurchaseGoal:'enchantedFungus',priorityOrder,
 }));
 assert.equal(affordableNow[0].glitterBasePurchased,'enchantedFungus','Do not defer an affordable base to avoid later Mythic shortfalls.');
 assert.equal(affordableNow[0].status,'Met','The base event does not show a Mythic shortfall.');
 assert.equal(affordableNow[0].requestedMR,0);
 assert.equal(affordableNow[1].requestedMR,5);
}

const synced=markets(c.CrystalEngine.plan({...marketSettings,weeks:5,asOf:'2026-12-04',coins:4000,
 glitterPurchaseGoal:'enchantedFungus',glitterBasePurchased:true,glitterMilestoneGoal:400,
 completedActions:{progress:{start:'2026-12-01',glitterBasePurchased:'enchantedFungus'}}}));
assert.equal(synced[0].coinsSpent,0,'Skip Mythics in the market where the base was already bought.');
assert.equal(synced[1].mr,5);
assert(synced.every(row=>!row.glitterBasePurchased));
console.log('Coin acquisition milestones, base saving and one-time purchase, and next-event Mythics passed.');
