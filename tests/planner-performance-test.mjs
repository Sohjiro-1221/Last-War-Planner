import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const c=vm.createContext({});for(const f of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('../dist/'+f,import.meta.url),'utf8'),c);
c.cfg={asOf:'2026-11-30',phase:'season',seasonCurrentWeek:1,seasonTiming:'week1',timelineSeason:6,passSeason:6,weaponSeason:6,nextSeasonDate:'unknown',finished:'no',amethyst:100000,silver:0,gold:0,vouchers:20,ammo:135,coins:0,shopSilver:50,shopGold:24,shopVouchers:20,capSilver:50,capGold:24,capVoucher:20,tmPacks:40,weekly:100000,bullseyeValue:135,bountyII:6,bountyIII:6,bountyGoldPremium:2,bountyGoldLuxury:2,glitterII:6,glitterIII:0,glitterPackTargets:{},glitterBuyGoal:5000,earlyPurchases:true,shopDiamonds:80,shopTargets:{s:0,g:24,v:20,pw:0,pa:0,pp:0,d:0},reward1000:true,mr4:true,mr5:true,remainingAmmo:110,remainingCoins:360,weeks:12,boundedForecast:true,goldMode:'gold',goldWeeklyBudget:1000,pass_monthly:true,monthlyDaysLeft:'',pass_takeAll:true,weeklyDays_takeAll:'',pass_heroPremium:true,pass_overlordPremium:true,pass_dronePremium:true,pass_seasonAdvanced:true,pass_seasonLuxury:true,seasonPack4:true,flexiblePasses:true};
const weeks=process.argv.includes('--extended')?20:12;
c.cfg.weeks=weeks;
c.cfg.reward1000=false;
c.cfg.mr4=false;
c.cfg.mr5=false;
c.cfg.priorityOrder=Array.from(c.CrystalEngine.priorityGoals(c.cfg),g=>g.id);
const start=performance.now();
vm.runInContext('result=CrystalEngine.plan(cfg)',c,{timeout:45000});
assert(c.result.rows.length>0);
const resources=['crystals','silver','gold','vouchers','coins','ammo'];
assert(c.result.rows.every(row=>resources.every(key=>row.balance[key]>=0)));
for(const key of resources)assert.equal(c.result.rows.at(-1).balance[key],c.result.end[key]);
const spendingByWeek=new Map();
for(const purchase of c.result.cashPurchases){
 const date=new Date(purchase.date+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
 const monday=date.toISOString().slice(0,10);
 spendingByWeek.set(monday,(spendingByWeek.get(monday)||0)+purchase.paid);
}
assert([...spendingByWeek.values()].every(total=>total<=c.cfg.goldWeeklyBudget));
console.log('Busy '+weeks+'-week forecast finished in '+((performance.now()-start)/1000).toFixed(2)+'s.');
