import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../dist/shop-data.js',import.meta.url),'utf8'),c);vm.runInContext(fs.readFileSync(new URL('../dist/engine.js',import.meta.url),'utf8').replace('root.CrystalEngine={','root.CrystalEngine={cashRoom,reserveCash,'),c);const E=c.CrystalEngine;
const cfg={asOf:'2026-11-30',goldDailyBudget:1000,goldWeeklyBudget:2000,goldMonthlyBudget:5000,goldDailyLeft:0,goldWeeklyLeft:500,goldMonthlyLeft:0};
assert.equal(E.cashRoom(cfg,[],E.date('2026-11-30')),0);assert.equal(E.cashRoom(cfg,[],E.date('2026-12-01')),500);assert.equal(E.cashRoom(cfg,[],E.date('2026-12-07')),1000);
assert.equal(E.reserveCash(cfg,[],500,E.date('2026-12-02')),'2026-12-01');assert.equal(E.reserveCash({...cfg,goldDailyBudget:null,goldWeeklyBudget:null,goldMonthlyBudget:null},[],500,E.date('2026-11-30')),null);
const zero={asOf:'2026-11-30',timelineSeason:0,passSeason:0,phase:'offseason',seasonTiming:'none',event:'Bounty Hunter',nextSeasonDate:'2026-12-14',weeks:14};
const schedule=E.schedule(zero);assert(schedule.events.every(x=>x.start>=E.date('2026-12-14')));assert.equal(schedule.events[0].name,'Bounty Hunter');assert.equal(E.iso(schedule.events[0].start),'2026-12-22');
const passes=E.passSchedule({...zero,pass_seasonAdvanced:true},schedule);assert.equal(E.iso(passes.items.find(x=>x.id==='seasonAdvanced').day),'2026-12-14');
assert.equal(E.schedule({...zero,nextSeasonDate:'unknown'}).events.length,0);

const checkout={
 asOf:'2026-11-30',timelineSeason:1,passSeason:1,weaponSeason:1,phase:'season',seasonTiming:'week1',
 seasonCurrentWeek:1,event:'Bounty Hunter',nextSeasonDate:'unknown',weeks:2,boundedForecast:true,singleEW:true,
 amethyst:0,gold:10000,silver:0,vouchers:0,ammo:1000,coins:2000,weekly:0,tmPacks:40,
 shopSilver:0,shopGold:0,shopVouchers:0,shopAdvancedPass:0,shopPremiumPass:0,
 capSilver:0,capGold:0,capVoucher:0,shopTargets:{},bullseyeValue:135,bountyII:0,bountyIII:0,
 goldMode:'gold',goldDailyBudget:2500,
};
const passCosts=[
 ['hotDealsUseGold','pass_heroPremium','heroPremium','premiumPass',1,2000],
 ['seasonPassUseGold','pass_seasonAdvanced','seasonAdvanced','advancedPass',2,1000],
 ['weaponPassUseGold','weaponTankPremium','weaponPremium','premiumPass',1,2000],
];
for(const [funding,selection,id,voucher,count,cost] of passCosts){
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
}
console.log('Current-period budgets reset correctly; Season 0 schedules known events; all three pass groups honor voucher-first funding switches.');
