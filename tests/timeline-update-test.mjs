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
assert(!Object.hasOwn(checked.days,'weeklyDays_takeAll'));
assert.equal(checked.days.weeklyDays_core,6);
assert.equal(checked.budgets.goldDailyLeft,500);
assert.equal(checked.budgets.goldWeeklyLeft,1000);
assert.equal(checked.budgets.goldMonthlyLeft,4500);

const mixedCoverage={...base,pass_takeAll:true,weeklyDays_core:5,weeklyDays_coin:0,monthlyDaysLeft:7};
const extended=update.collectReview(mixedCoverage,review,new Set([5]),today);
assert.equal(extended.days.weeklyDays_core,9,'Take All adds seven days to an existing pass');
assert.equal(extended.days.weeklyDays_coin,6,'An expired weekly pass starts a new seven-day period');
assert.equal(extended.days.weeklyDays_parts,6,'An unowned weekly pass starts a new seven-day period');
assert.equal(extended.days.monthlyDaysLeft,4,'Take All leaves the Monthly Pass coverage as entered');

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

const bountyStart='2026-12-29',bountyEnd='2027-01-03';
const bountyBase={...base,silver:10000,gold:6000,bountyBullets:400,completedActions:{progress:{
 start:bountyStart,bountyShots:300,bountyVoucherPacks:1,bountyPacksDate:base.asOf,bountyPacksToday:{voucherV:1},
}}};
const bountyBalance={crystals:10000,gold:6000,silver:10000,bountyBullets:400};
const bountyWindow={event:'Bounty Hunter',start:bountyStart,end:bountyEnd};
const bountyRows=[
 {type:'bounty_income',date:'2026-12-31',...bountyWindow,bountyFreeBullets:100,bountyBlitzBullets:80,bountyBlitzSilver:5000,
  balance:{...bountyBalance,silver:15000,bountyBullets:580}},
 {type:'event',date:'2026-12-31',...bountyWindow,status:'Met',bountyVoucherPacks:2,bountyVoucherCount:120,
  balance:{...bountyBalance,silver:5000,bountyBullets:580}},
 {type:'bounty_income',date:today,...bountyWindow,bountyFreeBullets:100,bountyBlitzBullets:80,bountyBlitzSilver:5000,
  balance:{...bountyBalance,bountyBullets:760}},
 {type:'event',date:today,...bountyWindow,status:'Met',bountyPacks:{goldPremium:1},
  balance:{...bountyBalance,gold:4000,bountyBullets:960}},
 {type:'event',date:today,...bountyWindow,status:'Met',bountyVoucherPacks:1,bountyVoucherCount:60,
  balance:{...bountyBalance,gold:4000,silver:5000,bountyBullets:960}},
 {type:'event',date:today,...bountyWindow,status:'Met',bountyPacks:{valueII:1},
  balance:{...bountyBalance,gold:4000,silver:0,bountyBullets:1040}},
 {type:'event',date:today,...bountyWindow,status:'Met',bountyBulletsShot:700,bountyBulletTotal:1000,bountyGoal:1000,
  balance:{...bountyBalance,gold:4000,silver:0,bountyBullets:340}},
];
const bountyReview=update.reviewRows(bountyBase,bountyRows,bountyRows.map(row=>({...row,reviewRows:[row]})),today);
assert.deepEqual(Array.from(bountyReview,group=>group.automatic),[true,false,true,false,false,false,false]);
const bountyCollected=update.collectReview(bountyBase,bountyReview,new Set(),today);
assert.equal(bountyCollected.values.bountyBullets,760);
assert.equal(bountyCollected.values.silver,20000);
assert.equal(bountyCollected.carry.progress.bountyShots,300);
const bountyBought=update.collectReview(bountyBase,bountyReview,new Set([1,3,4,5]),today);
assert.equal(bountyBought.values.bountyBullets,1040);
assert.equal(bountyBought.values.silver,0);
assert.equal(bountyBought.currentEventStatus,'partial','Bounty purchases do not complete the event');
const bountyFinished=update.collectReview(bountyBase,bountyReview,new Set([1,3,4,5,6]),today);
const bountyProgress=bountyFinished.carry.progress;
assert.equal(bountyFinished.values.bountyBullets,340);
assert.equal(bountyFinished.currentEventStatus,'complete');
assert.equal(bountyProgress.bountyShots,1000);
assert.equal(bountyProgress.bountyValueII,1);
assert.equal(bountyProgress.bountyGoldPremium,1);
assert.equal(bountyProgress.bountyVoucherPacks,4);
assert.equal(bountyProgress.bountyPacksToday.goldPremium,1);
assert.equal(bountyProgress.bountyPacksToday.voucherV,1);
assert.equal(bountyProgress.bountyPacksDate,today);
assert.equal(update.eventPackValue(bountyProgress,'bountyGoldPremium',today),1);
const rolledBounty=update.collectReview({...bountyBase,asOf:today,completedActions:bountyFinished.carry},[],new Set(),bountyEnd);
assert.equal(rolledBounty.carry.progress.bountyPacksDate,undefined);
assert.equal(rolledBounty.carry.progress.bountyPacksToday,undefined);
assert.equal(rolledBounty.carry.progress.bountyVoucherPacks,4);
assert.equal(update.eventPackValue(rolledBounty.carry.progress,'bountyGoldPremium',bountyEnd),0);
assert.equal(update.eventPackValue(rolledBounty.carry.progress,'bountyGoldPremium',today),1);

const dailyPack=engine.eventProgressPacks['Bounty Hunter'].find(pack=>pack.id==='bountyGoldPremium');
const merchantPack=engine.eventProgressPacks['Bounty Hunter'].find(pack=>pack.id==='bountyVoucherPacks');
assert.equal(update.eventPackLimit(dailyPack),1);
assert.equal(update.eventPackLimit(merchantPack),18);
const dailyProgress=rolledBounty.carry.progress;
update.setEventPackValue(dailyProgress,'bountyGoldPremium',bountyEnd,1);
update.setEventPackValue(dailyProgress,'bountyGoldPremium',bountyEnd,1);
assert.equal(dailyProgress.bountyGoldPremium,2,'Saving the same day twice does not double count a daily pack');
update.setEventPackValue(dailyProgress,'bountyGoldPremium',today,0);
assert.equal(dailyProgress.bountyGoldPremium,1,'Changing an earlier day only updates that purchase');
assert.equal(update.eventPackValue(dailyProgress,'bountyGoldPremium',bountyEnd),1);
assert.equal(update.eventPackValue(dailyProgress,'bountyGoldPremium',today),0);
const projectedDay=update.readActivity(JSON.stringify({progress:dailyProgress}),today).progress;
assert.equal(projectedDay.bountyPacksToday.goldPremium,0);
assert.equal(projectedDay.bountyPacksDate,today);
const undatedPurchase={start:bountyStart,bountyGoldLuxury:1};
assert.equal(update.eventPackValue(undatedPurchase,'bountyGoldLuxury',bountyStart),1);
assert.equal(update.eventPackValue(undatedPurchase,'bountyGoldLuxury',today),0);
update.setEventPackValue(dailyProgress,4,bountyEnd,2);
assert.equal(update.eventPackValue(dailyProgress,4,bountyEnd),2);

const packOnlyBounty={...bountyBase,currentEventStatus:'none',completedActions:{progress:{start:bountyStart,bountyValueII:4,bountyShots:300}}};
const packOnlyReview=update.collectReview(packOnlyBounty,[],new Set(),today);
assert.equal(packOnlyReview.currentEventStatus,'none');
assert.equal(packOnlyReview.carry.progress.bountyValueII,4,'Pack purchases survive a calendar update without reward progress');
assert.equal(packOnlyReview.eventProgress[0].value,'','Sync does not restore skipped reward progress');

assert(update.mallPassSelected({pass_monthly:true,pass_takeAll:true},'monthly'));
assert(!update.mallPassSelected({pass_takeAll:true},'takeAll'));
assert(update.weeklyPassIds.every(id=>update.mallPassSelected({pass_takeAll:true},id)));
assert(update.mallPassSelected({pass_core:true},'core'));

const legacyBull=update.readActivity(JSON.stringify({progress:{start:bountyStart,ammoUsed:35}})).progress;
assert.equal(legacyBull.ammoUsed,35);
assert.equal(legacyBull.roundsFinished,undefined,'Legacy Ammo usage is not overridden by round zero');
const zeroRounds=update.readActivity(JSON.stringify({progress:{start:bountyStart,roundsFinished:0}})).progress;
assert.equal(zeroRounds.roundsFinished,0);

const bullSettings={...base,event:'Bullseye',currentEventStatus:'partial',bullCurrentRound:8,silver:5000,ammo:40};
const bullWindow={event:'Bullseye',start:bountyStart,end:today};
const bullRows=[
 {type:'event_purchase',date:today,...bullWindow,status:'Met',silver:5000,balance:{crystals:10000,gold:1000,ammo:50}},
 {type:'event',date:today,...bullWindow,status:'Met',ammoUsed:40,roundsFinished:20,balance:{crystals:10000,gold:1000,ammo:10}},
];
const bullReview=update.reviewRows(bullSettings,bullRows,bullRows.map(row=>({...row,reviewRows:[row]})),today);
const bullPacks=update.collectReview(bullSettings,bullReview,new Set([0]),today);
assert.equal(bullPacks.currentEventStatus,'partial');
assert.deepEqual(Array.from(bullPacks.eventProgress,item=>[item.field,item.value]),[['bullCurrentRound',8]]);
assert.equal(bullPacks.carry.progress.roundsFinished,7);
assert.equal(bullPacks.carry.progress.ammoPacks,1);
const bullComplete=update.collectReview(bullSettings,bullReview,new Set([0,1]),today);
assert.equal(bullComplete.currentEventStatus,'complete');
assert.equal(bullComplete.carry.progress.ammoUsed,40);
assert.equal(bullComplete.carry.progress.roundsFinished,20);
const nextHunt=update.collectReview(bullSettings,[],new Set(),'2027-01-13');
assert.equal(nextHunt.currentEventStatus,'none');

const mobSettings={...base,event:'Total Mobilization',gold:10000,currentEventStatus:'partial',mobCurrentCouponsBought:200,
 completedActions:{progress:{start:bountyStart, couponsSpent:40,couponsOnHand:160,mobilizationPacks:[0,0,0,0,1]}}};
const mobRow={type:'event',event:'Total Mobilization',date:today,start:bountyStart,end:bountyEnd,status:'Met',
 couponsPurchased:200,couponsSpent:520,couponsUsedFromInventory:160,mobilizationPacks:[0,0,0,0,1],balance:{crystals:10000}};
const mobReview=update.reviewRows(mobSettings,[mobRow],[{...mobRow,reviewRows:[mobRow]}],today);
const mobComplete=update.collectReview(mobSettings,mobReview,new Set([0]),today);
assert.equal(mobComplete.currentEventStatus,'complete');
assert.equal(mobComplete.eventProgress[0].field,'mobCurrentCouponsBought');
assert.equal(mobComplete.eventProgress[0].value,400);
assert.equal(mobComplete.carry.progress.couponsSpent,560);
assert.equal(mobComplete.carry.progress.couponsOnHand,0);
assert.equal(mobComplete.carry.progress.mobilizationPacks[4],2);
const extraPackMiss={...mobRow,status:'Shortfall',mobilizationMilestoneMet:true,mobilizationMissingPacks:[1,0,0,0,0]};
const extraPackReview=update.reviewRows(mobSettings,[extraPackMiss],[{...extraPackMiss,reviewRows:[extraPackMiss]}],today);
const savedMilestone=update.collectReview({...mobSettings,tmMode:'save'},extraPackReview,new Set([0]),today);
assert.equal(savedMilestone.carry.tmLastEvent,bountyStart,'A funded milestone starts the savings cycle even when extra packs are short');
assert.equal(savedMilestone.currentEventStatus,'partial');
const savedAllMilestones=update.readActivity(JSON.stringify({progress:{start:bountyStart,mobilizationPacks:[0,0,0,2,2],mobilizationVouchersUsed:60}}));
assert.equal(savedAllMilestones.progress.mobilizationVouchersUsed,60,'A six-hundred-Coupon voucher purchase survives saving and loading');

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
const baseGoal={...active,coins:1500,currentEventStatus:'none',glitterPurchaseGoal:'enchantedFungus',completedActions:{}};
const collectMarket={type:'event_purchase',event:'Glittering Market',date:baseGoal.asOf,start:'2026-12-01',status:'Purchased',
 glitterPacks:{valueII:1},coinsBought:80,balance:{coins:1580}};
const buyBase={type:'event',event:'Glittering Market',date:baseGoal.asOf,start:'2026-12-01',status:'Shortfall',
 glitterBasePurchased:'enchantedFungus',coinsBought:80,coinsSpent:1500,balance:{coins:80}};
const baseRows=[collectMarket,buyBase];
const baseReview=update.reviewRows(baseGoal,baseRows,baseRows.map(row=>({...row,reviewRows:[row]})),baseGoal.asOf);
const packsOnly=update.collectReview(baseGoal,baseReview,new Set([0]),baseGoal.asOf);
assert.equal(packsOnly.values.coins,1580);
assert.deepEqual(Array.from(packsOnly.glitterBasesBought),[]);
assert.deepEqual(Array.from(packsOnly.carry.glitterBasesBought),[]);
assert.equal(packsOnly.carry.progress.glitterBasePurchased,undefined);
assert.equal(packsOnly.eventProgress[0].field,'glitterCurrentCoinsBought');
assert.equal(packsOnly.eventProgress[0].label,'Glitter Coins Bought');
assert.equal(packsOnly.eventProgress[0].value,440);
const spentOnly=update.collectReview(baseGoal,baseReview,new Set([1]),baseGoal.asOf);
assert.equal(spentOnly.eventProgress[0].value,360,'Unchecked packs add nothing to the acquisition total.');
const acquiredBase=update.collectReview(baseGoal,baseReview,new Set([0,1]),baseGoal.asOf);
assert.equal(acquiredBase.values.coins,80);
assert.deepEqual(Array.from(acquiredBase.glitterBasesBought),['enchantedFungus']);
assert.equal(acquiredBase.carry.progress.coinsSpent,1500);
assert.equal(acquiredBase.eventProgress[0].value,440,'Spending coins leaves the acquisition total unchanged.');
const mergedReview=update.reviewRows(baseGoal,baseRows,[{...buyBase,reviewRows:baseRows}],baseGoal.asOf);
const mergedPurchase=update.collectReview(baseGoal,mergedReview,new Set([0]),baseGoal.asOf);
assert.equal(mergedPurchase.eventProgress[0].value,440,'A merged market row counts each pack purchase once.');
const restoredBase=update.readActivity(JSON.stringify(acquiredBase.carry),baseGoal.asOf);
assert.equal(restoredBase.progress.glitterBasePurchased,'enchantedFungus');
assert.deepEqual(Array.from(restoredBase.glitterBasesBought),['enchantedFungus']);
const pastMarket=update.collectReview(baseGoal,baseReview,new Set([0,1]),'2026-12-07');
assert.equal(pastMarket.carry.progress,null);
assert.deepEqual(Array.from(pastMarket.glitterBasesBought),['enchantedFungus']);
const switchedGoal=update.collectReview({...baseGoal,glitterPurchaseGoal:'dualPropeller',completedActions:restoredBase},[],new Set(),'2026-12-07');
assert.equal(switchedGoal.carry.progress,null);
assert.deepEqual(Array.from(switchedGoal.glitterBasesBought),[]);
assert.deepEqual(Array.from(switchedGoal.carry.glitterBasesBought),['enchantedFungus']);

const midMarket={...baseGoal,asOf:'2026-12-02',currentEventStatus:'partial',glitterCurrentCoinsBought:0,
 completedActions:{progress:{start:'2026-12-01',coinsSpent:300,valueII:1}}};
const diamondPack={type:'coin_income',date:'2026-12-03',balance:{coins:1560}};
const diamondReview=update.reviewRows(midMarket,[diamondPack],[{...diamondPack,reviewRows:[diamondPack]}],diamondPack.date);
const nextMarketDay=update.collectReview(midMarket,diamondReview,new Set(),diamondPack.date);
assert.equal(nextMarketDay.eventProgress[0].value,60,'An explicit zero acquisition tally advances by newly collected Diamond coins.');
assert.equal(nextMarketDay.carry.progress.coinsSpent,300);
assert.equal(update.readActivity(JSON.stringify(nextMarketDay.carry)).progress.coinsBought,60);
assert.equal(update.readActivity(JSON.stringify(midMarket.completedActions)).progress.coinsBought,undefined);
const marketBeforeSpending=update.collectReview({...midMarket,currentEventStatus:'none',
 completedActions:{progress:{start:'2026-12-01',coinsBought:290}}},diamondReview,new Set(),diamondPack.date);
assert.equal(marketBeforeSpending.eventProgress[0].value,350);
assert.equal(marketBeforeSpending.carry.progress.coinsBought,350);
console.log('Today review applies only checked movements and carries over stock, budgets, passes, and event progress.');
