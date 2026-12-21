import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../dist/shop-data.js',import.meta.url),'utf8'),c);vm.runInContext(fs.readFileSync(new URL('../dist/engine.js',import.meta.url),'utf8').replace('root.CrystalEngine={','root.CrystalEngine={cashRoom,reserveCash,'),c);const E=c.CrystalEngine;
const cfg={asOf:'2026-11-30',goldDailyBudget:1000,goldWeeklyBudget:2000,goldMonthlyBudget:5000,goldDailyLeft:0,goldWeeklyLeft:500,goldMonthlyLeft:0};
assert.equal(E.cashRoom(cfg,[],E.date('2026-11-30')),0);assert.equal(E.cashRoom(cfg,[],E.date('2026-12-01')),500);assert.equal(E.cashRoom(cfg,[],E.date('2026-12-07')),1000);
assert.equal(E.reserveCash(cfg,[],500,E.date('2026-12-02')),'2026-12-01');assert.equal(E.reserveCash({...cfg,goldDailyBudget:null,goldWeeklyBudget:null,goldMonthlyBudget:null},[],500,E.date('2026-11-30')),null);
const zero={asOf:'2026-11-30',timelineSeason:0,passSeason:0,phase:'offseason',seasonTiming:'none',event:'Bounty Hunter',nextSeasonDate:'2026-12-14',weeks:14};
const schedule=E.schedule(zero);assert(schedule.events.every(x=>x.start>=E.date('2026-12-14')));assert.equal(schedule.events[0].name,'Bounty Hunter');assert.equal(E.iso(schedule.events[0].start),'2026-12-22');
const passes=E.passSchedule({...zero,pass_seasonAdvanced:true},schedule);assert.equal(E.iso(passes.items.find(x=>x.id==='seasonAdvanced').day),'2026-12-14');
assert.equal(E.schedule({...zero,nextSeasonDate:'unknown'}).events.length,0);

const {bossReward,bossDamageCap}=c.ShopData;
assert.equal(bossReward(3.66),12480);
assert.equal(bossReward(3.66,6),9300);
assert.equal(bossReward(4,0),0);
assert.equal(bossReward(1.005,5),0);
assert.equal(bossReward(1.006,5),60);
for(const [index,cap] of [5.5,7.5,10,13,18,24.5,35].entries()){
 const season=index+1;
 assert.equal(bossDamageCap(season),cap);
 assert.equal(bossReward(cap,season),30000);
 assert.equal(bossReward(cap-0.001,season),29940);
 assert.equal(bossReward(cap+0.001,season),30000);
}

const checkout={
 asOf:'2026-11-30',timelineSeason:1,passSeason:1,weaponSeason:1,phase:'season',seasonTiming:'week1',
 seasonCurrentWeek:1,event:'Bounty Hunter',nextSeasonDate:'unknown',weeks:2,boundedForecast:true,singleEW:true,
 amethyst:0,gold:10000,silver:0,vouchers:0,ammo:1000,coins:2000,weekly:0,tmPacks:40,
 shopSilver:0,shopGold:0,shopVouchers:0,shopAdvancedPass:0,shopPremiumPass:0,
 capSilver:0,capGold:0,capVoucher:0,shopTargets:{},bullseyeValue:135,bountyII:0,bountyIII:0,
 goldMode:'gold',goldDailyBudget:2500,
};
const passCosts=[
 ['hotDealsUseGold','hotDealsFunding','pass_heroPremium','heroPremium','premiumPass',1,2000],
 ['seasonPassUseGold','seasonPassFunding','pass_seasonAdvanced','seasonAdvanced','advancedPass',2,1000],
 ['weaponPassUseGold','weaponPassFunding','weaponTankPremium','weaponPremium','premiumPass',1,2000],
];
for(const [funding,mode,selection,id,voucher,count,cost] of passCosts){
 const selected={...checkout,[selection]:true,priorityOrder:[selection]};
 const row=plan=>plan.rows.find(item=>item.type==='pass'&&item.passId===id);
 const disabled=E.plan({...selected,[funding]:false});
 assert.equal(row(disabled)?.status,'Shortfall',funding+' blocks inventory Gold when unchecked');
 const cashDisabled=E.plan({...selected,[funding]:false,gold:0});
 assert.equal(row(cashDisabled)?.status,'Shortfall');
 assert.equal(cashDisabled.paidGold,0,funding+' also blocks cash purchases');
 const gold=E.plan({...selected,[funding]:true});
 assert.equal(row(gold)?.status,'Met');
 assert.equal(row(gold)?.gold,cost);
 for(const checked of [false,true]){
  const withVoucher=E.plan({...selected,[funding]:checked,[voucher]:count});
  assert.equal(row(withVoucher)?.status,'Met');
  assert.equal(row(withVoucher)?.passVoucherCount,count);
  assert.equal(row(withVoucher)?.gold,0,funding+' respects the voucher before Gold');
  assert.equal(withVoucher.end[voucher],0);
 }
 const stock=voucher==='advancedPass'?'shopAdvancedPass':'shopPremiumPass';
 const fromShop=E.plan({...selected,[funding]:false,[stock]:count,amethyst:count*(voucher==='advancedPass'?5000:20000)});
 assert.equal(row(fromShop)?.status,'Met');
 assert.equal(row(fromShop)?.passVoucherCount,count);
 assert.equal(row(fromShop)?.gold,0);

 const goldOnly=E.plan({...selected,[mode]:'gold',[funding]:false,[voucher]:count});
 assert.equal(row(goldOnly)?.status,'Met');
 assert.equal(row(goldOnly)?.gold,cost);
 assert.equal(goldOnly.end[voucher],count,mode+' reserves owned vouchers in Gold-only mode');
 const goldShortfall=E.plan({...selected,[mode]:'gold',goldMode:'free',gold:0,[voucher]:count});
 assert.equal(row(goldShortfall)?.status,'Shortfall');
 assert.match(row(goldShortfall)?.detail,/Needs [\d,]+ Gold/);
 assert(!/voucher/i.test(row(goldShortfall)?.detail));
 assert.equal(goldShortfall.end[voucher],count);

 const voucherOnly=E.plan({...selected,[mode]:'voucher',[funding]:true,[stock]:count,amethyst:count*20000});
 assert.equal(row(voucherOnly)?.status,'Met');
 assert.equal(row(voucherOnly)?.passVoucherCount,count);
 assert.equal(row(voucherOnly)?.gold,0);
 const voucherShortfall=E.plan({...selected,[mode]:'voucher',allowExtraGold:true});
 assert.equal(row(voucherShortfall)?.status,'Shortfall');
 assert.match(row(voucherShortfall)?.detail,/voucher/i);
 assert(!/Gold/.test(row(voucherShortfall)?.detail));
 assert.equal(voucherShortfall.paidGold,0);

 const eitherVoucher=E.plan({...selected,[mode]:'either',[funding]:false,[voucher]:count});
 assert.equal(row(eitherVoucher)?.passVoucherCount,count);
 const eitherGold=E.plan({...selected,[mode]:'either',[funding]:false});
 assert.equal(row(eitherGold)?.gold,cost);
}
const cashGoldOnly=E.plan({...checkout,pass_seasonAdvanced:true,seasonPassFunding:'gold',allowExtraGold:true,gold:0,advancedPass:2});
assert.equal(cashGoldOnly.rows.find(item=>item.type==='pass'&&item.passId==='seasonAdvanced')?.status,'Met');
assert(cashGoldOnly.paidGold>0);
assert.equal(cashGoldOnly.end.advancedPass,2);

const explanationSettings={...checkout,asOf:'2026-12-07',timelineSeason:6,passSeason:6,
 phase:'offseason',seasonTiming:'post',phaseWeek:3,event:'Glittering Market',weeks:2,finished:'no',
 gold:0,goldDailyBudget:null,goldWeeklyBudget:500,goldMonthlyBudget:500,
 pass_core:true,weeklyDays_core:'',priorityOrder:['pass_core'],
};
const monthlyGap=E.plan(explanationSettings).rows.find(row=>row.passId==='core'&&row.status==='Shortfall');
assert.equal(monthlyGap.date,'2026-12-14');
assert.match(monthlyGap.shortfallReason,/the monthly Gold budget/i);

const weeklyExplanation={...explanationSettings,asOf:'2026-12-19',event:'Bullseye',phaseWeek:4,weeks:1,
 goldMonthlyBudget:2000,pass_coin:true,weeklyDays_coin:'',priorityOrder:['pass_core','pass_coin']};
const weeklyGap=E.plan(weeklyExplanation).rows.find(row=>row.passId==='coin'&&row.status==='Shortfall');
assert.match(weeklyGap.shortfallReason,/the weekly Gold budget/i);

const reserveExplanation={...explanationSettings,asOf:'2026-12-19',event:'Bullseye',phaseWeek:4,weeks:1,
 gold:9500,vouchers:20,tmGoal:400,tmMode:'gold',priorityOrder:['tm400','tm200','pass_core']};
const reserveGap=E.plan(reserveExplanation).rows.find(row=>row.passId==='core'&&row.status==='Shortfall');
assert.match(reserveGap.shortfallReason,/higher-priority Total Mobilization/);

console.log('Current-period budgets reset correctly; Season 0 schedules known events; Gold-only, voucher-only, and either work in all three pass groups.');
