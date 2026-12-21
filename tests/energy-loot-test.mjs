import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({});
for(const file of ['shop-data.js','engine.js','timeline-update.js']){
 vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);
}
const {CrystalEngine:engine,TimelineUpdate:update}=ctx;
const base={
 asOf:'2027-03-01',phase:'offseason',seasonTiming:'post',phaseWeek:1,timelineSeason:6,passSeason:6,
 event:'Total Mobilization',nextSeasonDate:'unknown',weeks:1,finished:'no',boundedForecast:true,
 amethyst:0,silver:0,gold:0,vouchers:20,ammo:0,coins:0,
 shopSilver:0,shopGold:0,shopVouchers:0,capSilver:50,capGold:24,capVoucher:20,shopTargets:{},
 weekly:0,bullseyeValue:135,tmPacks:67,tmMode:'all',goldMode:'gold',
 bountyGoal:1000,bountyII:0,bountyIII:0,glitterII:0,glitterSix:false,glitterIII:0,
 vipBought:[8,9,10,14],vipTargets:{shirley:4},priorityOrder:['tm','vip_shirley_4'],
};
const loot=plan=>[plan.energyLootRewards.hero,plan.energyLootRewards.skill,plan.energyLootRewards.legendary];
const vipPayment=plan=>plan.cashPurchases.find(row=>row.name.includes('VIP 11'));

const normal=engine.plan({...base,vipTimeWithMobilization:false});
const timed=engine.plan({...base,vipTimeWithMobilization:true});
assert.equal(normal.paidGold,timed.paidGold,'Align existing payments without increasing paid Gold');
assert.equal(vipPayment(normal).date,'2027-03-01');
assert(vipPayment(timed).date>='2027-03-02'&&vipPayment(timed).date<='2027-03-07');
assert.deepEqual(loot(normal),[80,90,5]);
assert.deepEqual(loot(timed),[80,150,15]);
assert(timed.rows.some(row=>row.type==='energy_loot'&&row.energyMilestone===30000));

const ownedVipSettings={...base,gold:60000,earlyPurchases:true};
const ownedVipPack=plan=>plan.rows.find(row=>row.type==='vip_pack');
const earlyOwned=engine.plan({...ownedVipSettings,vipTimeWithMobilization:false});
const timedOwned=engine.plan({...ownedVipSettings,vipTimeWithMobilization:true});
assert.equal(ownedVipPack(earlyOwned).date,'2027-03-01');
assert.equal(ownedVipPack(timedOwned).date,'2027-03-02','Keep the purchase in the event even when earlier purchases are allowed.');
assert.equal(timedOwned.rows.find(row=>row.type==='vip_goal')?.date,'2027-03-02');
assert.equal(timedOwned.end.gold,earlyOwned.end.gold);
assert.equal(timedOwned.paidGold,0);
assert.deepEqual(loot(timedOwned),[0,0,0],'Moving owned Gold spending does not turn it into a cash payment.');
let gold=ownedVipSettings.gold;
for(const row of timedOwned.rows){
 if(row.type==='event'||row.type==='vip_pack')gold-=row.gold||0;
 assert.equal(row.balance.gold,gold);
}

const belowTier=engine.plan({...base,tmGoal:200,tmMode:'save',vipBought:[],vipTargets:{taylor:0},
 priorityOrder:['vip_taylor_0'],vipTimeWithMobilization:true,goldWeeklyBudget:500,goldMonthlyBudget:500});
assert.equal(belowTier.cashPurchases[0]?.date,'2027-03-02','Keep an eligible paid pack inside the event even if it falls below the first reward threshold.');
assert.equal(belowTier.paidGold,500);
assert.deepEqual(loot(belowTier),[0,0,0]);

const capped=engine.plan({...base,vipTimeWithMobilization:true,goldDailyBudget:5000,goldWeeklyBudget:35000,goldMonthlyBudget:35000});
const paidByDay=new Map();
for(const payment of capped.cashPurchases)paidByDay.set(payment.date,(paidByDay.get(payment.date)||0)+payment.paid);
assert([...paidByDay.values()].every(paid=>paid<=5000));
assert(capped.paidGold<=35000);
assert.equal(capped.rows.find(row=>row.type==='event'&&row.event==='Total Mobilization')?.status,'Met');

const alreadyPaid={...base,asOf:'2027-03-04',goldMode:'free',gold:33500,
 vipTargets:{},completedActions:{energyPaid:{'2027-03-02':19500}}};
assert.deepEqual(loot(engine.plan(alreadyPaid)),[0,0,0],'Gold from inventory does not count as real-money spend');
const started={...base,asOf:'2027-03-04',vipTargets:{},completedActions:{energyPaid:{'2027-03-02':20000}}};
const laterTiers=engine.plan(started);
assert.deepEqual(loot(laterTiers),[0,140,20],'Previously earned awards are excluded');
assert.equal(laterTiers.rows.find(row=>row.type==='energy_loot').energyMilestone,40000);

const checked=update.collectReview(started,[{actionable:true,entries:[{
 row:{type:'cash_purchase',date:'2027-03-05',paidGold:500},delta:{}
}]}],new Set([0]),'2027-03-05');
assert.equal(checked.carry.energyPaid['2027-03-02'],20500);
const notChecked=update.collectReview(started,[],new Set(),'2027-03-05');
assert.equal(notChecked.carry.energyPaid['2027-03-02'],20000);
const nextEvent=update.collectReview(started,[],new Set(),'2027-04-01');
assert.deepEqual(Object.entries(nextEvent.carry.energyPaid),[]);

const alternating={...base,asOf:'2026-11-30',weeks:9,tmMode:'save',tmPacks:40,goldMode:'free',
 vouchers:80,vipTargets:{},priorityOrder:['tm']};
const dates=plan=>Array.from(plan.rows.filter(row=>row.event==='Total Mobilization'&&row.type==='event'&&row.status==='Met'),row=>row.date);
assert.deepEqual(dates(engine.plan(alternating)),['2026-12-06','2027-01-31']);
const checkedSave=update.collectReview({...alternating,asOf:'2026-12-02'},[{actionable:true,entries:[{
 row:{type:'event',status:'Met',event:'Total Mobilization',date:'2026-12-06',start:'2026-12-01'},delta:{}
}]}],new Set([0]),'2026-12-06');
assert.equal(checkedSave.carry.tmLastEvent,'2026-12-01');
const resumed={...alternating,asOf:'2026-12-31',weeks:5,vouchers:40,completedActions:checkedSave.carry};
assert.deepEqual(dates(engine.plan(resumed)),['2027-01-31']);

console.log('Paid Energy Loot Quest rewards, VIP timing, confirmed spend, and alternate Mobilization occurrences passed.');
