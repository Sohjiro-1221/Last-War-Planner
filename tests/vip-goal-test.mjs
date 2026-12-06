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
 vipSurvivor:'taylor',vipLevel:7,vipCurrentStar:-1,vipCurrentTier:0,vipTargetStar:4,vipShards:0,vipBought:[],
};
const purchases=result=>result.rows.filter(row=>row.type==='vip_pack');
const vipGoal=result=>result.rows.find(row=>row.type==='vip_goal');
const boughtLevels=result=>Array.from(purchases(result),row=>row.vipLevel).sort((a,b)=>a-b);

const taylor=engine.plan(base);
assert.deepEqual(boughtLevels(taylor),[1,3,4,7]);
assert.equal(taylor.end.gold,500);
assert.equal(vipGoal(taylor).status,'Met');
assert.equal(vipGoal(taylor).date,base.asOf);

const shirley=engine.plan({...base,vipSurvivor:'shirley',vipLevel:14,vipCurrentStar:1,vipBought:[8,9],gold:25000});
assert.deepEqual(boughtLevels(shirley),[10,11,12]);
assert.equal(vipGoal(shirley).status,'Met');
assert.equal(shirley.paidGold,0);
assert.equal(engine.vipShardGap({...base,vipCurrentStar:3,vipCurrentTier:2,vipShards:10}),80);

const limited=engine.plan({...base,gold:2000,vipLevel:4,vipBought:[1],vipCurrentStar:0});
assert.deepEqual(boughtLevels(limited),[3]);
assert.equal(vipGoal(limited).status,'Shortfall');
const goldTier=engine.plan({...base,gold:0,shopGold:0,vipTargetStar:0,goldMode:'gold',goldWeeklyBudget:500});
assert.equal(goldTier.paidGold,500);
assert.equal(vipGoal(goldTier).status,'Met');

const saving=engine.plan({...base,gold:0,weekly:14000,weeks:18,shopTargets:{g:10}});
assert.equal(vipGoal(saving).status,'Met');
assert(new Set(purchases(saving).map(row=>row.date)).size>1);
assert(saving.rows.every(row=>row.balance.gold>=0&&row.balance.crystals>=0));
assert.equal(saving.rows.at(-1).balance.gold,saving.end.gold);
console.log('VIP shard goals respect unlocked and purchased packs, choose affordable combinations, and schedule Gold over time.');
