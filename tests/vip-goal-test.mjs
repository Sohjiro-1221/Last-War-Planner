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
const vipGoal=result=>result.rows.find(row=>row.type==='vip_goal');
const boughtLevels=result=>Array.from(purchases(result),row=>row.vipLevel).sort((a,b)=>a-b);

const taylor=engine.plan(base);
assert.deepEqual(boughtLevels(taylor),[1,3,4,7]);
assert.equal(taylor.end.gold,500);
assert.equal(vipGoal(taylor).status,'Met');
assert.equal(vipGoal(taylor).date,base.asOf);

const shirley=engine.plan({...base,vipTargets:{shirley:4},vipBought:[8,9],gold:25000});
assert.deepEqual(boughtLevels(shirley),[10,11,12]);
assert.equal(vipGoal(shirley).status,'Met');
assert.equal(shirley.paidGold,0);
assert.equal(engine.vipProgress({...base,vipBought:[1,2]},'taylor').needed,300);
assert.equal(engine.vipProgress({...base,vipBought:[1,2]},'taylor').stars,1);

const limited=engine.plan({...base,gold:2000,vipBought:[1]});
assert.deepEqual(boughtLevels(limited),[3]);
assert.equal(vipGoal(limited).status,'Shortfall');
const goldTier=engine.plan({...base,gold:0,shopGold:0,vipTargets:{taylor:0},goldMode:'gold',goldWeeklyBudget:500});
assert.equal(goldTier.paidGold,500);
assert.equal(vipGoal(goldTier).status,'Met');

const saving=engine.plan({...base,gold:0,weekly:14000,weeks:18,shopTargets:{g:10}});
assert.equal(vipGoal(saving).status,'Met');
assert(new Set(purchases(saving).map(row=>row.date)).size>1);
assert(saving.rows.every(row=>row.balance.gold>=0&&row.balance.crystals>=0));
assert.equal(saving.rows.at(-1).balance.gold,saving.end.gold);
const both=engine.plan({...base,gold:4000,vipTargets:{taylor:1,shirley:1}});
const bothGoals=both.rows.filter(row=>row.type==='vip_goal');
assert.equal(bothGoals.find(row=>row.vipSurvivor==='taylor').status,'Met');
assert.equal(bothGoals.find(row=>row.vipSurvivor==='shirley').status,'Shortfall');
assert.equal(both.end.gold,500);
const sameBudget={...base,gold:4000,vipTargets:{taylor:1,shirley:1}};
assert.deepEqual(Array.from(engine.priorityGoals(sameBudget).filter(goal=>goal.id.startsWith('vip_')),goal=>goal.label),
 ['Adventurer Taylor — 1 ★','Agent Shirley — 1 ★']);
const shirleyFirst=engine.plan({...sameBudget,priorityOrder:['vip_shirley','vip_taylor']});
assert.equal(shirleyFirst.rows.find(row=>row.type==='vip_goal'&&row.vipSurvivor==='shirley').status,'Met');
assert.equal(shirleyFirst.rows.find(row=>row.type==='vip_goal'&&row.vipSurvivor==='taylor').status,'Shortfall');

const coveredTaylor={...sameBudget,vipBought:[1,2],priorityOrder:['vip_taylor','vip_shirley']};
assert.deepEqual(Array.from(engine.priorityGoals(coveredTaylor).filter(goal=>goal.id.startsWith('vip_')),goal=>goal.id),
 ['vip_shirley']);
const coveredPlan=engine.plan(coveredTaylor);
assert(!coveredPlan.priorityOrder.includes('vip_taylor'));
assert(!coveredPlan.rows.some(row=>row.vipSurvivor==='taylor'));
assert(engine.priorityGoals({...coveredTaylor,vipTargets:{taylor:2}}).some(goal=>goal.id==='vip_taylor'));

const withPass={...base,gold:500,weeks:16,pass_coin:true,vipTargets:{taylor:0}};
const vipFirst=engine.plan({...withPass,priorityOrder:['vip_taylor','pass_coin']});
assert.equal(vipGoal(vipFirst).status,'Met');
assert.equal(vipFirst.rows.filter(row=>row.type==='pass'&&row.status==='Met').length,0);
const passFirst=engine.plan({...withPass,priorityOrder:['pass_coin','vip_taylor']});
assert.equal(passFirst.rows.find(row=>row.type==='pass').status,'Met');
assert.equal(vipGoal(passFirst).status,'Shortfall');

const bothFunded=engine.plan({...base,gold:4500,vipTargets:{taylor:1,shirley:1}});
for(const key of ['taylor','shirley']){
 const ready=bothFunded.rows.findIndex(row=>row.type==='vip_goal'&&row.vipSurvivor===key&&row.status==='Met');
 const lastPack=bothFunded.rows.findLastIndex(row=>row.type==='vip_pack'&&row.vipSurvivor===key);
 assert.equal(ready,lastPack+1);
}
assert.equal(bothFunded.end.gold,0);

// Shirley and the following week's Mobilization compete for the same monthly
// Gold exchanges. The three-week timeline ends on the Sunday before Mobilization.
const beforeMobilization={
 ...base,asOf:'2026-11-30',timelineSeason:6,passSeason:6,event:'Bounty Hunter',weeks:3,
 gold:0,vouchers:20,coins:10000,ammo:1000,weekly:47000,
 shopGold:20,capGold:20,shopSilver:0,capSilver:0,shopVouchers:0,capVoucher:0,
 bountyII:0,bountyIII:0,glitterSix:false,remainingCoins:0,remainingAmmo:0,
 vipBought:[8,9],vipTargets:{shirley:2},priorityOrder:['tm','vip_shirley'],
};
const nextMobilization=engine.plan({...beforeMobilization,weeks:4}).rows
 .find(row=>row.type==='event'&&row.event==='Total Mobilization');
assert.equal(nextMobilization?.date,'2026-12-27');
assert.equal(nextMobilization?.status,'Met');
assert.equal(nextMobilization?.gold,10000);

const reserved=engine.plan(beforeMobilization);
assert.deepEqual(boughtLevels(reserved),[],'Reserve the visible cutoff funds for the higher-priority Mobilization');
assert.equal(vipGoal(reserved).status,'Shortfall');
assert(reserved.rows.every(row=>row.date<='2026-12-20'),'Keep the extra rotation outside the visible timeline');
assert(!reserved.events.some(event=>event.name==='Total Mobilization'));
assert.equal(reserved.end.vouchers,20,'The hidden Mobilization must leave the visible voucher inventory untouched');
assert(reserved.end.gold+reserved.stock.g*500>=10000,'Keep enough owned and exchangeable Gold for the next Mobilization');

const surplus=engine.plan({...beforeMobilization,gold:5000});
assert.deepEqual(boughtLevels(surplus),[10],'Spend surplus Gold that the next Mobilization does not need');
const survivorFirst=engine.plan({...beforeMobilization,priorityOrder:['vip_shirley','tm']});
assert.deepEqual(boughtLevels(survivorFirst),[10],'Respect a higher priority for Shirley');
console.log('VIP shard goals infer progress from purchased packs, choose affordable combinations, and schedule Gold over time.');
