import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const ctx=vm.createContext({});for(const file of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);const E=ctx.CrystalEngine;
const base={asOf:'2026-11-30',phase:'offseason',event:'Glittering Market',nextSeasonDate:'unknown',finished:'yes',amethyst:0,silver:0,gold:0,vouchers:0,ammo:1000,coins:0,shopSilver:0,shopGold:0,shopVouchers:0,shopAdvancedPass:0,capSilver:0,capGold:0,capVoucher:0,tmPacks:40,tmMode:'save',weekly:0,bullseyeValue:100,bountyII:0,bountyIII:0,bountyGoldPremium:2,reward1000:false,mr4:false,mr5:false,remainingAmmo:0,remainingCoins:360,glitterGold200:0,glitterGold500:0,glitterGold1000:0,weeks:4,passSeason:5,boundedForecast:true,goldMode:'gold',goldWeeklyBudget:1000,priorityOrder:['bountyGoldPremium','tm','bull']};
function verify(result,cfg){let gold=cfg.gold;const dayTotals=new Map(),weekTotals=new Map(),monthTotals=new Map();for(const r of result.rows){if(r.paidGold){const d=E.date(r.date),w=E.iso(d-((new Date(d).getUTCDay()+6)%7)*86400000);for(const [map,key] of [[dayTotals,r.date],[weekTotals,w],[monthTotals,r.date.slice(0,7)]])map.set(key,(map.get(key)||0)+r.paidGold);if(r.type==='acquire_gold'){assert(ctx.ShopData.paidGoldPacks.some(p=>p.gold===r.paidGold));assert.equal(r.extraGold,r.paidGold*1.05);}}if(r.type==='acquire_gold')gold+=r.extraGold;if(r.type==='shop'&&r.item==='gold')gold+=r.quantity*500;if(['pass','event'].includes(r.type))gold-=r.gold||0;assert.equal(r.balance.gold,gold,r.date+' '+r.title);assert(gold>=0);}for(const [map,limit] of [[dayTotals,cfg.goldDailyBudget],[weekTotals,cfg.goldWeeklyBudget],[monthTotals,cfg.goldMonthlyBudget]])if(limit!=null&&limit!=='')assert([...map.values()].every(n=>n<=limit));assert.equal(result.end.gold,gold);assert.equal(result.paidGold,result.rows.reduce((n,r)=>n+(r.paidGold||0),0));}
let cfg={...base},r=E.plan(cfg);verify(r,cfg);assert.equal(r.paidGold,4000);assert.equal(r.extraGold,4200);assert.deepEqual([...new Set(Array.from(r.rows.filter(x=>x.type==='acquire_gold'),x=>x.date))],['2026-11-30','2026-12-07','2026-12-14','2026-12-21']);assert.equal(r.end.gold,200);
cfg={...base,goldDailyBudget:500};r=E.plan(cfg);verify(r,cfg);assert.equal(r.paidGold,4000);assert.equal(r.extraGold,4200);assert(r.rows.filter(x=>x.type==='acquire_gold').every(x=>x.paidGold===500&&x.bonusGold===25));
cfg={...base,weeks:1,bountyGoldPremium:0,gold:250,pass_coin:true,weeklyDays_coin:'',goldWeeklyBudget:null};r=E.plan(cfg);verify(r,cfg);assert.equal(r.paidGold,500);assert.equal(r.end.gold,275);assert.equal(r.rows.find(x=>x.type==='acquire_gold').paidGold,500);assert.equal(r.bonusGold,25);
cfg={...cfg,gold:0,goldMode:'free'};r=E.plan(cfg);verify(r,cfg);assert.equal(r.paidGold,0);assert.equal(r.passMisses,1);
const season={...base,phase:'season',seasonCurrentWeek:1,timelineSeason:1,passSeason:1,weaponSeason:1,weeks:1,finished:'no',bountyGoldPremium:0,pass_seasonAdvanced:true,advancedPass:2,goldMode:'free',priorityOrder:['pass_seasonAdvanced']};r=E.plan(season);assert.equal(r.passMisses,0);assert.equal(r.end.advancedPass,0);assert.equal(r.rows.find(x=>x.type==='pass').passVoucherCount,2);
r=E.plan({...season,advancedPass:1});assert.equal(r.passMisses,1);assert.equal(r.end.advancedPass,1);
r=E.plan({...season,advancedPass:1,shopAdvancedPass:1,amethyst:5000});assert.equal(r.passMisses,0);assert.equal(r.end.advancedPass,0);assert.equal(r.end.crystals,0);
assert.equal(ctx.ShopData.passes.find(x=>x.id==='seasonLuxury').gold,2000);
cfg={...season,pass_seasonAdvanced:false,advancedPass:0,seasonPack3:true,gold:3500};r=E.plan(cfg);verify(r,cfg);assert.equal(r.rows.filter(x=>x.type==='pass'&&x.status==='Met').length,3);assert.equal(r.end.gold,0);assert(r.rows.filter(x=>x.type==='pass').every(x=>x.date===cfg.asOf));
cfg={...cfg,gold:1000};r=E.plan(cfg);assert.equal(r.rows.filter(x=>x.type==='pass'&&x.status==='Met').length,1);assert(r.rows.some(x=>x.detail.includes('Earlier tiers')));
r=E.plan({...cfg,asOf:'2026-12-05'});assert.equal(r.rows.filter(x=>x.passId?.startsWith('seasonPack')).length,0);
r=E.plan({...cfg,asOf:'2026-12-04',gold:3500});assert.equal(r.rows.filter(x=>x.type==='pass'&&x.status==='Met').length,3);
assert.throws(()=>E.plan({...base,goldDailyBudget:1500,goldWeeklyBudget:1000}),/Daily/);assert.throws(()=>E.plan({...base,goldWeeklyBudget:750}),/multiple of 500/);
for(const monthly of [1000,2000,4000]){cfg={...base,goldMonthlyBudget:monthly};r=E.plan(cfg);verify(r,cfg);}
cfg={...base,event:'Bounty Hunter',finished:'no',weeks:1,bountyGoldPremium:0,bountyGoldLuxury:1,goldDailyBudget:2500,goldWeeklyBudget:5000,priorityOrder:['bountyGoldLuxury']};
r=E.plan(cfg);verify(r,cfg);
assert.equal(r.paidGold,5000);
assert.deepEqual(Array.from(r.rows.filter(x=>x.type==='acquire_gold'),x=>x.paidGold),[2500,2500]);
const fundedPack=r.rows.find(x=>x.type==='event'&&x.status==='Met'&&x.title.includes('Daily Luxury'));
assert(fundedPack);
for(const purchase of r.rows.filter(x=>x.type==='acquire_gold')){
 assert.equal(purchase.fundingGoal,'Daily Luxury Bounty Bullet Pack');
 assert.equal(purchase.neededBy,fundedPack.date);
 assert(purchase.date<=purchase.neededBy);
}
const takeAll={...base,weeks:1,shopTargets:{},goldMode:'free',bountyGoldPremium:0,pass_takeAll:true,
 priorityOrder:['pass_takeAll'],shopWeeklyTakeAll:1,amethyst:20000};
const bundlePass=result=>result.rows.find(row=>row.passId==='takeAll');
assert.equal(bundlePass(E.plan(takeAll)).status,'Shortfall');
const crystalBundle=E.plan({...takeAll,weeklyUseCrystalVoucher:true});
assert(crystalBundle.rows.some(row=>row.type==='shop'&&row.item==='weeklyTakeAll'&&row.spent===20000));
assert.equal(bundlePass(crystalBundle).passVoucherCount,1);
assert.equal(crystalBundle.end.crystals,0);
const goldBundle=E.plan({...takeAll,weeklyUseCrystalVoucher:true,gold:2000});
assert.equal(bundlePass(goldBundle).gold,2000);
assert.equal(goldBundle.end.crystals,20000);
const ownedVoucherBundle=E.plan({...takeAll,weeklyTakeAll:1,gold:2000});
assert.equal(bundlePass(ownedVoucherBundle).passVoucherCount,1);
assert.equal(ownedVoucherBundle.end.weeklyTakeAll,0);
assert.equal(ownedVoucherBundle.end.gold,2000);

const singleWeekly={...takeAll,pass_takeAll:false,pass_core:true,weeklyDays_core:'',weeklyTakeAll:1,
 gold:500,weeklyUseCrystalVoucher:true,priorityOrder:['pass_core']};
const singleVoucher=E.plan(singleWeekly);
const singlePurchase=bundlePass(singleVoucher);
assert.equal(singlePurchase.passVoucherCount,1);
assert.equal(singlePurchase.weeklyCoverageUntil.core,'2026-12-07');
assert.equal(singleVoucher.end.weeklyTakeAll,0);
assert.equal(singleVoucher.end.gold,500);
assert(!singleVoucher.rows.some(row=>row.passId==='core'),'The Take All voucher already covered the individual renewal.');

const staggeredWeekly={...singleWeekly,weeks:3,gold:2000,pass_coin:true,weeklyDays_coin:'',weeklyDays_core:2,
 priorityOrder:['pass_core','pass_coin']};
const staggeredPurchases=E.plan(staggeredWeekly).rows.filter(row=>row.type==='pass');
assert.deepEqual(Array.from(staggeredPurchases,row=>[row.passId,row.date,row.status]),[
 ['takeAll','2026-11-30','Met'],['coin','2026-12-07','Met'],['core','2026-12-10','Met'],
 ['coin','2026-12-14','Met'],['core','2026-12-17','Met'],
]);

const shiftedWeekly=E.plan({...staggeredWeekly,weeks:5,gold:0,amethyst:0,weekly:14000,shopTargets:{pw:1},
 shopWeeklyTakeAll:2,priorityOrder:['shopMonthly','pass_core','pass_coin']});
const laterBundle=shiftedWeekly.rows.find(row=>row.passId==='takeAll'&&row.date==='2026-12-17');
assert.equal(laterBundle.weeklyCoverageUntil.coin,'2026-12-24');
assert.deepEqual(Array.from(shiftedWeekly.rows.filter(row=>row.passId==='coin'&&row.date>laterBundle.date),row=>row.date),
 ['2026-12-24','2026-12-31'],'An expired pass renews from the later Take All purchase date.');

const noOwnedVoucher=E.plan({...singleWeekly,gold:0,weeklyTakeAll:0});
assert.equal(noOwnedVoucher.rows.find(row=>row.passId==='core').status,'Shortfall');
assert(!noOwnedVoucher.rows.some(row=>row.item==='weeklyTakeAll'),'The opt-in Crystal Shop purchase is limited to a selected Take All pass.');

const mixedCoverage={...takeAll,weeks:2,weeklyTakeAll:2,weeklyDays_core:2,weeklyDays_parts:0,
 weeklyDays_components:3,weeklyDays_exp:6,weeklyDays_coin:1,weeklyDays_takeAll:99};
const renewals=E.plan(mixedCoverage).rows.filter(row=>row.passId==='takeAll');
assert.deepEqual(Array.from(renewals,row=>row.date),['2026-12-01','2026-12-08']);
assert.deepEqual({...renewals[0].weeklyCoverageUntil},{core:'2026-12-10',parts:'2026-12-08',components:'2026-12-11',exp:'2026-12-14',coin:'2026-12-09'});
assert.equal(renewals[1].coverageUntil,'2026-12-15');
assert.equal(renewals[1].weeklyCoverageUntil.exp,'2026-12-21');

const lateWeekly={
 ...base,asOf:'2026-12-19',seasonTiming:'post',phaseWeek:4,event:'Bullseye',timelineSeason:6,passSeason:6,
 weeks:1,finished:'no',bountyGoldPremium:0,gold:9500,vouchers:20,tmGoal:400,tmMode:'gold',shopTargets:{},
 glitterSix:false,pass_core:true,weeklyDays_core:'',priorityOrder:['tm400','tm200','pass_core'],
 goldWeeklyBudget:500,goldMonthlyBudget:1000,
};
const budgetedRenewal=E.plan(lateWeekly);
verify(budgetedRenewal,lateWeekly);
assert.equal(budgetedRenewal.rows.find(row=>row.passId==='core').status,'Met');
assert.equal(budgetedRenewal.paidGold,500);
assert.equal(budgetedRenewal.end.gold,9525,'Reserve owned Gold and make the later milestone affordable with the other 500 of the monthly budget.');
const tightRenewal=E.plan({...lateWeekly,goldMonthlyBudget:500});
assert.equal(tightRenewal.rows.find(row=>row.passId==='core').status,'Shortfall');
assert.equal(tightRenewal.paidGold,0,'Keep the only affordable Gold pack for higher-priority Mobilization.');

const latePremium={...lateWeekly,gold:11000,pass_core:false,pass_dronePremium:true,hotDealsFunding:'gold',
 priorityOrder:['tm400','tm200','pass_dronePremium']};
const budgetedPremium=E.plan(latePremium);
verify(budgetedPremium,latePremium);
assert.equal(budgetedPremium.rows.find(row=>row.passId==='dronePremium').status,'Met');
assert.equal(budgetedPremium.paidGold,500,'A small top-up can fund part of a 2,000-Gold pass while preserving the higher-priority milestone.');
assert.equal(budgetedPremium.end.gold,9525);

console.log('Paid purchases: indivisible direct payments, budget-aware bonus pack sizes, chronological balances, budget periods, sequential seasonal tiers, availability and two-voucher redemption passed.');
