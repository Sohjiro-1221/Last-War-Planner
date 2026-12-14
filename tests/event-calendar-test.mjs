import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const ctx=vm.createContext({});for(const file of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);const E=ctx.CrystalEngine;
const base={asOf:'2026-11-30',phase:'offseason',event:'Glittering Market',nextSeasonDate:'unknown',finished:'no',amethyst:0,silver:250000,gold:100000,vouchers:40,ammo:0,coins:0,shopSilver:0,shopGold:0,shopVouchers:0,capSilver:0,capGold:0,capVoucher:0,tmPacks:40,tmMode:'gold',weekly:0,bullseyeValue:100,bountyII:6,bountyIII:0,reward1000:false,mr4:false,mr5:false,remainingAmmo:110,remainingCoins:360,weeks:1,passSeason:5,boundedForecast:true,goldMode:'gold',glitterII:0,glitterIII:0,glitterBuyGoal:4000,priorityOrder:['glitterBuy'],earlyPurchases:true,dailyAmmo:true};
let r=E.plan(base),daily=r.rows.filter(x=>x.type==='coin_income');
assert.deepEqual(Array.from(daily,x=>x.date),['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06']);
let ev=r.rows.find(x=>x.type==='event');assert.equal(ev.coinsAcquired,ev.coinsBought+360);assert(ev.coinsBought>=3640);assert.equal(r.end.coins,ev.coinsAcquired);
for(const name of ['Bounty Hunter','Glittering Market','Total Mobilization','Bullseye']){r=E.plan({...base,event:name,glitterBuyGoal:0,priorityOrder:[]});ev=r.rows.find(x=>x.type==='event');assert.equal(ev.start,'2026-12-01',name);assert.equal(ev.end,name==='Bullseye'?'2026-12-05':'2026-12-06',name);for(const row of r.rows.filter(x=>['event','event_purchase'].includes(x.type)))assert(row.date>='2026-12-01',name+' purchase before Tuesday');if(name==='Bullseye')assert.equal(r.end.ammo+(ev.ammoUsed||0),110);}
r=E.plan({...base,asOf:'2026-12-03',coins:180});daily=r.rows.filter(x=>x.type==='coin_income');assert.deepEqual(Array.from(daily,x=>x.date),['2026-12-04','2026-12-05','2026-12-06']);assert.equal(r.end.coins,r.rows.find(x=>x.type==='event').coinsBought+360);
console.log('Tuesday event windows, daily Glitter Coins, buying totals and current-day carryover passed.');
for(const [event,key,expected] of [['Glittering Market','coins',360],['Bullseye','ammo',110]]){const completed=E.plan({...base,event,finished:'yes'});assert.equal(completed.end[key],expected);assert(completed.rows.filter(x=>x.type==='event').every(x=>x.status==='Finished'));}
const goals=E.priorityGoals({...base,seasonPack1:true,seasonPack2:true,seasonPack3:true});assert.equal(goals.filter(x=>x.id==='seasonPacks').length,1);assert(!goals.some(x=>/^seasonPack[1-4]$/.test(x.id)));assert(goals.find(x=>x.id==='bull').label.includes('2 Mythic Blueprints'));assert(!goals.some(x=>/equivalents|baseline/.test(x.label)));
console.log('Completed events keep daily rewards; season tiers share one priority.');
const incomeConfig={...base,asOf:'2026-11-29',weeks:2,event:'Bullseye',finished:'yes',sixDayIncome:true,factory:700,weeklyBoss:10000,weeklyAllianceCelebration:4000,weekly:68700};
const incomePlan=E.plan(incomeConfig);
const monday=incomePlan.rows.filter(x=>x.type==='income'&&x.date==='2026-11-30');assert.deepEqual(Array.from(monday,x=>x.source),['Weekly Boss Damage','VS Chests + Daily Attack Chest + Factory Production']);assert.equal(monday.reduce((n,x)=>n+x.income,0),19100);
assert(!incomePlan.rows.some(x=>x.weekPasses?.includes('Special Training Pass')));
assert(r.rows.filter(x=>x.type==='ammo_income').every(x=>x.title==='Collect 22 Ammo'));

const sundays=incomePlan.rows.filter(x=>x.source==='Weekly Alliance Celebration');
assert.deepEqual(Array.from(sundays,x=>[x.date,x.income]),[['2026-12-06',4000]]);
const sunday=incomePlan.rows.filter(x=>x.type==='income'&&x.date==='2026-12-06');
assert.deepEqual(Array.from(sunday,x=>[x.source,x.income]),[['Weekly Alliance Celebration',4000],['Factory Production',100]]);
assert.equal(E.incomeBetween(incomeConfig,E.date('2026-12-05'),E.date('2026-12-06'))/7,4100);
assert.equal(E.incomeBetween(incomeConfig,E.date('2026-11-29'),E.date('2026-12-06'))/7,68700);
assert.equal(incomePlan.end.crystals,68700);
console.log('Sunday Alliance Celebration is counted in both the timeline and forecast income.');

const bossRollover={...incomeConfig,weeks:4,nextSeasonDate:'2026-12-07',nextSeasonWeeklyBoss:9300};
const rolloverPlan=E.plan(bossRollover);
const bossRewards=rolloverPlan.rows.filter(row=>row.source==='Weekly Boss Damage');
assert.deepEqual(Array.from(bossRewards,row=>[row.date,row.income]),[
 ['2026-11-30',10000],['2026-12-07',9300],['2026-12-14',9300],
]);
assert.equal(E.incomeUnits(bossRollover,E.date('2026-12-07'))/7,18400);
assert.equal(E.incomeBetween(bossRollover,E.date('2026-12-04'),E.date('2026-12-08'))/7,40700);
const projectedIncome=E.incomeBetween(bossRollover,E.date('2026-11-29'),E.date('2026-12-20'))/7;
assert.equal(projectedIncome,68700+68000*2);
assert.equal(rolloverPlan.rows.filter(row=>row.type==='income').reduce((sum,row)=>sum+row.income,0),projectedIncome);
assert.equal(E.incomeUnits({...bossRollover,nextSeasonWeeklyBoss:0},E.date('2026-12-07'))/7,9100);
console.log('Weekly Boss Damage changes across a known season boundary in daily and projected income.');
