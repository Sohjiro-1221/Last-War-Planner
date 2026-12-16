import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({});
for(const file of ['shop-data.js','engine.js']){
 vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);
}
const engine=ctx.CrystalEngine;
const base={
 asOf:'2027-03-01',phase:'offseason',seasonTiming:'post',phaseWeek:6,timelineSeason:6,passSeason:6,
 nextSeasonDate:'unknown',event:'Bounty Hunter',weeks:1,boundedForecast:true,earlyPurchases:true,finished:'no',
 amethyst:0,silver:0,gold:0,vouchers:0,ammo:0,coins:0,bountyBullets:0,
 capSilver:50,capGold:24,capVoucher:20,shopSilver:50,shopGold:24,shopVouchers:20,shopTargets:{},
 weekly:0,tmPacks:40,bullseyeValue:135,goldMode:'free',priorityOrder:[],
 bountyII:0,bountyIII:0,bountyGoal:0,
};
const close=plan=>plan.rows.find(row=>row.type==='event'&&row.bountyGoal!=null);
const collections=plan=>plan.rows.filter(row=>row.type==='bounty_income');
const resultRewards=row=>[row.bountyRewards.decoration,row.bountyRewards.luxury];
const dailyPacks=plan=>plan.rows.filter(row=>row.bountyDailyPurchase);

const automatic=engine.plan(base);
assert.deepEqual(Array.from(collections(automatic),row=>row.date),[
 '2027-03-02','2027-03-03','2027-03-04','2027-03-05','2027-03-06','2027-03-07',
]);
assert(collections(automatic).every(row=>row.bountyFreeBullets===100&&row.bountyBlitzBullets===80&&row.bountyBlitzSilver===5000));
assert.equal(close(automatic).bountyBulletsShot,300);
assert.deepEqual(resultRewards(close(automatic)),[0,1]);
assert.equal(automatic.end.bountyBullets,780);
assert.equal(automatic.end.silver,30000);

const thousands=engine.plan({...base,bountyGoal:1400});
assert.equal(close(thousands).bountyBulletTotal,1400);
assert.equal(close(thousands).bountyPacks.valueII,4);
assert.equal(thousands.end.silver,10000);
assert.deepEqual(resultRewards(close(thousands)),[2,4]);
assert.deepEqual(Array.from(thousands.priorityOrder.filter(id=>/^bounty\d+$/.test(id))),['bounty1000','bounty1400']);

const silverCycle={...base,bountyGoal:3000,silver:60000,gold:20000,
 glitterPurchaseGoal:'none',glitterMilestoneGoal:0,glitterII:0,bullAutoBuy:false};
const bountyRuns=plan=>plan.rows.filter(row=>row.type==='event'&&row.bountyGoal!=null);
const noGold=engine.plan({...silverCycle,weeks:5});
const [banked,funded]=bountyRuns(noGold);
assert.deepEqual([banked.bountyBulletTotal,funded.bountyBulletTotal],[300,3000],
 'Reach the highest milestone that fits this event while leaving enough Silver and Bullets for the next one.');
assert.equal(banked.status,'Met');
assert.equal(banked.bountySaving.bullets,banked.balance.bountyBullets);
assert.equal(banked.bountySaving.date,funded.date);
assert.equal(banked.bountySaving.shortfall,0);
assert.deepEqual(resultRewards(banked),[0,1]);
assert.deepEqual(resultRewards(funded),[6,9]);
assert(!noGold.rows.some(row=>row.event==='Bounty Hunter'&&row.gold>0));

const repeated=engine.plan({...silverCycle,silver:1000000,weeks:13});
assert.deepEqual(Array.from(bountyRuns(repeated),row=>row.bountyBulletTotal),[1000,3000,1000,3000]);
const finalVisible=engine.plan({...silverCycle,weeks:1});
assert.equal(close(finalVisible).bountySaving.date,'2027-04-04');
assert.equal(finalVisible.end.bountyBullets,banked.bountySaving.bullets);
const bankAll=engine.plan({...silverCycle,silver:0,weeks:5});
assert.deepEqual(Array.from(bountyRuns(bankAll),row=>row.bountyBulletTotal),[0,3000],
 'Bank this event’s Bullets when even the first milestone would delay the next 3,000 shots.');
const competingSilver=engine.plan({...base,bountyGoal:3000,silver:60000,weeks:5});
const missedFollowUp=bountyRuns(competingSilver)[1];
assert.equal(missedFollowUp.status,'Shortfall');
assert(missedFollowUp.bountySaving.missedThisEvent>0,'Report when higher-ranked goals leave the planned follow-up short.');

const gold=engine.plan({...base,bountyGoal:3000,bountyUseSavedGold:true,silver:60000,gold:40000});
assert.equal(close(gold).status,'Met');
assert.deepEqual(resultRewards(close(gold)),[6,9]);
assert(dailyPacks(gold).some(row=>row.bountyPacks?.goldLuxury));
for(const key of ['goldPremium','goldLuxury']){
 const days=dailyPacks(gold).filter(row=>row.bountyPacks?.[key]).map(row=>row.date);
 assert.equal(new Set(days).size,days.length);
}
const silverFirst=engine.plan({...base,bountyGoal:1400,bountyUseSavedGold:true,gold:20000});
assert.equal(silverFirst.end.gold,20000);

const merchant=engine.plan({...base,bountyVoucherPacks:18,silver:60000});
const merchantRows=dailyPacks(merchant);
assert.equal(merchantRows.length,6);
assert(merchantRows.every(row=>row.bountyVoucherPacks===3&&row.bountyVoucherCount===180&&row.silver===15000));
assert.equal(close(merchant).bountyMissingPacks.voucherV,0);
assert.equal(merchant.end.silver,0);

const active=engine.plan({...base,asOf:'2027-03-05',bountyGoal:1000,bountyBullets:750,silver:50000,bountyVoucherPacks:18,
 completedActions:{progress:{start:'2027-03-02',bountyShots:300,bountyVoucherPacks:11,
  bountyPacksToday:{voucherV:2},bountyPacksDate:'2027-03-05'}}});
assert.equal(collections(active).length,2);
assert.equal(close(active).bountyBulletsShot,700);
assert.deepEqual(resultRewards(close(active)),[2,0],'Do not award the previously reached 300-bullet milestone again');
assert.equal(dailyPacks(active).find(row=>row.date==='2027-03-05').bountyVoucherPacks,1);
assert.equal(close(active).bountyMissingPacks.voucherV,0);

const competing={...base,bountyGoal:1400,bountyVoucherPacks:6};
const merchantFirst=engine.plan({...competing,priorityOrder:['bountyVoucherPacks','bounty1400','bounty1000']});
assert.equal(close(merchantFirst).bountyMissingPacks.voucherV,0);
assert.equal(close(merchantFirst).bountyBulletTotal,1000);
const milestoneFirst=engine.plan({...competing,priorityOrder:['bounty1400','bountyVoucherPacks','bounty1000']});
assert.equal(close(milestoneFirst).bountyBulletTotal,1400);
assert.equal(close(milestoneFirst).bountyMissingPacks.voucherV,4);

const explicitGold=engine.plan({...base,bountyGoldPremium:1,gold:25000});
assert.equal(dailyPacks(explicitGold).filter(row=>row.bountyPacks?.goldPremium).length,1);
assert.equal(explicitGold.end.bountyBullets,980);

console.log('Bounty daily income, cumulative rewards, Silver-first Gold fallback, merchant limits, and current-event progress passed.');
