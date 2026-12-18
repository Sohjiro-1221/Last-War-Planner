import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({});
for(const file of ['shop-data.js','engine.js','timeline-update.js']){
 vm.runInContext(fs.readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),ctx);
}
const {CrystalEngine:engine,TimelineUpdate:update}=ctx;
const base={
 asOf:'2027-03-05',phase:'offseason',seasonTiming:'post',phaseWeek:6,timelineSeason:6,passSeason:6,
 event:'Bounty Hunter',nextSeasonDate:'unknown',weeks:1,finished:'no',boundedForecast:true,dailyAmmo:true,
 amethyst:0,silver:0,gold:0,vouchers:0,ammo:0,coins:0,bountyBullets:400,
 shopSilver:0,shopGold:0,shopVouchers:0,capSilver:50,capGold:24,capVoucher:20,shopTargets:{},
 weekly:0,bullseyeValue:135,tmPacks:40,tmMode:'gold',goldMode:'free',remainingAmmo:110,
 bountyGoal:1000,bountyII:0,bountyIII:0,glitterII:0,glitterSix:false,glitterIII:0,
 priorityOrder:[],
};
const result=(plan,event)=>plan.rows.find(row=>row.event===event&&row.type==='event'&&!row.bountyDailyPurchase);

const bounty={...base,bountyCurrentProgress:500,weeks:5};
const hunt=engine.plan(bounty);
const hunts=hunt.rows.filter(row=>row.event==='Bounty Hunter'&&row.type==='event');
assert.deepEqual(Array.from(hunts,r=>[r.bountyBulletsShot,r.bountyBulletTotal]),[[500,1000],[1000,1000]]);
assert.equal(hunts[0].bountyRewards.luxury,0);
assert.equal(hunts[0].bountyRewards.decoration,2);
assert.equal(hunts[1].bountyRewards.luxury,1);

const glitter={...base,event:'Glittering Market',coins:500,mr4:true,glitterCurrentProgress:600,glitterCurrentMythics:2};
const market=result(engine.plan(glitter),glitter.event);
assert.equal(market.coinsSpent,600);
assert.equal(market.mr,2);
const otherSpending=result(engine.plan({...glitter,coins:1500,glitterCurrentMythics:0}),glitter.event);
assert.equal(otherSpending.mr,4,'Coins spent on other items do not credit Mythic Blueprints');

const bull={...base,event:'Bullseye',ammo:50,bullCurrentProgress:100};
const run=result(engine.plan(bull),bull.event);
assert.equal(run.ammoUsed,35);
assert.equal(run.ammoTotal,135);
assert.equal(run.mr,2);
const done=result(engine.plan({...bull,bullCurrentProgress:135}),bull.event);
assert.equal(done.ammoUsed,0);
assert.equal(done.mr,0);

const mob={...base,event:'Total Mobilization',gold:5000,mobCurrentProgress:300};
const mobilization=result(engine.plan(mob),mob.event);
assert.equal(mobilization.status,'Met');
assert.deepEqual([mobilization.gold,mobilization.couponsSpent,mobilization.couponsTotal,mobilization.mr],[5000,100,400,5]);
const raised=result(engine.plan({...mob,gold:0,mobCurrentProgress:400}),mob.event);
assert.deepEqual([raised.status,raised.gold,raised.couponsSpent,raised.couponsTotal,raised.mr],['Met',0,0,400,0]);

const savedCoupons=result(engine.plan({...mob,gold:0,mobCurrentCoupons:100}),mob.event);
assert.deepEqual([savedCoupons.status,savedCoupons.gold,savedCoupons.couponsUsedFromInventory,savedCoupons.couponsTotal,savedCoupons.mr],['Met',0,100,400,5]);

// These use the values entered in the three-state form.
const partialRounds={...base,event:'Bullseye',ammo:50,currentEventStatus:'partial',bullCurrentRounds:10};
const rounds=result(engine.plan(partialRounds),'Bullseye');
assert.deepEqual([rounds.ammoUsed,rounds.roundsFinished,rounds.mr],[68,20,2]);
const round20=result(engine.plan({...partialRounds,bullCurrentRounds:20}),'Bullseye');
assert.deepEqual([round20.ammoUsed,round20.mr],[0,0]);
assert.equal(engine.schedule({...partialRounds,bullCurrentRound:1}).events[0].progress.roundsFinished,0);
assert.equal(engine.schedule({...partialRounds,bullCurrentRound:20}).events[0].progress.roundsFinished,19);

const firstSuper={...base,event:'Total Mobilization',gold:10000,vouchers:20,currentEventStatus:'partial',mobCurrentCouponsBought:200,
 completedActions:{progress:{start:'2027-03-02',mobilizationPacks:[0,0,0,0,1],mobilizationVouchersUsed:20}}};
const lastSuper=result(engine.plan(firstSuper),'Total Mobilization');
assert.deepEqual([lastSuper.status,lastSuper.couponsPurchased,lastSuper.couponsUsedFromInventory,lastSuper.vouchers,lastSuper.gold],
 ['Met',200,200,0,10000]);
assert.equal(lastSuper.couponsTotal,560);
const boughtEnough=result(engine.plan({...firstSuper,gold:0,mobCurrentCouponsBought:400}),'Total Mobilization');
assert.deepEqual([boughtEnough.status,boughtEnough.couponsPurchased,boughtEnough.mr],['Met',0,5]);

const noProgress={...bounty,bountyCurrentProgress:900,currentEventStatus:'none',completedActions:{progress:{start:'2027-03-02',bountyShots:800}}};
assert.equal(engine.schedule(noProgress).events[0].progress,undefined);
assert.equal(engine.schedule({...noProgress,currentEventStatus:'complete'}).events[0].skip,true);
assert.equal(engine.schedule({...noProgress,asOf:'2027-03-01',currentEventStatus:'complete'}).events[0].skip,false);

// Buying packs is independent of reward progress and only affects the matching event.
const purchased=(packCounts,start='2027-03-02')=>({currentEventStatus:'none',completedActions:{progress:{start,...packCounts}}});
const bountyPacks={...base,bountyII:6,bountyIII:1,bountyBullets:540,silver:100000,...purchased({bountyValueII:6,bountyShots:800})};
const bountyPlan=result(engine.plan(bountyPacks),bountyPacks.event);
assert.deepEqual([bountyPlan.bountyPacks.valueII,bountyPlan.bountyPacks.valueIII,bountyPlan.bountyBulletsShot],[0,1,1000]);
assert.equal(engine.schedule({...bountyPacks,weeks:5}).events[4].progress,undefined);
const dailyBounty={...base,asOf:'2027-03-02',gold:5000,bountyGoldPremium:2,priorityOrder:['bountyGoldPremium'],...purchased({bountyGoldPremium:1})};
const dailyBuying=engine.plan(dailyBounty).rows.filter(r=>r.bountyPacks?.goldPremium);
assert.equal(dailyBuying.length,1);
assert.ok(dailyBuying[0].date>dailyBounty.asOf,'Tuesday stock already used cannot be purchased again on Tuesday');

const glitterPacks={...base,event:'Glittering Market',glitterII:6,glitterBuyGoal:840,...purchased({valueII:6})};
const glitterPlan=result(engine.plan(glitterPacks),glitterPacks.event);
assert.deepEqual([glitterPlan.status,glitterPlan.glitterPacks.valueII,glitterPlan.coinsAcquired],['Met',0,840]);

const bullPacks={...base,event:'Bullseye',ammo:90,silver:25000,bullMinPacks:5,...purchased({ammoPacks:5})};
const bullPlan=result(engine.plan(bullPacks),bullPacks.event);
assert.equal(bullPlan.status,'Shortfall');
assert.equal(bullPlan.silver||0,0,'Exhausted Ammo packs cannot be bought');

const mobPacks={...base,event:'Total Mobilization',gold:10000,vouchers:20,...purchased({mobilizationPacks:[0,0,0,0,1],mobilizationVouchersUsed:20})};
const mobPackPlan=result(engine.plan(mobPacks),mobPacks.event);
assert.deepEqual([mobPackPlan.status,mobPackPlan.couponsPurchased,mobPackPlan.couponsUsedFromInventory,mobPackPlan.vouchers,mobPackPlan.gold],['Met',200,200,0,10000]);

const milestone={...base,event:'Total Mobilization',tmGoal:200,tmFunding:'gold',vouchers:20,priorityOrder:['tm','tmPackTargets']};
const planMob=settings=>result(engine.plan(settings),milestone.event);
for(const [tmGoal,ids] of [[200,['tm200']],[400,['tm200','tm400']],[600,['tm200','tm400','tm600']]]){
 const goals=engine.priorityGoals({...milestone,tmGoal,tmPackTargets:[1,0,0,0,0]});
 assert.deepEqual(Array.from(goals,goal=>goal.id).filter(id=>id.startsWith('tm')),[...ids,'tmPackTargets']);
}
const firstMilestone=planMob(milestone);
assert.deepEqual([firstMilestone.couponsPurchased,firstMilestone.couponsTotal,firstMilestone.mr,firstMilestone.vouchers],[200,360,0,20]);
const allMilestones=planMob({...milestone,tmGoal:600,gold:20000});
assert.deepEqual([allMilestones.couponsPurchased,allMilestones.couponsTotal,allMilestones.mr,allMilestones.vouchers],[600,1060,5,20]);
for(const [gold,purchased] of [[0,200],[10000,400]]){
 const partial=planMob({...milestone,tmGoal:600,gold});
 assert.deepEqual([partial.status,partial.mobilizationPurchaseProgress.bought],['Shortfall',purchased]);
}
const competingPass={...milestone,tmGoal:600,gold:10000,pass_exp:true,boundedForecast:false};
for(const [order,purchased,passStatus] of [
 [['tm200','pass_exp','tm400','tm600'],200,'Met'],
 [['tm200','tm400','pass_exp','tm600'],400,'Shortfall'],
]){
 const plan=engine.plan({...competingPass,priorityOrder:order});
 assert.equal(result(plan,milestone.event).mobilizationPurchaseProgress.bought,purchased);
 assert.equal(plan.rows.find(row=>row.passId==='exp').status,passStatus);
}
const alreadySpent=planMob({...milestone,tmGoal:400,gold:5000,vouchers:0,currentEventStatus:'partial',
 completedActions:{progress:{start:'2027-03-02',couponsSpent:400,mobilizationPacks:[0,0,0,1,1]}}});
assert.deepEqual([alreadySpent.couponsPurchased,alreadySpent.mobilizationPurchaseProgress.bought,alreadySpent.mr],[100,400,0]);
const milestoneWithoutPack=planMob({...milestone,tmPackTargets:[1,0,0,0,0]});
assert.equal(milestoneWithoutPack.mobilizationMilestoneMet,true);
assert.deepEqual(Array.from(milestoneWithoutPack.mobilizationMissingPacks),[1,0,0,0,0]);
const packWithoutMilestone=planMob({...milestone,tmGoal:400,vouchers:10,tmPackTargets:[0,0,0,1,0],boundedForecast:false});
assert.deepEqual([packWithoutMilestone.status,packWithoutMilestone.mobilizationMilestoneMet,packWithoutMilestone.couponsPurchased],['Shortfall',false,100]);
assert.deepEqual(Array.from(packWithoutMilestone.mobilizationMissingPacks),[0,0,0,0,0]);
const beyondMilestone=planMob({...milestone,gold:10000,tmPackTargets:[0,0,0,0,2]});
assert.deepEqual([beyondMilestone.status,beyondMilestone.couponsPurchased,beyondMilestone.mobilizationPacks[4]],['Met',400,2]);
const savedMilestone=planMob({...milestone,tmGoal:600,tmFunding:'save',vouchers:60});
assert.deepEqual([savedMilestone.status,savedMilestone.couponsPurchased,savedMilestone.vouchers,savedMilestone.gold],['Met',600,60,0]);
const stillSaving=planMob({...milestone,tmGoal:600,tmFunding:'save',vouchers:40});
assert.deepEqual([stillSaving.status,stillSaving.mobilizationPurchaseProgress.bought],['Saving',0]);
const savedCadence=engine.plan({...milestone,tmGoal:400,tmFunding:'save',weeks:9,vouchers:80});
assert.deepEqual(Array.from(savedCadence.rows.filter(row=>row.type==='event'&&row.event===milestone.event),row=>row.status),['Met','Saving','Met']);

const scheduledPasses=settings=>engine.passSchedule(settings,engine.schedule(settings)).items;
const seasonStock={...base,phase:'season',seasonCurrentWeek:1,seasonPack2:true,
 completedActions:{passes:{'seasonPack1@2027-03-01':'2027-03-05'}}};
assert.deepEqual(Array.from(scheduledPasses(seasonStock),pass=>pass.id),['seasonPack2']);
const droneSunday={...base,asOf:'2027-03-07',event:'Bullseye',pass_droneAdvanced:true,pass_dronePremium:true,flexiblePasses:true,weeks:5,
 completedActions:{passes:{'droneAdvanced@2027-03-01':'2027-03-07'}}};
assert.deepEqual(Array.from(scheduledPasses(droneSunday),pass=>[pass.id,engine.iso(pass.start)]),[
 ['dronePremium','2027-03-01'],['droneAdvanced','2027-03-29'],['dronePremium','2027-03-29'],
]);

const staged=engine.schedule({...mob,weeks:5,bountyCurrentProgress:900});
assert.equal(staged.events[0].progress.couponsSpent,300);
assert.equal(staged.events[0].progress.bountyShots,undefined);
assert.equal(staged.events[4].progress,undefined);
assert.equal(engine.schedule({...mob,asOf:'2027-03-01'}).events[0].progress,undefined);
assert.equal(engine.schedule({...mob,mobCurrentProgress:0,completedActions:{progress:{start:'2027-03-02',couponsSpent:300}}}).events[0].progress.couponsSpent,0);

const activity=update.readActivity(JSON.stringify({progress:{start:'2027-03-02',ammoUsed:35,couponsSpent:400,mobilizationPacks:[1,0,0,1,0],mobilizationVouchersUsed:4}}));
assert.equal(activity.progress.ammoUsed,35);
assert.equal(activity.progress.couponsSpent,400);
assert.deepEqual(Array.from(activity.progress.mobilizationPacks),[1,0,0,1,0]);

const reviewRow={type:'event',date:'2027-03-07',start:'2027-03-02',end:'2027-03-07',event:'Glittering Market',
 status:'Met',coinsSpent:600,mr:2};
const marketReview={...glitter,currentEventStatus:'partial',completedActions:{progress:{start:'2027-03-02',mythics:2}}};
const reviewed=update.collectReview(marketReview,[{actionable:true,entries:[{row:reviewRow,delta:{coins:-600}}]}],new Set([0]),'2027-03-07');
assert.deepEqual(Array.from(reviewed.eventProgress,item=>[item.field,item.value]),[
 ['glitterCurrentCoinsBought',240],
]);
assert.equal(reviewed.carry.progress.coinsSpent,1200);
assert.equal(reviewed.carry.progress.mythics,4);
const nextReview=update.collectReview(glitter,[],new Set(),'2027-03-31');
assert.deepEqual(Array.from(nextReview.eventProgress,item=>item.value),['']);

console.log('All four current-event progress inputs preserve completed rewards and leave later events untouched.');
