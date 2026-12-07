import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ctx=vm.createContext({});
for(const file of ['shop-data.js','engine.js']){
 vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);
}
const engine=ctx.CrystalEngine;
const base={
 asOf:'2026-12-01',phase:'offseason',timelineSeason:0,passSeason:0,nextSeasonDate:'unknown',
 event:'Bullseye',weeks:7,boundedForecast:true,earlyPurchases:true,finished:'no',
 amethyst:0,silver:0,gold:15000,vouchers:0,ammo:0,coins:0,
 capSilver:50,capGold:24,capVoucher:20,shopSilver:50,shopGold:24,shopVouchers:20,shopTargets:{},
 weekly:0,tmPacks:40,bullseyeValue:135,goldMode:'free',
 vipTargets:{taylor:4},vipBought:[],
};
const purchases=result=>result.rows.filter(row=>row.type==='vip_pack');
const vipGoals=(result,key)=>result.rows.filter(row=>row.type==='vip_goal'&&row.vipSurvivor===key);
const vipGoal=(result,key,star)=>vipGoals(result,key).find(row=>row.vipStar===star);
const boughtLevels=result=>Array.from(purchases(result),row=>row.vipLevel).sort((a,b)=>a-b);
const vipEntries=cfg=>Array.from(engine.priorityGoals(cfg).filter(goal=>goal.id.startsWith('vip_')),goal=>goal.id);
const starThresholds=[10,35,85,185,335,585];

function checkMilestoneDates(plan,key,startingShards=0){
 let shards=startingShards;
 const earned=new Map();
 for(const pack of purchases(plan).filter(row=>row.vipSurvivor===key)){
  for(const [stars,threshold] of starThresholds.entries()){
   if(shards<threshold&&shards+pack.vipShards>=threshold)earned.set(stars,pack);
  }
  shards+=pack.vipShards;
 }
 for(const milestone of vipGoals(plan,key).filter(row=>row.status==='Met')){
  const crossingPack=earned.get(milestone.vipStar);
  assert(crossingPack,'Each milestone needs a pack that crosses its shard threshold');
  assert.equal(milestone.date,crossingPack.date);
  assert(plan.rows.indexOf(crossingPack)<plan.rows.indexOf(milestone));
 }
}

const taylor=engine.plan(base);
assert.deepEqual(boughtLevels(taylor),[1,3,4,7]);
assert.equal(taylor.end.gold,500);
assert.equal(vipGoal(taylor,'taylor',4).status,'Met');
assert.equal(vipGoal(taylor,'taylor',4).date,base.asOf);
assert.deepEqual(Array.from(vipGoals(taylor,'taylor'),row=>row.vipStar),[0,1,2,3,4]);
checkMilestoneDates(taylor,'taylor');
assert.deepEqual(vipEntries(base),['vip_taylor_0','vip_taylor_1','vip_taylor_2','vip_taylor_3','vip_taylor_4']);

const taylorFive=engine.plan({...base,gold:14500,vipTargets:{taylor:5}});
assert.deepEqual(boughtLevels(taylorFive),[1,3,4,7],'Reach Taylor’s efficient four-star milestone before filling the remaining packs for five stars');
assert.equal(vipGoal(taylorFive,'taylor',4).status,'Met');
assert.equal(vipGoal(taylorFive,'taylor',5).status,'Shortfall');

const taylorThree=engine.plan({...base,gold:8500,vipTargets:{taylor:3}});
const taylorThreeLevels=boughtLevels(taylorThree);
assert.deepEqual(taylorThreeLevels.slice(0,2),[1,2]);
assert(taylorThreeLevels.length===4&&[3,4].includes(taylorThreeLevels[2])&&[5,6].includes(taylorThreeLevels[3]),
 'For a lower target use the efficient route to each next star');
assert.equal(vipGoal(taylorThree,'taylor',3).status,'Met');
checkMilestoneDates(taylorThree,'taylor');

const shirleyCfg={...base,vipTargets:{shirley:4},vipBought:[8,9],gold:25000};
const shirley=engine.plan(shirleyCfg);
assert.deepEqual(Array.from(purchases(shirley),row=>row.vipLevel),[10,14,11]);
assert.deepEqual(Array.from(vipGoals(shirley,'shirley'),row=>[row.vipStar,row.status]),[[2,'Met'],[3,'Met'],[4,'Met']]);
assert.equal(shirley.paidGold,0);
checkMilestoneDates(shirley,'shirley',35);
assert.deepEqual(vipEntries(shirleyCfg),['vip_shirley_2','vip_shirley_3','vip_shirley_4']);
assert.equal(engine.vipProgress({...base,vipBought:[1,2]},'taylor').needed,300);
assert.equal(engine.vipProgress({...base,vipBought:[1,2]},'taylor').stars,1);

const partialShirley=engine.plan({...shirleyCfg,gold:5000,weekly:70000,weeks:3});
const partialShirleyLevels=boughtLevels(partialShirley);
assert(partialShirleyLevels.length===2&&partialShirleyLevels[0]===10&&partialShirleyLevels[1]===14,
 'Fund individual packs even when the final target is unaffordable');
assert.equal(vipGoal(partialShirley,'shirley',2).date,base.asOf);
assert.equal(vipGoal(partialShirley,'shirley',3).date,'2026-12-11','Buy the next eligible pack on the day its Gold becomes affordable');
assert.equal(vipGoal(partialShirley,'shirley',4).status,'Shortfall');
checkMilestoneDates(partialShirley,'shirley',35);

const shirleyWithCarryover=engine.plan({...shirleyCfg,gold:2000,vipBought:[10],vipTargets:{shirley:2}});
assert.deepEqual(boughtLevels(shirleyWithCarryover),[9],'Use all existing shards and allow packs to be bought out of order');
assert.equal(vipGoal(shirleyWithCarryover,'shirley',2).status,'Met');

const limited=engine.plan({...base,gold:2000,vipBought:[1]});
assert.deepEqual(boughtLevels(limited),[3]);
assert(vipGoals(limited,'taylor').some(row=>row.status==='Shortfall'));
const goldTier=engine.plan({...base,gold:0,shopGold:0,vipTargets:{taylor:0},goldMode:'gold',goldWeeklyBudget:500});
assert.equal(goldTier.paidGold,500);
assert.equal(vipGoal(goldTier,'taylor',0).status,'Met');

const freeTomorrow=engine.plan({...base,gold:0,weekly:35000,vipTargets:{taylor:0},goldMode:'gold',goldWeeklyBudget:500});
assert.equal(freeTomorrow.paidGold,0,'Wait for available Crystal Shop Gold instead of paying cash to buy a VIP pack a day early');
assert.equal(purchases(freeTomorrow)[0].date,'2026-12-02');

const saving=engine.plan({...base,gold:0,weekly:14000,weeks:18,shopTargets:{g:10}});
assert.equal(vipGoal(saving,'taylor',4).status,'Met');
assert(new Set(purchases(saving).map(row=>row.date)).size>1);
assert(saving.rows.every(row=>row.balance.gold>=0&&row.balance.crystals>=0));
assert.equal(saving.rows.at(-1).balance.gold,saving.end.gold);
checkMilestoneDates(saving,'taylor');

const sameBudget={...base,gold:4000,vipTargets:{taylor:1,shirley:1}};
const both=engine.plan(sameBudget);
assert.equal(vipGoal(both,'taylor',1).status,'Met');
assert.equal(vipGoal(both,'shirley',1).status,'Shortfall');
assert.deepEqual(vipEntries(sameBudget),['vip_taylor_0','vip_taylor_1','vip_shirley_0','vip_shirley_1']);
const shirleyFirst=engine.plan({...sameBudget,priorityOrder:['vip_shirley_0','vip_shirley_1','vip_taylor_0','vip_taylor_1']});
assert.equal(vipGoal(shirleyFirst,'shirley',1).status,'Met');
assert.equal(vipGoal(shirleyFirst,'taylor',1).status,'Shortfall');

const coveredTaylor={...sameBudget,vipBought:[1,2]};
assert.deepEqual(vipEntries(coveredTaylor),['vip_shirley_0','vip_shirley_1']);
const coveredPlan=engine.plan(coveredTaylor);
assert(!coveredPlan.priorityOrder.some(id=>id.startsWith('vip_taylor')));
assert(!coveredPlan.rows.some(row=>row.vipSurvivor==='taylor'));
assert.deepEqual(vipEntries({...coveredTaylor,vipTargets:{taylor:2}}),['vip_taylor_2']);

const withPass={...base,gold:500,weeks:16,pass_coin:true,vipTargets:{taylor:0}};
const vipFirst=engine.plan({...withPass,priorityOrder:['vip_taylor_0','pass_coin']});
assert.equal(vipGoal(vipFirst,'taylor',0).status,'Met');
assert.equal(vipFirst.rows.filter(row=>row.type==='pass'&&row.status==='Met').length,0);
const passFirst=engine.plan({...withPass,priorityOrder:['pass_coin','vip_taylor_0']});
assert.equal(passFirst.rows.find(row=>row.type==='pass').status,'Met');
assert.equal(vipGoal(passFirst,'taylor',0).status,'Shortfall');

const betweenStars={...base,gold:3000,weeks:1,pass_coin:true,vipBought:[1],vipTargets:{taylor:2}};
const passBetween=engine.plan({...betweenStars,priorityOrder:['vip_taylor_1','pass_coin','vip_taylor_2']});
assert.equal(vipGoal(passBetween,'taylor',1).status,'Met');
assert.equal(vipGoal(passBetween,'taylor',2).status,'Shortfall');
assert(passBetween.rows.some(row=>row.type==='pass'&&row.passId==='coin'&&row.status==='Met'));
const bothStarsFirst=engine.plan({...betweenStars,priorityOrder:['vip_taylor_1','vip_taylor_2','pass_coin']});
assert.equal(vipGoal(bothStarsFirst,'taylor',2).status,'Met');
assert(!bothStarsFirst.rows.some(row=>row.type==='pass'&&row.passId==='coin'&&row.status==='Met'));


const bothFunded=engine.plan({...base,gold:4500,vipTargets:{taylor:1,shirley:1}});
for(const key of ['taylor','shirley']){
 assert.equal(vipGoal(bothFunded,key,1).status,'Met');
 checkMilestoneDates(bothFunded,key);
}
assert.equal(bothFunded.end.gold,0);

// Shirley and the following week's Mobilization compete for the same monthly
// Gold exchanges. The three-week timeline ends on the Sunday before Mobilization.
const beforeMobilization={
 ...base,asOf:'2026-11-30',timelineSeason:6,passSeason:6,event:'Bounty Hunter',weeks:3,
 gold:0,vouchers:20,coins:10000,ammo:1000,weekly:47000,
 shopGold:20,capGold:20,shopSilver:0,capSilver:0,shopVouchers:0,capVoucher:0,
 bountyII:0,bountyIII:0,glitterSix:false,remainingCoins:0,remainingAmmo:0,
 vipBought:[8,9],vipTargets:{shirley:2},priorityOrder:['tm','vip_shirley_2'],
};
const nextMobilization=engine.plan({...beforeMobilization,weeks:4}).rows
 .find(row=>row.type==='event'&&row.event==='Total Mobilization');
assert.equal(nextMobilization?.date,'2026-12-27');
assert.equal(nextMobilization?.status,'Met');
assert.equal(nextMobilization?.gold,10000);

const reserved=engine.plan(beforeMobilization);
assert.deepEqual(boughtLevels(reserved),[],'Reserve the visible cutoff funds for the higher-priority Mobilization');
assert.equal(vipGoal(reserved,'shirley',2).status,'Shortfall');
assert(reserved.rows.every(row=>row.date<='2026-12-20'),'Keep the extra rotation outside the visible timeline');
assert(!reserved.events.some(event=>event.name==='Total Mobilization'));
assert.equal(reserved.end.vouchers,20,'The hidden Mobilization must leave the visible voucher inventory untouched');
assert(reserved.end.gold+reserved.stock.g*500>=10000,'Keep enough owned and exchangeable Gold for the next Mobilization');

const surplus=engine.plan({...beforeMobilization,gold:5000});
assert.deepEqual(boughtLevels(surplus),[10],'Spend surplus Gold that the next Mobilization does not need');
const survivorFirst=engine.plan({...beforeMobilization,priorityOrder:['vip_shirley_2','tm']});
assert.deepEqual(boughtLevels(survivorFirst),[10],'Respect a higher priority for Shirley');
// The visible March event must be funded before Shirley can spend its Crystal Shop Gold.
const marchMobilization={
 ...base,asOf:'2027-03-22',timelineSeason:6,passSeason:6,event:'Total Mobilization',weeks:6,
 gold:1500,amethyst:85000,vouchers:20,ammo:1000,coins:10000,
 goldMode:'gold',goldWeeklyBudget:1000,goldMonthlyBudget:2000,
 vipBought:[8,9,10],vipTargets:{shirley:3},priorityOrder:['tm','vip_shirley_3'],
};
const marchEvent=plan=>plan.rows.find(row=>row.type==='event'&&row.event==='Total Mobilization'&&row.end==='2027-03-28');
const savedMarch=engine.plan(marchMobilization);
assert.equal(marchEvent(savedMarch)?.status,'Met');
assert(!purchases(savedMarch).some(row=>row.date<marchEvent(savedMarch).date));
const vipBeforeMarch=engine.plan({...marchMobilization,priorityOrder:['vip_shirley_3','tm']});
assert.equal(vipGoal(vipBeforeMarch,'shirley',3)?.status,'Met');
assert.equal(marchEvent(vipBeforeMarch)?.status,'Shortfall');
const marchSurplus=engine.plan({...marchMobilization,gold:65000});
assert.equal(marchEvent(marchSurplus)?.status,'Met');
assert.equal(vipGoal(marchSurplus,'shirley',3)?.status,'Met');

// A later rotation can appear better funded when the earlier one is skipped.
// The nearest visible checkpoint still comes first, including voucher-only mode.
const voucherMarch={
 ...marchMobilization,weeks:14,goldMode:'free',gold:0,amethyst:100000,tmMode:'save',
 vipBought:[8,9],vipTargets:{shirley:2},priorityOrder:['tm','vip_shirley_2'],
};
const preservedMarch=engine.plan(voucherMarch);
assert.equal(marchEvent(preservedMarch)?.status,'Met');
assert.equal(marchEvent(preservedMarch)?.vouchers,40);
assert.deepEqual(boughtLevels(preservedMarch),[]);

console.log('VIP priorities are star-specific, staged purchases follow each survivor’s efficient route, and future Mobilization keeps its reserve.');
