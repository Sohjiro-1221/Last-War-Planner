import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['shop-data.js','engine.js','timeline-update.js']){
 vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),context);
}
const {CrystalEngine:engine,TimelineUpdate:update}=context;
assert.equal(update.gameDate(Date.parse('2026-12-06T00:00:00Z')),'2026-12-05');
assert.equal(update.gameDate(Date.parse('2026-12-06T01:59:59.999Z')),'2026-12-05');
assert.equal(update.gameDate(Date.parse('2026-12-06T02:00:00Z')),'2026-12-06');
assert.equal(update.gameDate(Date.parse('2027-01-01T01:59:59Z')),'2026-12-31');
assert.equal(update.gameDate(Date.parse('2026-12-05T21:00:00-05:00')),'2026-12-06');
assert.equal(update.nextGameReset(Date.parse('2026-12-06T01:59:59Z')),Date.parse('2026-12-06T02:00:00Z'));
assert.equal(update.nextGameReset(Date.parse('2026-12-06T02:00:00Z')),Date.parse('2026-12-07T02:00:00Z'));
const base={
 asOf:'2026-12-30',phase:'offseason',seasonTiming:'post',phaseWeek:2,timelineSeason:6,passSeason:6,
 event:'Bounty Hunter',nextSeasonDate:'2027-01-18',weeks:4,boundedForecast:true,
 amethyst:10000,gold:1000,silver:0,coins:0,ammo:0,vouchers:0,shopGold:2,shopSilver:50,shopVouchers:20,
 capSilver:50,capGold:24,capVoucher:20,shopTargets:{},weekly:0,tmPacks:40,bullseyeValue:135,
 goldDailyBudget:1000,goldWeeklyBudget:2000,goldMonthlyBudget:5000,goldWeeklyLeft:1500,
};
const rows=[
 {type:'income',date:'2026-12-31',balance:{crystals:19000,gold:1000}},
 {type:'reset',date:'2027-01-01',balance:{crystals:19000,gold:1000}},
 {type:'shop',date:'2027-01-02',item:'gold',quantity:1,balance:{crystals:14000,gold:1500}},
 {type:'acquire_gold',date:'2027-01-02',paidGold:500,balance:{crystals:14000,gold:2025}},
 {type:'vip_pack',date:'2027-01-02',vipLevel:1,status:'Met',balance:{crystals:14000,gold:1525}},
 {type:'pass',date:'2027-01-02',passId:'takeAll',status:'Met',coverageUntil:'2027-01-09',balance:{crystals:14000,gold:1025}},
 {type:'event',date:'2027-01-03',status:'Met',balance:{crystals:0,gold:1000}},
];
const display=rows.map(row=>({...row,reviewRows:[row]}));
const today='2027-01-02',review=update.reviewRows(base,rows,display,today);
assert.equal(review.length,6);
assert(review[0].automatic&&!review[0].actionable);
assert(!review[1].actionable&&!review[1].automatic);
const unchecked=update.collectReview(base,review,new Set(),today);
assert.equal(unchecked.values.amethyst,19000);
assert.equal(unchecked.values.gold,1000);
assert.equal(unchecked.remaining.shopGold,24);
const checked=update.collectReview(base,review,new Set([0,2,3,4,5]),today);
assert.equal(checked.values.amethyst,14000);
assert.equal(checked.values.gold,1025);
assert.equal(checked.remaining.shopGold,23);
assert.deepEqual(Array.from(checked.vipBought),[1]);
assert.equal(checked.days.weeklyDays_takeAll,6);
assert.equal(checked.days.weeklyDays_core,6);
assert.equal(checked.budgets.goldDailyLeft,500);
assert.equal(checked.budgets.goldWeeklyLeft,1000);
assert.equal(checked.budgets.goldMonthlyLeft,4500);

const collections=[
 {type:'coin_income',date:'2027-01-02',balance:{crystals:10000,gold:1000,coins:60}},
 {type:'ammo_income',date:'2027-01-02',balance:{crystals:10000,gold:1000,coins:60,ammo:22}},
 {type:'coin_income',date:'2027-01-03',balance:{crystals:10000,gold:1000,coins:120,ammo:22}},
];
const collectionsReview=update.reviewRows(base,collections,collections.map(row=>({...row,reviewRows:[row]})),today);
assert(collectionsReview.every(group=>group.automatic&&!group.actionable));
const collected=update.collectReview(base,collectionsReview,new Set(),today);
assert.equal(collected.values.coins,60);
assert.equal(collected.values.ammo,22);

const pre=update.collectReview(base,[],new Set(),'2027-01-13').position;
assert.equal(pre.seasonTiming,'pre2');
assert.equal(pre.passSeason,6);
const next=update.collectReview(base,[],new Set(),'2027-01-25').position;
assert.equal(next.seasonTiming,'week2');
assert.equal(next.passSeason,7);
const post=update.collectReview(base,[],new Set(),'2027-03-15').position;
assert.equal(post.seasonTiming,'post');
assert.equal(post.phaseWeek,1);

const active={
 ...base,asOf:'2026-12-06',phase:'season',seasonTiming:'week3',seasonCurrentWeek:3,event:'Glittering Market',
 weeks:1,nextSeasonDate:'unknown',amethyst:0,gold:0,silver:0,coins:330,glitterII:6,mr4:true,reward1000:true,
 priorityOrder:['glitter4','glitterSix'],pass_overlordAdvanced:true,
 completedActions:{passes:{'overlordAdvanced@2026-11-30':'2026-12-06'},progress:{start:'2026-12-01',valueII:6,coinsSpent:900,mythics:3}},
};
assert(!engine.passSchedule(active,engine.schedule(active)).items.some(row=>row.id==='overlordAdvanced'));
const market=engine.plan(active).rows.find(row=>row.type==='event'&&row.event==='Glittering Market');
assert.equal(market.existingMythics,3);
assert.equal(market.glitterPacks.valueII,0);
assert.equal(market.coinsSpent,300);
assert.equal(market.mr,1);
console.log('Today review applies only checked movements and carries over stock, budgets, passes, and event progress.');
