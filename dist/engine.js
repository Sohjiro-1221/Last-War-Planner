/* Browser-only forecast engine. All dates are UTC calendar dates. */
(function(root){
'use strict';
const shopData=root.ShopData;

function glitterGoldBundles(cfg,ownedGold,progress){
 const bundles=new Map();
 // Equal coin totals cost the same owned Gold, but individual pack prices
 // matter for direct cash purchases and explicit Gold pack targets.
 const explicitPackMix=Object.values(cfg.glitterPackTargets||{}).some(Boolean);
 const [max200,max500,max1000]=shopData.glitter.goldPacks.map(({coins,limit})=>
  Math.max(0,Math.min(limit,cfg['glitterGold'+coins]??limit)-(progress?.['gold'+coins]||0)));
 for(let g2=0;g2<=max200;g2++)
 for(let g5=0;g5<=max500;g5++)
 for(let g10=0;g10<=max1000;g10++){
  const coins=g2*200+g5*500+g10*1000;
  const key=explicitPackMix||(cfg.allowExtraGold&&coins*10>ownedGold)?[g2,g5,g10].join():coins;
  const previous=bundles.get(key);
  if(!previous||g2+g5+g10<previous.g2+previous.g5+previous.g10)bundles.set(key,{g2,g5,g10,coins});
 }
 return [...bundles.values()];
}
const DAY=86400000, names=['Bullseye','Total Mobilization','Bounty Hunter','Glittering Market'];
const bullseyeGoalRounds=20;
const dateCache=new Map(),isoCache=new Map();
const date=s=>{if(dateCache.has(s))return dateCache.get(s);const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('Enter a valid calendar date.');if(dateCache.size>4096)dateCache.clear();dateCache.set(s,+d);return +d;};
const iso=d=>{if(isoCache.has(d))return isoCache.get(d);const value=new Date(d).toISOString().slice(0,10);if(isoCache.size>4096)isoCache.clear();isoCache.set(d,value);return value;};
const month=d=>iso(d).slice(0,7);
const dailyVsChestUnits=6500*7,dailyAttackChestUnits=2500*7;
function bossSeasonStart(cfg){
 return Number.isFinite(cfg.nextSeasonWeeklyBoss)&&cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):Infinity;
}
function weeklyBossUnits(cfg,day,weekday){
 if(weekday!==1)return 0;
 const reward=day>=bossSeasonStart(cfg)?cfg.nextSeasonWeeklyBoss:cfg.weeklyBoss;
 return (reward||0)*7;
}
function incomeUnits(cfg,day){
 if(!cfg.sixDayIncome)return cfg.weekly;
 const weekday=new Date(day).getUTCDay();
 return (cfg.factory||0)+weeklyBossUnits(cfg,day,weekday)+(weekday===0?0:dailyVsChestUnits+dailyAttackChestUnits);
}
function incomeBetween(cfg,from,to){
 const days=Math.max(0,Math.round((to-from)/DAY));
 if(!cfg.sixDayIncome)return days*(cfg.weekly||0);
 const fullWeeks=Math.floor(days/7),lastFullDay=from+fullWeeks*7*DAY;
 const weeklyUnits=((cfg.factory||0)+(cfg.weeklyBoss||0))*7+(dailyVsChestUnits+dailyAttackChestUnits)*6;
 let total=fullWeeks*weeklyUnits;
 const seasonStart=bossSeasonStart(cfg);
 if(fullWeeks&&seasonStart<=lastFullDay){
  // The weekly total already includes a current-season reward for each Monday.
  const firstDay=Math.max(from+DAY,seasonStart);
  const firstMonday=firstDay+(8-new Date(firstDay).getUTCDay())%7*DAY;
  const nextSeasonMondays=Math.max(0,1+Math.floor((lastFullDay-firstMonday)/(7*DAY)));
  total+=nextSeasonMondays*(cfg.nextSeasonWeeklyBoss-(cfg.weeklyBoss||0))*7;
 }
 for(let i=fullWeeks*7+1;i<=days;i++)total+=incomeUnits(cfg,from+i*DAY);
 return total;
}
const copy=s=>({...s,priorityMiss:(s.priorityMiss||[]).slice(),priorityMissDates:(s.priorityMissDates||[]).map(d=>d.slice()),stock:{...s.stock},cashLedger:(s.cashLedger||[]).slice(),log:s.log});
const balance=s=>({crystals:Math.floor(s.c/7),silver:s.s,gold:s.g,vouchers:s.v,ammo:s.a,coins:s.k,bountyBullets:s.bountyBullets||0,weeklyTakeAll:s.pw||0,advancedPass:s.pa||0,premiumPass:s.pp||0,monthlyPass:s.pm||0,diamonds:s.diamonds||0,reserve:s.configuredShop||s.day==null?0:Math.ceil(Math.max(0,(s.stock.g+s.stock.v)*35000-incomeBetween(s.incomeConfig||s,s.day,Date.UTC(new Date(s.day).getUTCFullYear(),new Date(s.day).getUTCMonth()+1,0)))/7)});
function log(s,row){if(!s.projection)s.log={row:{...row,balance:balance(s)},prev:s.log};}

function overlordAvailable(cfg,day){
 const season=Number(cfg.timelineSeason??cfg.passSeason??5),begin=date(cfg.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY;
 const next=cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):null;
 if(next!==null&&day>=next){if(season+1>=3)return true;if(season+1===2)return day>=next+91*DAY;}
 if(season>=3)return true;if(season!==2)return false;
 if(cfg.phase==='season'){const start=cfg.seasonCurrentWeek?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek);return day>=start+91*DAY;}
 if(cfg.seasonTiming==='post'){const start=monday-(8+Number(cfg.phaseWeek||1)-1)*7*DAY;return day>=start+91*DAY;}
 // Four post-season weeks are guaranteed; pre-season week 2 is at least 13 weeks after S2 began.
 if(cfg.seasonTiming==='pre')return day>=monday+(2-Number(cfg.phaseWeek||1))*7*DAY;
 return false;
}
const bountyData=shopData.bounty;
const bountyMilestones=bountyData.milestones;
const bountyGoldPacks=[
 {key:'goldPremium',id:'bountyGoldPremium',name:'Daily Premium Bounty Bullet Pack',...bountyData.dailyGoldPacks[0]},
 {key:'goldLuxury',id:'bountyGoldLuxury',name:'Daily Luxury Bounty Bullet Pack',...bountyData.dailyGoldPacks[1]},
];
const bountyEventDays=6;
const mobilizationPackNames=['Preparation Value Pack','Preparation Premium Pack','Preparation Rare Pack','Preparation Deluxe Pack','Preparation Super Pack'];
const eventProgressPacks={
 'Bounty Hunter':[
  ...['II','III'].map((tier,index)=>({id:'bountyValue'+tier,label:'Bounty Bullet Value Pack '+tier,limit:bountyData.silverPacks[index].limit,icon:'bountyBullet'})),
  ...bountyGoldPacks.map(pack=>({id:pack.id,label:pack.name,limit:pack.limit*bountyEventDays,icon:'bountyBullet'})),
  {id:'bountyVoucherPacks',label:bountyData.voucherPack.name,limit:bountyData.voucherPack.dailyLimit*bountyEventDays,icon:'bountyVoucher'},
 ],
 'Glittering Market':[
  ...['II','III'].map((tier,index)=>({id:'value'+tier,label:'Glitter Coin Value Pack '+tier,limit:shopData.glitter.silverPacks[index].limit,icon:'glitterCoin'})),
  ...['Premium','Luxury','Supreme'].map((tier,index)=>{const {coins,limit}=shopData.glitter.goldPacks[index];return {id:'gold'+coins,label:tier+' Glitter Coin Pack',limit,icon:'glitterCoin'};}),
 ],
 Bullseye:[{id:'ammoPacks',label:'Loot Special Ammo Pack II',limit:shopData.bullseye.limit,icon:'ammo'}],
 'Total Mobilization':mobilizationPackNames.map((label,id)=>({id,label,limit:shopData.mobilization.goldPacks[id].limit,icon:'mobilizationCoupon'})),
};
const bountyFreeBullets=bountyData.dailyFree.bullets*bountyData.dailyFree.limit+bountyData.dailyDiamond.bullets*bountyData.dailyDiamond.limit;
const bountyDailyBullets=bountyFreeBullets+bountyData.blitz.bullets;
const bountyLevels=cfg=>bountyMilestones.filter(m=>m.bullets<=Math.max(300,Number(cfg.bountyGoal)||0));
const bountyMilestoneId=m=>'bounty'+m.bullets;
const bountyDaysLeft=(event,day)=>Math.max(0,Math.round((event.end-Math.max(day,event.start-DAY))/DAY));

const survivorStarShards=[10,35,85,185,335,585];
const glitterMilestoneTargets=shopData.glitter.milestones.slice(1).map(reward=>reward.coins);
const defaultGlitterMilestone=1000;
const glitterMilestoneId=amount=>'glitterMilestone'+amount;
const selectedGlitterMilestones=cfg=>glitterMilestoneTargets.filter(amount=>amount<=(cfg.glitterMilestoneGoal??defaultGlitterMilestone));
const mobilizationMilestones=[200,400,600];
const mobilizationMilestoneId=amount=>'tm'+amount;
const mobilizationMilestoneIds=mobilizationMilestones.map(mobilizationMilestoneId);
const isMobilizationMilestone=id=>id==='tm'||mobilizationMilestoneIds.includes(id);
const selectedMobilizationMilestones=target=>mobilizationMilestones.filter(amount=>amount<=target);
const vipPriorityIds=Object.fromEntries(Object.keys(shopData.vipSurvivors).map(key=>[key,survivorStarShards.map((_,star)=>'vip_'+key+'_'+star)]));
const defaultPriorityOrder=[
 'shopMonthly',...mobilizationMilestoneIds,'tmPackTargets','bull','glitterSix','glitterBase','glitter3','bountyII','glitter1000','glitterMilestone400','glitterMilestone1000',
 'bountyIII','bounty1000','bounty1400','bounty2000',
 'pass_seasonLuxury','weaponTankPremium','weaponAirPremium','weaponMissilePremium','pass_seasonAdvanced','seasonPacks',
 'pass_core','pass_components','pass_parts','glitterIII','glitterPack_gold200','glitterPack_gold500','glitterPack_gold1000',
 'glitter4','glitter5','glitterMilestone2500','glitterMilestone4000','glitterSave','glitterBuy','bountyGoldPremium','bountyGoldLuxury','bounty3000',
 'pass_dronePremium','pass_droneAdvanced','pass_overlordPremium','pass_overlordAdvanced','pass_heroPremium','pass_heroAdvanced',
 'pass_monthly','pass_takeAll','pass_coin','pass_exp',...vipPriorityIds.taylor,...vipPriorityIds.shirley,
];
const previousMobilizationPriorityOrder=defaultPriorityOrder.flatMap(id=>id==='tm200'?['tm']:isMobilizationMilestone(id)?[]:[id]);
const previousMarketPriorityOrder=previousMobilizationPriorityOrder.filter(id=>id!=='glitterBase');
previousMarketPriorityOrder.splice(previousMarketPriorityOrder.indexOf('glitterSave'),0,'glitterBase');
const previousDefaultPriorityOrder=[
 'shopMonthly','tm','tmPackTargets','bull','glitterSix','glitter3','bountyII',
 'pass_seasonLuxury','weaponTankPremium','weaponAirPremium','weaponMissilePremium','pass_seasonAdvanced','seasonPacks',
 'glitter1000','pass_core','pass_components','pass_parts','glitterIII','bountyIII',
 'bounty1000','bounty1400','bounty2000','bounty3000','bountyVoucherPacks','glitter4','glitter5','glitterSave','glitterBuy',
 'pass_monthly','pass_takeAll','pass_coin','pass_exp','pass_dronePremium','pass_droneAdvanced',
 'pass_overlordPremium','pass_overlordAdvanced','pass_heroPremium','pass_heroAdvanced',
 'glitterPack_gold200','glitterPack_gold500','glitterPack_gold1000','bountyGoldPremium','bountyGoldLuxury',
 ...vipPriorityIds.taylor,...vipPriorityIds.shirley,
];
function wasDefaultPriorityOrder(order){
 return Array.isArray(order)&&[previousDefaultPriorityOrder,previousMarketPriorityOrder,previousMobilizationPriorityOrder]
  .some(previous=>order.length===previous.length&&previous.every((id,index)=>id===order[index]));
}
function normalizePriorities(order,tmGoal){
 const missingMobilizationIds=mobilizationMilestoneIds.filter(id=>!order.includes(id));
 return order.flatMap(id=>{
  if(id==='tm'&&tmGoal!=null)return missingMobilizationIds;
  if(isMobilizationMilestone(id)&&tmGoal==null)return 'tm';
  if(/^seasonPack[1-4]$/.test(id))return 'seasonPacks';
  if(id==='vip_taylor'||id==='vip_shirley')return vipPriorityIds[id.slice(4)];
  return id;
 });
}
function priorityGoals(cfg){
 const result=[...(cfg.shopTargets&&Object.values(cfg.shopTargets).some(n=>n>0)?[{id:'shopMonthly',label:'Crystal Shop Monthly Purchases'}]:[]),{id:'bull',label:'Bullseye — 2 Mythic Blueprints'},{id:'tm',label:'Total Mobilization — '+({save:'Save for Mythics (No Gold)',gold:'Monthly Mythics (Gold)','600':'All Milestones',all:'Everything'}[cfg.tmMode]||'Monthly Mythics (Gold)')+' — 5 Mythic Blueprints'},{id:'glitterSix',label:'Glittering Market — six Value II packs'},{id:'glitter3',label:'Glittering Market — 3 Mythic Blueprints'}];
 if(cfg.tmGoal!=null){
  const milestone=result.findIndex(goal=>goal.id==='tm');
  const milestones=selectedMobilizationMilestones(cfg.tmGoal).map(amount=>({
   id:mobilizationMilestoneId(amount),label:'Total Mobilization — Buy '+amount+' Mobilization Coupons',
  }));
  if(cfg.tmPackTargets?.some(Boolean))milestones.push({id:'tmPackTargets',label:'Total Mobilization — Pack Targets'});
  result.splice(milestone,1,...milestones);
 }
 if(cfg.bountyII!=null){if(cfg.bountyII)result.push({id:'bountyII',label:'Bounty Bullet Value Pack II — '+cfg.bountyII});if(cfg.bountyIII)result.push({id:'bountyIII',label:'Bounty Bullet Value Pack III — '+cfg.bountyIII});}else if(cfg.buy6||cfg.buy5)result.push({id:'bounty',label:'Bounty Hunter packs'});if(cfg.glitterII!=null){const i=result.findIndex(g=>g.id==='glitterSix');if(cfg.glitterII>0)result[i].label='Glitter Coin Value Pack II — '+cfg.glitterII;else result.splice(i,1);if(cfg.glitterIII>0)result.push({id:'glitterIII',label:'Glitter Coin Value Pack III — '+cfg.glitterIII});}else if(cfg.glitterSix===false)result.splice(result.findIndex(g=>g.id==='glitterSix'),1);
 if(cfg.bountyGoal!=null){
  for(const milestone of bountyLevels(cfg).slice(1))result.push({id:bountyMilestoneId(milestone),label:'Bounty Hunter — Shoot '+milestone.bullets.toLocaleString('en-US')+' Bullets'});
  if(cfg.bountyVoucherPacks>0)result.push({id:'bountyVoucherPacks',label:bountyData.voucherPack.name+' - '+cfg.bountyVoucherPacks+' Packs'});
 }
 for(const [id,label] of [['bountyGoldPremium','Daily Premium Bounty Bullet Pack'],['bountyGoldLuxury','Daily Luxury Bounty Bullet Pack']])if(cfg[id]>0)result.push({id,label:label+' — '+cfg[id]+' per event'});
 if(cfg.glitterPurchaseGoal!=null){
  for(const amount of selectedGlitterMilestones(cfg)){
   result.push({id:glitterMilestoneId(amount),label:'Glittering Market — Buy '+amount.toLocaleString('en-US')+' Coins'});
  }
  const purchase=shopData.glitter.purchases[cfg.glitterPurchaseGoal];
  if(purchase){
   if(!purchase.mythics&&!cfg.glitterBasePurchased)result.push({id:'glitterBase',label:'Glittering Market — '+purchase.name});
   if((purchase.mythics||5)>=4)result.push({id:'glitter4',label:'Glittering Market — 4th Mythic Blueprint'});
   if((purchase.mythics||5)>=5)result.push({id:'glitter5',label:'Glittering Market — 5th Mythic Blueprint'});
  }else result.splice(result.findIndex(g=>g.id==='glitter3'),1);
 }else{
 for(const [field,id,label] of [['reward1000','glitter1000','1,000-coin reward'],['mr4','glitter4','4th MR'],['mr5','glitter5','5th MR']])if(cfg[field])result.push({id,label:'Glittering Market — '+label});
 if(cfg.glitterSaveGoal){
  result.push({id:'glitterSave',label:'Glittering Market — Save '+cfg.glitterSaveGoal.toLocaleString('en-US')+' Coins'});
  result.splice(result.findIndex(g=>g.id==='glitter3'),1);
 }
 if(cfg.glitterBuyGoal){result.push({id:'glitterBuy',label:'Glittering Market — Buy '+cfg.glitterBuyGoal+' Coins'});result.splice(result.findIndex(g=>g.id==='glitter3'),1);}if(cfg.glitterCustomGoal){result.push({id:'glitterCustom',label:'Glittering Market — '+cfg.glitterCustomGoal+' Coins spent'});if(cfg.glitterCustomGoal<900)result.splice(result.findIndex(g=>g.id==='glitter3'),1);}
 }
 for(const [key,name] of [['gold200','Premium'],['gold500','Luxury'],['gold1000','Supreme']])if(cfg.glitterPackTargets?.[key])result.push({id:'glitterPack_'+key,label:name+' Glitter Coin Pack — '+cfg.glitterPackTargets[key]});
 const season=Number(cfg.passSeason??5);
 for(const p of shopData.passes||[]){if(p.frequency==='Release')continue;if(!cfg['pass_'+p.id])continue;if(p.id.startsWith('overlord')&&!overlordAvailable(cfg,schedule(cfg).lastDay))continue;if(p.frequency==='Weekly'&&cfg.pass_takeAll&&p.id!=='takeAll')continue;result.push({id:'pass_'+p.id,label:p.previous&&season<p.fromSeason?p.previous:p.name});}
 const weaponSeason=Number(cfg.weaponSeason??season);if(weaponSeason>=1&&weaponSeason<=5)for(const type of ['Tank','Air','Missile'])for(const tier of (cfg.singleEW?['Premium']:['Advanced','Premium'])){const id='weapon'+type+tier;if(cfg[id])result.push({id,label:(shopData.weaponHeroes?.[weaponSeason]?.[type]||type)+' EW Pass'});}
 const resourceSeason=Number(cfg.weaponSeason??cfg.passSeason??5),resource=shopData.seasons[resourceSeason];if(resource&&[1,2,3,4].some(t=>cfg['seasonPack'+t]))result.push({id:'seasonPacks',label:resource.pack+' — Tiers 1–'+Math.max(...[1,2,3,4].filter(t=>cfg['seasonPack'+t]))});
 for(const [key,survivor] of Object.entries(shopData.vipSurvivors)){
  const target=cfg.vipTargets?.[key];
  if(target==null)continue;
  for(let star=vipProgress(cfg,key).stars+1;star<=target;star++){
   result.push({id:vipPriorityIds[key][star],label:survivor.name+' — '+(star===0?'Unlock':star+' ★')});
  }
 }
 for(const goal of result){if(/^(bountyII|bountyIII|bountyGold|glitterSix|glitterIII|glitterPack_)/.test(goal.id))goal.label=goal.label.replace(/ — (\d+)(?: per event)?$/, ' - $1 Packs');}
 return result.sort((a,b)=>{const rank=id=>{const n=defaultPriorityOrder.indexOf(id);return n<0?defaultPriorityOrder.length:n;};return rank(a.id)-rank(b.id);});
}
// Savings are a cumulative balance target. Rank partial progress at the chosen priority.
function savingsDifference(a,b,index,cutoff=Infinity){
 if(a.savingPriority!==index||b.savingPriority!==index)return 0;
 const progress=s=>s.savingProgress.findLast(entry=>entry.day<=cutoff)?.coins||0;
 return progress(b)-progress(a);
}
function vipProgressDifference(a,b,index,cutoff=Infinity){
 const shards=s=>s.vipProgress?.[index]?.findLast(entry=>entry.day<=cutoff)?.shards||0;
 return shards(b)-shards(a);
}
function vipTimingDifference(a,b){
 if(!a.vipProgress||!b.vipProgress)return 0;
 for(const [index,left] of Object.entries(a.vipProgress)){
  const right=b.vipProgress[index];
  if(!right)continue;
  const difference=left.at(-1).day-right.at(-1).day;
  if(difference)return difference;
 }
 return 0;
}
function mobilizationOutlookDifference(a,b,index,cutoff=Infinity){
 const left=a.nextMobilization,right=b.nextMobilization;
 if(left?.index!==index||right?.index!==index||left.day>cutoff||right.day>cutoff)return 0;
 for(let i=0;i<left.gaps.length;i++){
  const difference=left.gaps[i]-right.gaps[i];
  if(difference)return difference;
 }
 return 0;
}
function bountyOutlookDifference(a,b,index,cutoff=Infinity){
 const left=a.bountyOutlook,right=b.bountyOutlook;
 return left?.day===right?.day&&left?.day<=cutoff?(left.gaps[index]||0)-(right.gaps[index]||0):0;
}
function priorityDifference(a,b){const aa=a.priorityMiss||[],bb=b.priorityMiss||[];for(let i=0;i<Math.max(aa.length,bb.length);i++){const ad=a.priorityMissDates?.[i]||[],bd=b.priorityMissDates?.[i]||[];for(let j=0;j<Math.max(ad.length,bd.length);j++){const av=ad[j]??Infinity,bv=bd[j]??Infinity;if(av!==bv)return av>bv?-1:1;}const d=mobilizationOutlookDifference(a,b,i)||bountyOutlookDifference(a,b,i)||savingsDifference(a,b,i)||vipProgressDifference(a,b,i)||(aa[i]||0)-(bb[i]||0);if(d)return d;}return 0;}
function recordPriority(s,cfg,id,met){if(met||!cfg.priorityOrder)return;const i=cfg.priorityOrder.indexOf(id);if(i>=0){s.priorityMiss[i]=(s.priorityMiss[i]||0)+1;if(!s.priorityMissDates)s.priorityMissDates=[];if(!s.priorityMissDates[i])s.priorityMissDates[i]=[];s.priorityMissDates[i].push(s.day);}}

const PRIORITY_WINDOW = 56 * DAY;

// All candidates share the same cutoff, keeping the comparison transitive.
function priorityThrough(a,b,cutoff,priorityCount=a.priorityMissDates.length){
 for(let i=0;i<Math.min(priorityCount,a.priorityMissDates.length);i++){
  const left=a.priorityMissDates[i],right=b.priorityMissDates[i];
  for(let j=0;j<Math.max(left.length,right.length);j++){
   const x=left[j]<=cutoff?left[j]:Infinity,y=right[j]<=cutoff?right[j]:Infinity;
   if(x!==y)return x>y?-1:1;
   if(x===Infinity)break;
  }
  const progress=mobilizationOutlookDifference(a,b,i,cutoff)||bountyOutlookDifference(a,b,i,cutoff)||savingsDifference(a,b,i,cutoff)||vipProgressDifference(a,b,i,cutoff);if(progress)return progress;
 }
 return 0;
}

function earliestDifferentOutcome(states){
 const reference=states[0].priorityMissDates;
 let earliest=Infinity;
 for(const state of states.slice(1))for(let i=0;i<reference.length;i++){
  const left=reference[i],right=state.priorityMissDates[i];
  for(let j=0;j<Math.max(left.length,right.length);j++)if(left[j]!==right[j]){
   earliest=Math.min(earliest,left[j]??Infinity,right[j]??Infinity);
   break;
  }
 }
 return earliest;
}

function worth(s){return s.c/7+s.s+s.g*10+s.v*5000+s.a*500+s.k*62.5;}
function compare(a,b){return (a.configuredShop?0:a.monthMiss-b.monthMiss)||priorityDifference(a,b)||(a.configuredShop?a.monthMiss-b.monthMiss:0)||a.miss-b.miss||(b.passMet||0)-(a.passMet||0)||b.goals-a.goals||b.mr-a.mr||(a.paidGold||0)-(b.paidGold||0)||(b.energyScore||0)-(a.energyScore||0)||(b.vipMobilizationCash||0)-(a.vipMobilizationCash||0)||a.extraGold-b.extraGold||a.optionalGoldUsed-b.optionalGoldUsed||vipTimingDifference(a,b)||a.late-b.late||(a.shopTiming||0)-(b.shopTiming||0)||worth(b)-worth(a)||a.batches-b.batches;}

function buy(s,item,n,reason){
 if(!n)return;const key=item==='voucher'?'v':'g';s.c-=n*35000;s.stock[key]-=n;s[key]+=n*(key==='g'?500:1);s.batches++;const d=new Date(s.day),early=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)-2*DAY;if(s.day>early)s.late+=n;
 log(s,{date:iso(s.day),type:'shop',title:'Buy '+(key==='g'?(n*500).toLocaleString('en-US')+' Gold Bricks':n+' Mobilization Pack Voucher'+(n===1?'':'s')),detail:reason+' '+s.stock[key]+' '+(key==='g'?'Gold':'voucher')+' purchases remain this month.',spent:n*5000,quantity:n,item});
}
// Cash budgets count the base price; bonus Gold is inventory, never budget spending.
function budgetLimit(cfg,kind,day){const begin=date(cfg.asOf),week=d=>d-((new Date(d).getUTCDay()+6)%7)*DAY,same=kind==='Daily'?day===begin:kind==='Weekly'?week(day)===week(begin):month(day)===month(begin);return Math.min(cfg['gold'+kind+'Budget']??Infinity,same?(cfg['gold'+kind+'Left']??Infinity):Infinity);}
function cashRoom(cfg,ledger,day){
 const key=iso(day),week=d=>d-((new Date(d).getUTCDay()+6)%7)*DAY;
 const used=test=>ledger.reduce((n,p)=>n+(test(date(p.date))?p.paid:0),0);
 return Math.max(0,Math.min(budgetLimit(cfg,'Daily',day)-used(d=>d===day),budgetLimit(cfg,'Weekly',day)-used(d=>week(d)===week(day)),budgetLimit(cfg,'Monthly',day)-used(d=>month(d)===month(day))));
}
function blockingGoldBudgets(cfg,ledger,deadline,required){
 const begin=Math.max(date(cfg.asOf),cfg.cashEarliest??-Infinity);
 const week=day=>iso(day-((new Date(day).getUTCDay()+6)%7)*DAY);
 return [['Daily',iso],['Weekly',week],['Monthly',month]].filter(([kind,key])=>{
  const spent=new Map();
  for(const {date:stamp,paid} of ledger){
   const period=key(date(stamp));
   spent.set(period,(spent.get(period)||0)+paid);
  }
  const counted=new Set();
  let capacity=0;
  for(let day=begin;day<=deadline;day+=DAY){
   const period=key(day);
   if(counted.has(period))continue;
   counted.add(period);
   const room=Math.max(0,budgetLimit(cfg,kind,day)-(spent.get(period)||0));
   capacity+=Math.floor(room/500)*500;
   if(capacity>=required)return false;
  }
  return true;
 }).map(([kind])=>kind.toLowerCase());
}
const energyLootTiers=shopData.energyLootQuest;
const energyLootTier=paid=>energyLootTiers.findLastIndex(tier=>paid>=tier.paid)+1;
function energyPaidTotals(cfg,ledger){
 const totals=new Map(cfg.energyWindows.map(window=>[window.start,window.priorPaid]));
 for(const item of ledger){
  const window=cfg.energyDays.get(date(item.date));
  if(window)totals.set(window.start,totals.get(window.start)+item.paid);
 }
 return totals;
}
function energyPoints(state,cfg){
 state.energyScore=[...energyPaidTotals(cfg,state.cashLedger).values()].reduce((sum,paid)=>sum+energyLootTier(paid),0);
}
function reserveCash(cfg,ledger,paid,deadline,direct=false,preferEnergy=false){
 const prefer=preferEnergy&&!direct&&cfg.focusVipEnergy;
 const unlimited=[cfg.goldDailyBudget,cfg.goldWeeklyBudget,cfg.goldMonthlyBudget,cfg.goldDailyLeft,cfg.goldWeeklyLeft,cfg.goldMonthlyLeft].every(x=>x==null);
 if(unlimited&&!prefer)return iso(deadline);
 const cache=cfg.cashDateCache;
 const key=cache&&[deadline,paid,direct,prefer,cfg.cashEarliest,...ledger.map(entry=>entry.date+':'+entry.paid)].join('|');
 if(cache?.has(key))return cache.get(key);
 const days=new Map(),weeks=new Map(),months=new Map(),week=d=>d-((new Date(d).getUTCDay()+6)%7)*DAY;
 for(const p of ledger){const day=date(p.date),w=week(day),m=p.date.slice(0,7);days.set(day,(days.get(day)||0)+p.paid);weeks.set(w,(weeks.get(w)||0)+p.paid);months.set(m,(months.get(m)||0)+p.paid);}
 const energyPaid=prefer?energyPaidTotals(cfg,ledger):null;
 let best=unlimited?deadline:null,bestWeekly=Infinity,bestEnergy=0;
 for(let day=direct?deadline:Math.max(date(cfg.asOf),cfg.cashEarliest??-Infinity);day<=deadline;day+=DAY){
  const weekly=weeks.get(week(day))||0;
  const room=Math.min(budgetLimit(cfg,'Daily',day)-(days.get(day)||0),budgetLimit(cfg,'Weekly',day)-weekly,budgetLimit(cfg,'Monthly',day)-(months.get(month(day))||0));
  if(room<paid)continue;
  const window=prefer?cfg.energyDays.get(day):null,total=window?energyPaid.get(window.start):0;
  const benefit=window&&energyLootTier(total)<energyLootTiers.length
   ?(energyLootTier(total+paid)-energyLootTier(total))*100000+Math.min(40000,total+paid):0;
  if(benefit>bestEnergy||(benefit===bestEnergy&&(!unlimited||benefit)&&weekly<bestWeekly)){
   best=day;bestWeekly=weekly;bestEnergy=benefit;
   if(!prefer&&!weekly)break;
  }
 }
 const result=best===null?null:iso(best);
 if(cache){
  if(cache.size>=12000)cache.clear();
  cache.set(key,result);
 }
 return result;
}
const goldBundleCache=new Map();
function fewestGoldPacks(units,maxPack){
 const key=units+':'+maxPack;
 if(goldBundleCache.has(key))return goldBundleCache.get(key);
 const available=shopData.paidGoldPacks.filter(pack=>pack.gold<=maxPack);
 const best=Array(units+1).fill(null);best[0]=[];
 for(let sum=1;sum<=units;sum++)for(const pack of available){
  const size=pack.gold/500,previous=best[sum-size];
  if(previous&&(!best[sum]||previous.length+1<best[sum].length))best[sum]=[...previous,pack];
 }
 const packs=best[units]?.sort((a,b)=>b.gold-a.gold);
 goldBundleCache.set(key,packs);
 return packs;
}
function fundGold(s,orders,cfg,retainedGold=0){
 let choices=[{...copy(s),paymentPlan:[]}];
 for(const order of orders){const next=[];
  const requiredGold=order.cost+retainedGold;
  for(const state of choices){
   if(state.g>=requiredGold){const t=copy(state);t.g-=order.cost;t.paymentPlan=[...state.paymentPlan,{...order,method:"gold"}];next.push(t);continue;}
   if(!cfg.allowExtraGold)continue;
   const ledger=state.cashLedger||[],directDate=order.allowDirect===false||state.g<retainedGold?null:reserveCash(cfg,ledger,order.cost,state.day,true);
   if(directDate){const t=copy(state),payment={date:directDate,paid:order.cost,received:0,bonus:0,direct:true,name:order.name};t.cashLedger=[...ledger,payment];t.paymentPlan=[...state.paymentPlan,{...order,method:"cash"}];t.paidGold=(t.paidGold||0)+order.cost;log(t,{date:iso(t.day),type:'cash_purchase',title:'Buy '+order.name+' Directly With Real Money',detail:'Full price: '+order.cost.toLocaleString('en-US')+' Gold equivalent. Owned Gold is retained; no partial cash payment.',paidGold:order.cost,directPurchase:order.name,status:'Required'});next.push(t);}
   // Enumerate minimum-cost combinations from the actual top-up denominations.
   const units=Math.ceil((requiredGold-state.g)/1.05/500);
   const packLimit=Math.min(units*500,cfg.goldDailyBudget??Infinity,cfg.goldWeeklyBudget??Infinity,cfg.goldMonthlyBudget??Infinity);
   // Keep the same base cost while trying fewer purchases first. If a pack
   // will not fit the remaining budget on any date, retry with smaller packs.
   for(let limit=packLimit;limit>=500;){
    const packs=fewestGoldPacks(units,limit);
    const trial=[...ledger];
    let failedPack;
    for(const pack of packs){
     const when=reserveCash(cfg,trial,pack.gold,state.day,false,order.vip);
     if(!when){failedPack=pack.gold;break;}
     trial.push({date:when,paid:pack.gold,received:pack.gold+pack.bonus,bonus:pack.bonus,direct:false,name:order.name});
    }
    if(failedPack){limit=failedPack-1;continue;}
    const t=copy(state);t.cashLedger=trial;for(const payment of trial.slice(ledger.length)){t.g+=payment.received;t.extraGold+=payment.received;t.paidGold=(t.paidGold||0)+payment.paid;t.bonusGold=(t.bonusGold||0)+payment.bonus;log(t,{date:iso(t.day),purchaseDate:payment.date,neededBy:iso(t.day),fundingGoal:order.name,type:'acquire_gold',title:'Buy '+payment.paid.toLocaleString('en-US')+' Gold Pack',detail:'Pay for '+payment.paid.toLocaleString('en-US')+' Gold; receive '+payment.received.toLocaleString('en-US')+' Gold including '+payment.bonus.toLocaleString('en-US')+' bonus Gold. Save for '+order.name+'.',extraGold:payment.received,paidGold:payment.paid,bonusGold:payment.bonus,status:'Required'});}t.g-=order.cost;t.paymentPlan=[...state.paymentPlan,{...order,method:"gold"}];next.push(t);
    break;
   }
  }
  if(cfg.focusVipEnergy&&!s.projection)for(const candidate of next)energyPoints(candidate,cfg);
  next.sort((a,b)=>(a.paidGold||0)-(b.paidGold||0)||(b.energyScore||0)-(a.energyScore||0)||b.g-a.g||(a.cashLedger?.length||0)-(b.cashLedger?.length||0));choices=next.slice(0,1);if(!choices.length)return null;
 }
 choices.sort((a,b)=>(a.paidGold||0)-(b.paidGold||0)||b.g-a.g);return choices[0];
}
function addEnergyLootRewards(rows,cfg,state){
 const totals={hero:0,skill:0,legendary:0},byDay=new Map();
 for(const item of state.cashLedger){
  const day=date(item.date);
  if(cfg.energyDays.has(day))byDay.set(day,(byDay.get(day)||0)+item.paid);
 }
 const paidByWindow=new Map(cfg.energyWindows.map(window=>[window.start,window.priorPaid]));
 for(const [day,amount] of [...byDay].sort((a,b)=>a[0]-b[0])){
  const window=cfg.energyDays.get(day),previous=paidByWindow.get(window.start),paid=previous+amount;
  paidByWindow.set(window.start,paid);
  const reached=energyLootTier(paid),before=energyLootTier(previous);
  if(reached<=before)continue;
  const reward={hero:0,skill:0,legendary:0};
  for(const tier of energyLootTiers.slice(before,reached))for(const key of Object.keys(reward))reward[key]+=tier[key];
  for(const key of Object.keys(totals))totals[key]+=reward[key];
  const stamp=iso(day),after=rows.findIndex(row=>row.date>stamp),index=after<0?rows.length:after;
  rows.splice(index,0,{date:stamp,start:iso(window.start),end:iso(window.end),type:'energy_loot',event:'Energy Loot Quest',
   title:'Claim Energy Loot Quest rewards',detail:'Paid Gold equivalent in this Total Mobilization event counts toward these rewards.',
   energyPaid:paid,energyMilestone:energyLootTiers[reached-1].paid,energyReward:reward,balance:{...(rows[index-1]?.balance||balance(state))}});
 }
 return totals;
}

function spreadGoldPurchases(rows,cfg){
 const acquisitions=rows.filter(r=>r.type==='acquire_gold');if(!acquisitions.length)return rows;
 const byDate=new Map();for(const row of rows){if(!byDate.has(row.date))byDate.set(row.date,[]);byDate.get(row.date).push(row);}for(const row of acquisitions)if(!byDate.has(row.purchaseDate))byDate.set(row.purchaseDate,[]);
 let delta=0,previous={crystals:cfg.amethyst,silver:cfg.silver,gold:cfg.gold,vouchers:cfg.vouchers,ammo:cfg.ammo,coins:cfg.coins,bountyBullets:cfg.bountyBullets||0,weeklyTakeAll:cfg.weeklyTakeAll||0,advancedPass:cfg.advancedPass||0,premiumPass:cfg.premiumPass||0,monthlyPass:cfg.monthlyPass||0};const out=[];
 const emit=row=>{if(row.type==='acquire_gold'){delta-=row.extraGold;return;}previous={...row.balance,gold:row.balance.gold+delta};out.push({...row,balance:{...previous}});};
 for(const [day,dayRows] of [...byDate].sort((a,b)=>a[0].localeCompare(b[0]))){let i=0;while(i<dayRows.length&&['week','income','reset','schedule','event_start'].includes(dayRows[i].type))emit(dayRows[i++]);for(const row of acquisitions.filter(r=>r.purchaseDate===day)){delta+=row.extraGold;previous={...previous,gold:previous.gold+row.extraGold};out.push({...row,date:day,balance:{...previous}});}for(;i<dayRows.length;i++)emit(dayRows[i]);}return out;
}

function futureAmmo(event,after){let n=0;for(let i=0;i<5;i++)if(event.start+i*DAY>after)n+=22;return n;}
function futureCoins(event,after){let n=0;for(let i=0;i<6;i++)if(event.start+i*DAY>after)n+=60;return n;}
function daily(s,day,cfg,first,event){
 if(!first&&event.name==='Glittering Market'&&day>=event.start&&day<=event.end){s.k+=60;log(s,{date:iso(day),type:'coin_income',event:event.name,title:'Collect 60 Glitter Coins',detail:'Daily Diamond purchase: 60 Coins. Diamond costs are not tracked.'});}
 s.day=day;s.weekly=cfg.weekly;s.incomeConfig=cfg;if(cfg.dailyAmmo&&!first&&event.name==='Bullseye'&&day>=event.start&&day<=event.start+4*DAY){s.a+=22;log(s,{date:iso(day),type:'ammo_income',title:'Collect 22 Ammo',detail:'Bullseye daily Ammo, Tuesday–Saturday.'});}
 if(cfg.bountyGoal!=null&&!first&&event.name==='Bounty Hunter'&&day>=event.start&&day<=event.end){
  s.bountyBullets+=bountyDailyBullets;
  s.s+=bountyData.blitz.silver;
  log(s,{date:iso(day),type:'bounty_income',event:event.name,title:'Collect Bounty Hunter rewards',
   bountyFreeBullets,bountyBlitzBullets:bountyData.blitz.bullets,bountyBlitzSilver:bountyData.blitz.silver,
   detail:'Free and Diamond packs plus Bounty Blitz rewards.'});
 }
 if(month(day)!==s.month){s.month=month(day);s.stock=monthlyStock(cfg);log(s,{date:iso(day),type:'reset',title:'Crystal shop resets',detail:'New monthly stock is available. Keep crystals liquid for upcoming events; remaining monthly purchases are batched before reset.'});}
 if(!first){
  const weekday=new Date(day).getUTCDay();
  const dailySources=[
   ['VS Chests',weekday!==0?dailyVsChestUnits:0],
   ['Daily Attack Chest',weekday!==0?dailyAttackChestUnits:0],
   ['Factory Production',cfg.factory||0],
  ];
  const collections=cfg.sixDayIncome?[
   ['Weekly Boss Damage',weeklyBossUnits(cfg,day,weekday)],
   [dailySources.filter(([,units])=>units).map(([name])=>name).join(' + '),dailySources.reduce((total,[,units])=>total+units,0)],
  ]:[['Projected Crystal Income',incomeUnits(cfg,day)]];
  for(const [source,units] of collections)if(units){
   s.c+=units;
   log(s,{date:iso(day),type:'income',title:'Collect '+(units/7).toLocaleString('en-US')+' Crystals — '+source,detail:source+' collection.',income:units/7,source});
  }
 }

 if(day===event.start||(first&&event.current))log(s,{date:iso(day),start:iso(event.start),end:iso(event.end),type:'event_start',title:(day===event.start?'Event starts — ':'Current event — ')+event.name,detail:event.skip?'Already finished; no further event spending is scheduled.':'Keep resources available for this event. Required purchases are batched on its action date. '+(event.phaseNote||''),status:event.skip?'Finished':undefined});
 const now=new Date(day),reset=Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1);
 s.reserve=cfg.shopTargets?0:Math.max(0,(s.stock.g+s.stock.v)*35000-incomeBetween(cfg,day,reset-DAY));
}

const monthlyItems={s:{cap:50,cost:5000,amount:5000,state:'s',item:'silver',name:'Silver Bricks'},g:{cap:24,cost:5000,amount:500,state:'g',item:'gold',name:'Gold Bricks'},v:{cap:20,cost:5000,amount:1,state:'v',item:'voucher',name:'Mobilization Pack Vouchers'},pw:{cap:2,cost:20000,amount:1,state:'pw',item:'weeklyTakeAll',name:'Weekly Take All Vouchers'},pa:{cap:4,cost:5000,amount:1,state:'pa',item:'advancedPass',name:'Advanced Battle Pass Voucher I'},pp:{cap:2,cost:20000,amount:1,state:'pp',item:'premiumPass',name:'Premium Battle Pass Voucher I'},d:{cap:80,cost:500,amount:100,state:'diamonds',item:'diamonds',name:'Diamonds'}};
function monthLastDay(day){
 const current=new Date(day);
 return Date.UTC(current.getUTCFullYear(),current.getUTCMonth()+1,0);
}
function monthlyStock(cfg){
 return {s:cfg.capSilver,g:cfg.capGold,v:cfg.capVoucher,pw:2,pa:4,pp:2,d:80};
}
function monthlyNeeds(s,cfg){return Object.fromEntries(Object.entries(monthlyItems).map(([k,m])=>[k,Math.max(0,Math.min(m.cap,Number(cfg.shopTargets[k])||0)-(m.cap-(s.stock[k]||0)))]));}
function monthlyBuy(s,k,n,cfg){if(!n)return;const m=monthlyItems[k];s.c-=n*m.cost*7;s.stock[k]-=n;s[m.state]=(s[m.state]||0)+n*m.amount;s.batches++;s.shopTiming=(s.shopTiming||0)+(s.day-date(cfg.asOf))/DAY*n;log(s,{date:iso(s.day),type:'shop',title:'Buy '+(n*m.amount).toLocaleString('en-US')+' '+m.name,detail:'Counts toward the monthly Crystal Shop target.',quantity:n,item:m.item,spent:n*m.cost,monthlyTarget:true});}
function configuredMonthClose(s,cfg){
 const needs=monthlyNeeds(s,cfg),keys=Object.keys(needs).filter(key=>needs[key]>0);
 const out=[copy(s)],seen=new Set();
 for(let offset=0;offset<keys.length;offset++)for(const direction of [1,-1]){
  const t=copy(s),purchased=keys.map(()=>0);
  for(let i=0;i<keys.length;i++){
   const index=(offset+direction*i+keys.length)%keys.length,k=keys[index];
   const n=Math.min(needs[k],Math.floor(t.c/(monthlyItems[k].cost*7)));
   monthlyBuy(t,k,n,cfg);
   purchased[index]=n;
  }
  const signature=purchased.join(',');
  if(purchased.some(Boolean)&&!seen.has(signature)){seen.add(signature);out.push(t);}
 }
 for(const t of out){
  const missing=Object.entries(monthlyNeeds(t,cfg)).filter(([,count])=>count>0);
  const left=missing.reduce((sum,[,count])=>sum+count,0);
  t.monthMiss+=left;
  recordPriority(t,cfg,'shopMonthly',!left);
  log(t,{
   date:iso(t.day),type:left?'warning':'month_end',title:left?'Monthly Shop Target Shortfall':'Monthly Shop Targets Complete',
   detail:left?missing.map(([key,count])=>count+' '+monthlyItems[key].name+' purchases').join(', ')+' still needed.':'All selected monthly purchase targets are met.',
   ...(left?{missingShopItems:Object.fromEntries(missing.map(([key,count])=>[monthlyItems[key].item,count]))}:{}),
  });
 }
 return out;
}

function monthClose(s,cfg){
 if(cfg?.shopTargets)return configuredMonthClose(s,cfg);
 const max=Math.min(s.stock.v+s.stock.g,Math.floor(s.c/35000)),out=[];
 // Compare spending versus saving, and both inventory mixes, at the true monthly deadline.
 const totals=max<=100?Array.from({length:max+1},(_,i)=>i):[0,...Array.from({length:50},(_,i)=>Math.floor(max*(i+1)/50))];
 for(const total of totals){const lo=Math.max(0,total-s.stock.g),hi=Math.min(total,s.stock.v);
  for(const v of new Set([lo,hi,Math.max(lo,Math.min(hi,20-s.v))])){
   const t=copy(s);buy(t,'voucher',v,'Month-end bulk purchase. Bank vouchers for upcoming Mobilization events.');buy(t,'gold',total-v,'Month-end bulk purchase. Bank Gold for upcoming events.');
   const left=t.stock.g+t.stock.v;t.monthMiss+=left;
   log(t,{
    date:iso(t.day),type:left?'warning':'month_end',title:left?'Monthly buyout shortfall':'Monthly buyout complete',
    detail:left?t.stock.v+' Pack Voucher and '+t.stock.g+' Gold purchases left unbought. Available crystals cannot fund the remaining monthly commitment on this path.':'All monthly Gold and Pack Voucher stock purchased. Resources carry into next month.',
    ...(left?{missingShopItems:{...(t.stock.v?{voucher:t.stock.v}:{}),...(t.stock.g?{gold:t.stock.g}:{})}}:{}),
   });
   out.push(t);
  }
 }
 return out;
}
function silver(s,amount){const n=Math.max(0,Math.ceil((amount-s.s)/5000));if(n>s.stock.s||n*35000>Math.max(0,s.c-balance(s).reserve*7))return false;s.stock.s-=n;s.c-=n*35000;s.s+=n*5000;if(n)log(s,{date:iso(s.day),type:'shop',title:'Buy '+(n*5000).toLocaleString('en-US')+' Silver Bricks',detail:n+' Crystal Shop exchange(s). Save these for the event purchase below. '+s.stock.s+' Silver purchases remain this month.',exchanges:n,quantity:n,item:'silver'});s.s-=amount;return n;}
function bountyRun(state,event){
 if(state.bountyRun?.start===event.start)return state.bountyRun;
 const progress=event.progress;
 return {start:event.start,goldPremium:progress?.bountyGoldPremium||0,goldLuxury:progress?.bountyGoldLuxury||0,
  voucherV:progress?.bountyVoucherPacks||0};
}

function bountyDayOptions(state,event,cfg){
 const run=bountyRun(state,event),progress=event.progress;
 const pack=bountyData.voucherPack,stamp=iso(state.day);
 const usedToday=progress?.bountyPacksDate===stamp?progress.bountyPacksToday:{};
 const pastDays=Math.round((state.day-event.start)/DAY);
 // An aggregate can only pin down today's purchases when it exceeds earlier daily stock.
 const availableToday=(key,limit)=>limit-Math.max(usedToday?.[key]||0,run[key]-pastDays*limit);
 const dates={date:stamp,start:iso(event.start),end:iso(event.end),event:event.name,type:'event',status:'Met',bountyDailyPurchase:true};
 const voucherCount=Math.min((cfg.bountyVoucherPacks||0)-run.voucherV,pack.dailyLimit*bountyEventDays-run.voucherV,availableToday('voucherV',pack.dailyLimit));
 let choices=[state];
 for(let n=1;n<=voucherCount;n++){
  const candidate=copy(state),cost=n*pack.cost;
  if(silver(candidate,cost)===false)break;
  candidate.bountyRun={...run,voucherV:run.voucherV+n};
  log(candidate,{...dates,title:'Buy '+n+' × '+pack.name,silver:cost,bountyVoucherPacks:n,bountyVoucherCount:n*pack.vouchers,
   detail:'Wandering Merchant purchase. Up to '+pack.dailyLimit+' packs each event day.'});
  choices.push(candidate);
 }
 const target=Number(cfg.bountyGoal)||0;
 for(const goldPack of bountyGoldPacks){
  if(run[goldPack.key]>=goldPack.limit*bountyEventDays||availableToday(goldPack.key,goldPack.limit)<=0)continue;
  const next=choices.slice();
  for(const candidate of choices){
   const counts=bountyRun(candidate,event);
   const required=counts[goldPack.key]<(cfg[goldPack.id]||0);
   const projected=candidate.bountyBullets+(progress?.bountyShots||0)+bountyDaysLeft(event,state.day)*bountyDailyBullets;
   if(!required&&(!cfg.bountyUseSavedGold||projected>=target))continue;
   const fundedState=copy(candidate);
   const stock=Math.min(Math.max(0,Math.ceil((goldPack.cost-fundedState.g)/500)),fundedState.stock.g,Math.floor(fundedState.c/35000));
   buy(fundedState,'gold',stock,'Gold for '+goldPack.name+'.');
   const funded=fundGold(fundedState,[{name:goldPack.name,cost:goldPack.cost}],cfg);
   if(!funded)continue;
   funded.bountyRun={...counts,[goldPack.key]:counts[goldPack.key]+1};
   funded.bountyBullets+=goldPack.bullets;
   if(!required)funded.optionalGoldUsed+=goldPack.cost;
   log(funded,{...dates,title:'Buy 1 '+goldPack.name,bountyPacks:{[goldPack.key]:1},
    gold:funded.paymentPlan[0].method==='cash'?0:goldPack.cost,paymentPlan:funded.paymentPlan,
    detail:'Adds '+goldPack.bullets+' Bounty Bullets. Max 1 Daily.'});
   next.push(funded);
  }
  choices=next;
 }
 return choices;
}

function bountySilverBudget(state){
 const exchanges=Math.floor(Math.max(0,state.c-balance(state).reserve*7)/35000);
 return state.s+Math.min(state.stock.s||0,exchanges)*5000;
}

function affordableBountyBullets(funds,remainingPacks){
 let bullets=0;
 for(const [index,pack] of bountyData.silverPacks.entries()){
  const count=Math.min(remainingPacks?.[index]??pack.limit,Math.floor(funds/pack.cost));
  bullets+=count*pack.bullets;
  funds-=count*pack.cost;
 }
 return bullets;
}

function bountyClose(state,event,cfg,push){
 const run=bountyRun(state,event),progress=event.progress;
 const previous=progress?.bountyShots||0;
 const goals=bountyLevels(cfg),target=goals.at(-1).bullets;
 const rewardBefore=bountyMilestones.findLast(m=>m.bullets<=previous)||{decoration:0,luxury:0};
 const [valueII,valueIII]=bountyData.silverPacks;
 const needII=Math.max(0,(cfg.bountyII||0)-(progress?.bountyValueII||0));
 const needIII=Math.max(0,(cfg.bountyIII||0)-(progress?.bountyValueIII||0));
 const limitII=Math.max(0,(target>300?valueII.limit:cfg.bountyII||0)-(progress?.bountyValueII||0));
 const limitIII=Math.max(0,(target>300?valueIII.limit:cfg.bountyIII||0)-(progress?.bountyValueIII||0));
 const funds=bountySilverBudget(state);
 const cycle=target===3000?cfg.projectBountyCycle?.(state,event):null;
 const reachable=cycle?previous+state.bountyBullets+affordableBountyBullets(funds,[limitII,limitIII]):0;
 const due=state.bountyFollowUp===event.deadline;
 const options=new Map();
 for(let n=0;n<=limitII;n++)for(let q=0;q<=limitIII;q++){
  const cost=n*valueII.cost+q*valueIII.cost;
  if(cost>funds)continue;
  const bullets=n*valueII.bullets+q*valueIII.bullets;
  const available=previous+state.bountyBullets+bullets;
  const saving=cycle&&available<target;
  const nextBullets=saving?cycle.bulletsAfterSpending(cost):0;
  // A lower milestone may use only the Bullets that the next 3,000-shot run can spare.
  const shootLimit=saving?Math.min(available,available+nextBullets-target):available;
  const possible=goals.filter(m=>m.bullets>previous&&m.bullets<=shootLimit);
  const highestShot=possible.at(-1)?.bullets??previous;
  const shots=cycle||!possible.length?[highestShot]:possible.map(m=>m.bullets);
  for(const shot of shots){
   if(!cycle&&shot<300&&available>=300)continue;
   const nextTotal=saving?Math.min(target,available-shot+nextBullets):target;
   const key=[Math.min(n,needII),Math.min(q,needIII),shot].join();
   const old=options.get(key);
   if(!old||nextTotal>old.nextTotal||(nextTotal===old.nextTotal&&(cost<old.cost||(cost===old.cost&&bullets>old.bullets)))){
    options.set(key,{n,q,cost,bullets,shot,saving,nextTotal});
   }
  }
 }
 for(const {n,q,cost,bullets,shot,saving,nextTotal} of options.values()){
  const candidate=copy(state);
  if(silver(candidate,cost)===false)continue;
  const used=shot-previous;
  candidate.bountyBullets+=bullets-used;
  candidate.bountyRun=undefined;
  const readyNext=saving&&nextTotal>=target;
  const deferredReachable=saving&&reachable>=target;
  const savedForTarget=readyNext&&!due&&!deferredReachable;
  if(cycle)candidate.bountyFollowUp=readyNext?cycle.deadline:undefined;
  const missing={
   valueII:Math.max(0,needII-n),valueIII:Math.max(0,needIII-q),
   voucherV:Math.max(0,(cfg.bountyVoucherPacks||0)-run.voucherV),
   goldPremium:Math.max(0,(cfg.bountyGoldPremium||0)-run.goldPremium),
   goldLuxury:Math.max(0,(cfg.bountyGoldLuxury||0)-run.goldLuxury),
  };
  const packPriorities={valueII:'bountyII',valueIII:'bountyIII',voucherV:'bountyVoucherPacks',goldPremium:'bountyGoldPremium',goldLuxury:'bountyGoldLuxury'};
  for(const [key,id] of Object.entries(packPriorities))recordPriority(candidate,cfg,id,!missing[key]);
  for(const goal of goals.slice(1)){
   // Keep cheaper paths for higher priorities, but don't reward delaying a funded 3,000-shot run.
   recordPriority(candidate,cfg,bountyMilestoneId(goal),(!deferredReachable&&shot>=goal.bullets)||(goal.bullets===target&&savedForTarget));
  }
  const reward=bountyMilestones.findLast(m=>m.bullets<=shot)||{decoration:0,luxury:0};
  const bountyRewards={decoration:reward.decoration-rewardBefore.decoration,luxury:reward.luxury-rewardBefore.luxury};
  const met=(shot>=target||savedForTarget)&&!Object.values(missing).some(Boolean);
  if(!met)candidate.miss++;
  candidate.goals+=goals.filter(m=>m.bullets>previous&&m.bullets<=shot).length;
  candidate.goals+=(Math.min(n,needII)+Math.min(q,needIII))/Math.max(1,needII+needIII);
  for(const [key,id,previousPacks] of [
   ['voucherV','bountyVoucherPacks',progress?.bountyVoucherPacks||0],
   ['goldPremium','bountyGoldPremium',progress?.bountyGoldPremium||0],
   ['goldLuxury','bountyGoldLuxury',progress?.bountyGoldLuxury||0],
  ]){
   const remaining=Math.max(0,(cfg[id]||0)-previousPacks);
   if(remaining)candidate.goals+=Math.min(remaining,run[key]-previousPacks)/remaining;
  }
  const missedThisEvent=saving&&(due||deferredReachable)?target-shot-candidate.bountyBullets:0;
  const bountySaving=saving?{bullets:candidate.bountyBullets,date:cycle.date,shortfall:target-nextTotal,missedThisEvent}:undefined;
  let detail='Shot '+used.toLocaleString('en-US')+' Bounty Bullets. '+shot.toLocaleString('en-US')+' total this event.';
  if(bountySaving)detail+=' Save '+bountySaving.bullets.toLocaleString('en-US')+' Bounty Bullets toward the '+target.toLocaleString('en-US')+'-shot milestone on '+bountySaving.date+'.';
  push(candidate,detail,met?'Met':'Shortfall',
   {silver:cost,bountyPacks:{valueII:n,valueIII:q},bountyMissingPacks:missing,bountyGoal:target,
    bountyBulletsShot:used,bountyBulletTotal:shot,bountyRewards,bountySaving,bountyRewardTotals:{decoration:reward.decoration,luxury:reward.luxury}});
 }
}

function marketRoutes(s,cfg,progress,needs,saving){
 const maxII=Math.max(0,6-(progress.valueII||0)),maxIII=Math.max(0,15-(progress.valueIII||0));
 const availableSilver=s.s+Math.min(s.stock.s,Math.floor(Math.max(0,s.c-balance(s).reserve*7)/35000))*5000;
 const goldBudget=s.g+(cfg.glitterStoredGoldOnly?0:Math.min(s.stock.g,Math.floor(s.c/35000))*500);
 const valueII=cfg.glitterII??(cfg.glitterSix===false?0:6),valueIII=cfg.glitterIII||0;
 const goldTargets=cfg.glitterPackTargets||{};
 const result=[];
 for(const {g2,g5,g10,coins:goldCoins} of glitterGoldBundles(cfg,s.g,progress)){
  const gold=goldCoins*10;
  if(gold&&(!cfg.useGold||cfg.glitterStoredGoldOnly&&gold>s.g||!cfg.allowExtraGold&&gold>goldBudget))continue;
  const hasTargetedGold=Boolean(g2&&goldTargets.gold200||g5&&goldTargets.gold500||g10&&goldTargets.gold1000);
  const silverRoutes=new Map();
  for(const need of needs){
   if(goldCoins&&!hasTargetedGold&&(!need||goldCoins>need+999))continue;
   const bestByTargets=new Map();
   for(let p2=0;p2<=maxII&&p2*5000<=availableSilver;p2++){
    const affordable=Math.min(maxIII,Math.floor((availableSilver-p2*5000)/10000));
    const required=Math.max(0,Math.ceil((need-goldCoins-p2*80)/100));
    if(required>affordable&&!saving)continue;
    for(const wanted of new Set([required,Math.max(required,valueIII)])){
     const p3=Math.min(wanted,affordable);
     const cost=p2*5000+p3*10000,coins=p2*80+p3*100+goldCoins;
     const key=(p2>=valueII?1:0)+(p3>=valueIII?2:0);
     const previous=bestByTargets.get(key);
     const coverage=Math.min(need,coins);
     if(!previous||coverage>previous.coverage||coverage===previous.coverage&&cost<previous.cost){
      bestByTargets.set(key,{cost,coins,coverage,p2,p3,gold,g2,g5,g10});
     }
    }
   }
   for(const route of bestByTargets.values())silverRoutes.set(route.p2+':'+route.p3,route);
  }
  result.push(...silverRoutes.values());
 }
 return result;
}

function fundMarketRoute(state,route,cfg){
 const t=copy(state);
 if(silver(t,route.cost)===false)return;
 const needed=Math.max(0,Math.ceil((route.gold-t.g)/500));
 const shopGold=cfg.glitterStoredGoldOnly?0:Math.min(needed,t.stock.g,Math.floor(t.c/35000));
 buy(t,'gold',shopGold,'Gold for Glittering Market coin packs.');
 const orders=[];
 for(const [count,cost,name] of [[route.g2,2000,'Premium Glitter Coin Pack'],[route.g5,5000,'Luxury Glitter Coin Pack'],[route.g10,10000,'Supreme Glitter Coin Pack']]){
  for(let n=0;n<count;n++)orders.push({cost,name});
 }
 if(t.g>=route.gold){
  t.g-=route.gold;
  t.optionalGoldUsed+=route.gold;
  t.paymentPlan=orders.map(order=>({...order,method:'gold'}));
  return t;
 }
 const funded=fundGold(t,orders,cfg);
 if(funded)funded.optionalGoldUsed+=route.gold;
 return funded;
}

function marketOptions(state,event,cfg,progress,dailyCoins,push){
 const data=shopData.glitter,selected=data.purchases[cfg.glitterPurchaseGoal];
 const milestoneGoals=selectedGlitterMilestones(cfg);
 const selectedBase=selected&&!selected.mythics?selected:null;
 const projection=cfg.glitterProjection;
 const mythicProjection=/^glitter([345])$/.exec(projection||'');
 const projectPurchases=!projection||projection==='glitterBase'||mythicProjection;
 const base=projectPurchases&&selectedBase&&!state.glitterBasePurchased?selectedBase:null;
 const baseKey=base?cfg.glitterPurchaseGoal:undefined;
 const targetMythics=(!selected||!projectPurchases||projection==='glitterBase'||progress.glitterBasePurchased)?0:
  mythicProjection?Number(mythicProjection[1]):selected.mythics||5;
 const requestedMR=base?0:targetMythics;
 const priorMythics=progress.mythics||0;
 const mythicCosts=[0,3,4,5].filter(count=>count<=requestedMR).map(count=>Math.max(0,count-priorMythics)*300);
 const spendOptions=[...new Set(base?[0,base.coins]:mythicCosts)];
 const previousPackCoins=(progress.valueII||0)*80+(progress.valueIII||0)*100+
  (progress.gold200||0)*200+(progress.gold500||0)*500+(progress.gold1000||0)*1000;
 const remainingDailyCoins=futureCoins(event,date(cfg.asOf));
 const previouslyBought=progress.coinsBought??(previousPackCoins+dailyCoins-remainingDailyCoins);
 const baselineBought=previouslyBought+remainingDailyCoins;
 const countedDailyCoins=progress.coinsBought==null?dailyCoins:remainingDailyCoins;
 const requestedCoins=base?.coins||Math.max(0,requestedMR-priorMythics)*300;
 const remaining=Math.max(0,requestedCoins-state.k);
 const needs=[0,...milestoneGoals.map(amount=>Math.max(0,amount-baselineBought)),
  ...spendOptions.map(cost=>Math.max(0,cost-state.k))];
 let laterMilestoneCoins=0;
 if(base&&remaining){
  needs.push(Math.ceil(remaining/3),Math.ceil(2*remaining/3));
  const next=event.nextGlitterMarket;
  if(milestoneGoals.length&&next&&next.deadline-event.deadline<=PRIORITY_WINDOW){
   const baseRank=cfg.priorityOrder.indexOf('glitterBase');
   const silverCoins=data.silverPacks.reduce((sum,pack)=>sum+pack.limit*pack.coins,0);
   const goldCoins=cfg.useGold?data.goldPacks.reduce((sum,{coins,limit})=>sum+coins*Math.min(limit,cfg['glitterGold'+coins]??limit),0):0;
   const capacity=futureCoins(next,event.deadline)+silverCoins+goldCoins;
   for(const amount of milestoneGoals){
    const rank=cfg.priorityOrder.indexOf(glitterMilestoneId(amount));
    if(rank<0||rank>=baseRank||amount>capacity)continue;
    laterMilestoneCoins=amount;
    needs.push(Math.max(0,remaining-amount));
   }
  }
 }
 const routes=marketRoutes(state,cfg,progress,new Set(needs),!!base);
 for(const route of routes){
  const funded=fundMarketRoute(state,route,cfg);
  if(!funded)continue;
  const packs={valueII:route.p2,valueIII:route.p3,gold200:route.g2,gold500:route.g5,gold1000:route.g10};
  const packGoals={valueII:cfg.glitterII??(cfg.glitterSix===false?0:6),valueIII:cfg.glitterIII||0,...cfg.glitterPackTargets};
  const missingPacks=Object.fromEntries(Object.keys(packs).filter(key=>packs[key]<(packGoals[key]||0)).map(key=>[key,packGoals[key]-packs[key]]));
  // Milestones count this event's purchases independently of carried and spent Coins.
  const acquired=baselineBought+route.coins;
  const rewards=data.milestones.filter(reward=>reward.coins>previouslyBought&&reward.coins<=acquired);
  const allMilestonesMet=acquired>=(cfg.glitterMilestoneGoal||0);
  const gold=route.gold-funded.paymentPlan.filter(payment=>payment.method==='cash').reduce((total,payment)=>total+payment.cost,0);
  const affordableSpending=base&&base.coins<=state.k+route.coins?[base.coins]:spendOptions;
  for(const spend of affordableSpending){
   if(spend>state.k+route.coins)continue;
   const t=copy(funded),baseBought=base&&spend>0,mr=base?0:spend/300;
   t.k+=route.coins-spend;
   t.mr+=mr;
   const purchaseMet=spend>=requestedCoins;
   if(base){
    if(baseBought)t.glitterBasePurchased=true;
     // Prioritize enough savings to complement the next milestone without front-loading the same Coins.
     const savingsLimit=Math.max(0,base.coins-laterMilestoneCoins);
     t.savingProgress=[...state.savingProgress,{day:event.deadline,coins:baseBought?base.coins:Math.min(savingsLimit,t.k)}];
    recordPriority(t,cfg,'glitterBase',purchaseMet);
   }
   for(const amount of milestoneGoals)recordPriority(t,cfg,glitterMilestoneId(amount),acquired>=amount);
   // Rank locked Mythic goals as unavailable so delaying the prerequisite cannot improve their score.
   for(const count of [3,4,5])if(count<=targetMythics)recordPriority(t,cfg,'glitter'+count,!base&&priorMythics+mr>=count);
   recordPriority(t,cfg,'glitterSix',!missingPacks.valueII);
   recordPriority(t,cfg,'glitterIII',!missingPacks.valueIII);
   for(const key of ['gold200','gold500','gold1000'])recordPriority(t,cfg,'glitterPack_'+key,!missingPacks[key]);
    const savingForBase=base&&!baseBought;
    const recurringGoalsMet=allMilestonesMet&&!Object.keys(missingPacks).length;
    const status=!recurringGoalsMet?'Shortfall':savingForBase?'Saving':purchaseMet?'Met':'Shortfall';
   if(status==='Met')t.goals++;
    else t.miss++; // Keep deferred base purchases in the search score for comparing purchase dates.
   const detail=[
    acquired.toLocaleString('en-US')+' Coins bought this event.'+
     (countedDailyCoins?' Includes '+countedDailyCoins.toLocaleString('en-US')+' from '+(progress.coinsBought==null?'':'remaining ')+'daily Diamond packs.':''),
    base?(baseBought?'Buy '+base.name+' for '+spend.toLocaleString('en-US')+' Coins.':'Save '+t.k.toLocaleString('en-US')+' Coins toward '+base.name+'.'):
     spend?'Buy '+mr+' Mythic Blueprint'+(mr===1?'':'s')+' for '+spend.toLocaleString('en-US')+' Coins.':'',
   ].filter(Boolean).join(' ');
   const missingCoins=Math.max(0,requestedCoins-spend-t.k);
   const mythicsWithoutGold=Math.floor((state.k+route.p2*80+route.p3*100)/300);
   const additionalMythics=Math.max(0,mr-mythicsWithoutGold);
   push(t,detail,status,{
    silver:route.cost,gold,paymentPlan:funded.paymentPlan,glitterPacks:packs,glitterPackMissing:missingPacks,
    glitterMilestoneGoal:cfg.glitterMilestoneGoal||0,glitterMilestoneCoins:acquired,glitterMilestoneRewards:rewards,
    glitterBaseGoal:baseKey,glitterBasePurchased:baseBought?baseKey:undefined,
    glitterBaseName:base?.name,glitterBaseIcon:base?.icon,glitterBaseCost:base?.coins,
    coinsBought:route.coins,coinsAcquired:acquired,coinsSpent:spend,dailyCoins:countedDailyCoins,mr,requestedMR,requestedCoins,missingCoins,
    existingMythics:priorMythics,existingCoinSpend:progress.coinsSpent||0,
    additionalMythics,goldPerMythic:additionalMythics?route.gold/additionalMythics:null,
   });
  }
 }
}

function recordMobilizationPriorities(state,cfg,mob,status,extra){
 if(!mob.modern){
  recordPriority(state,cfg,'tm',status==='Met'||status==='Saving');
  return;
 }
 const bought=extra.mobilizationPurchaseProgress?.bought??mob.bought;
 for(const amount of selectedMobilizationMilestones(mob.target)){
  recordPriority(state,cfg,mobilizationMilestoneId(amount),status==='Saving'||bought>=amount);
 }
 recordPriority(state,cfg,'tmPackTargets',!extra.mobilizationMissingPacks?.some(Boolean));
}

function options(s,event,cfg){
 const mob=event.name==='Total Mobilization'?mobilizationPlan(cfg,event):null;
 const progress=event.progress||{},priorMythics=progress.mythics||0,priorCoinSpend=progress.coinsSpent||0;
 const dailyCoins=event.name==='Glittering Market'?(progress.freeCoins==null?360:progress.freeCoins+futureCoins(event,date(cfg.asOf))):0;
 const existingGlitterPacks=event.name==='Glittering Market'&&(progress.valueII||progress.valueIII)?
  {valueII:progress.valueII||0,valueIII:progress.valueIII||0}:undefined;
 if(cfg.bountyGoal==null&&event.progress&&event.name==='Bounty Hunter'&&cfg.bountyII!=null)cfg={...cfg,bountyII:Math.max(0,cfg.bountyII-(progress.bountyValueII||0)),bountyIII:Math.max(0,(cfg.bountyIII||0)-(progress.bountyValueIII||0))};
 if(event.progress&&event.name==='Glittering Market'){
  cfg={...cfg,glitterII:Math.max(0,(cfg.glitterII??(cfg.glitterSix===false?0:6))-(progress.valueII||0)),
   glitterIII:Math.max(0,(cfg.glitterIII||0)-(progress.valueIII||0)),
   glitterPackTargets:Object.fromEntries(Object.entries(cfg.glitterPackTargets||{}).map(([key,count])=>[key,Math.max(0,count-(progress[key]||0))]))};
 }
 const out=[], push=(t,detail,status,extra={})=>{if(!event.skip){if(event.name==='Bullseye')recordPriority(t,cfg,'bull',status==='Met');if(mob)recordMobilizationPriorities(t,cfg,mob,status,extra);if(event.name==='Bounty Hunter'&&cfg.bountyGoal==null){if(cfg.bountyII!=null){recordPriority(t,cfg,'bountyII',(extra.bountyPacks?.valueII||0)>=cfg.bountyII);recordPriority(t,cfg,'bountyIII',(extra.bountyPacks?.valueIII||0)>=(cfg.bountyIII||0));}else recordPriority(t,cfg,'bounty',status==='Met'||status==='Not targeted');}if(event.name==='Glittering Market'&&cfg.glitterPurchaseGoal==null){if(cfg.glitterBuyGoal)recordPriority(t,cfg,'glitterBuy',(extra.coinsAcquired||0)>=cfg.glitterBuyGoal);if(cfg.glitterCustomGoal)recordPriority(t,cfg,'glitterCustom',(extra.coinsSpent||0)>=cfg.glitterCustomGoal);for(const key of ['gold200','gold500','gold1000'])if(cfg.glitterPackTargets?.[key])recordPriority(t,cfg,'glitterPack_'+key,(extra.glitterPacks?.[key]||0)>=cfg.glitterPackTargets[key]);recordPriority(t,cfg,'glitterSix',(extra.glitterPacks?.valueII||0)>=(cfg.glitterII??(cfg.glitterSix===false?0:6)));recordPriority(t,cfg,'glitterIII',(extra.glitterPacks?.valueIII||0)>=(cfg.glitterIII||0));recordPriority(t,cfg,'glitter3',(extra.mr||0)+priorMythics>=3);if(cfg.reward1000)recordPriority(t,cfg,'glitter1000',(extra.coinsSpent||0)+priorCoinSpend>=1000);if(cfg.mr4)recordPriority(t,cfg,'glitter4',(extra.mr||0)+priorMythics>=4);if(cfg.mr5)recordPriority(t,cfg,'glitter5',(extra.mr||0)+priorMythics>=5);}}if(mob&&!mob.modern&&status==='Met'){
   const reward=mobilizationRewards(mob.bundle.units,mob.previous,mob.onHand),couponsTotal=mob.previous+reward.spend;
   t.mobilizationMR+=reward.mr;
   extra={...extra,mr:reward.mr,mobilizationPacks:mob.bundle.counts,couponsPurchased:reward.purchased,couponBonuses:reward.bonus,
    couponsSpent:reward.spend,couponsTotal,couponsUsedFromInventory:mob.onHand,...(mob.target?{couponsTarget:mob.target}:{})};
   if(reward.purchased)detail+=' Buy '+reward.purchased+' Coupons and spend '+reward.spend+' including '+reward.bonus+' from newly reached milestones.';
  }log(t,{date:iso(event.deadline),start:iso(event.start),end:iso(event.end),type:'event',event:event.name,reward1000Goal:event.name==='Glittering Market'&&!event.skip&&!!cfg.reward1000,title:eventPurchaseTitle(event.name,status,extra),detail,status,...extra,...(existingGlitterPacks?{existingGlitterPacks}:{}),exchanges:undefined});if(!event.skip)log(t,{date:iso(event.end),type:'event_end',title:'Event ends — '+event.name,detail:'Last day for this event’s purchases and rewards. Saved inventory remains available for future events.'});out.push(t);};
 if(event.skip){
  const completed=copy(s);
  if(mob&&event.current&&cfg.tmMode==='save'&&cfg.finished==='yes'&&s.day<=event.end)completed.tmLastEvent=event.start;
  push(completed,'Marked finished; inventory is already after this event.','Finished');return out;
 }
 if(event.name==='Bullseye'){
  const rounds=progress.roundsFinished;
  // Scale the configured Round 20 Ammo estimate by the reported progress.
  const previous=rounds==null?(progress.ammoUsed||0):Math.floor(cfg.bullseyeValue*rounds/bullseyeGoalRounds);
  const target=Math.max(0,cfg.bullseyeValue-previous);
  const t=copy(s);
  t.a+=cfg.dailyAmmo?0:(event.current?cfg.remainingAmmo:110);
  const packs=Math.max(0,cfg.bullAutoBuy===false?0:Math.ceil((target-t.a)/10),(cfg.bullMinPacks||0)-(progress.ammoPacks||0));
  const buy=packs+(progress.ammoPacks||0)<=5?silver(t,packs*5000):false;
  if(buy!==false){
   t.a+=packs*10;
   if(packs>0)t.goals++;
   if(t.a>=target){
    t.a-=target;
    const mr=target>0?2:0;
    t.mr+=mr;
    const detail=target?packs+' × Loot Special Ammo Pack II; use '+target+' ammo. Earn 2 MR.':'The estimated Ammo target was already reached.';
    push(t,detail,'Met',{silver:packs*5000,exchanges:buy,mr,ammoUsed:target,ammoTotal:previous+target,roundsFinished:bullseyeGoalRounds});
   }else{
    t.miss++;
    push(t,'Bought the selected minimum packs. '+(target-t.a)+' more ammo needed; automatic top-up is off.','Shortfall',{silver:packs*5000,mr:0,ammoTotal:previous,...(rounds==null?{}:{roundsFinished:rounds})});
   }
  }
  const skip=copy(s);
  skip.a+=cfg.dailyAmmo?0:(event.current?cfg.remainingAmmo:110);
  skip.miss++;
  push(skip,'Save ammo for next time. This Bullseye target is not funded.','Shortfall',{ammoTotal:previous,...(rounds==null?{}:{roundsFinished:rounds})});
 }else if(mob?.modern){
  modernMobilizationOptions(s,event,cfg,mob,push);
 }else if(mob&&mob.bundle?.units===0){
  const t=copy(s);
  if(cfg.tmMode==='save'){
   t.tmLastEvent=event.start;
  }
  push(t,mob.onHand?'Spend saved Mobilization Coupons to reach the selected milestone.':'The selected coupon milestone is already reached.','Met',{vouchers:0,gold:0});
 }else if(mob&&cfg.tmMode==='save'){
  const t=copy(s);
  const ready=mobilizationReady(t,event);
  const need=ready&&(mob.previous||mob.onHand||mob.bought)?(mob.bundle?.units??40):40;
  const vBuy=Math.min(Math.max(0,need-t.v),t.stock.v,Math.floor(t.c/35000));
  buy(t,'voucher',vBuy,'Save Mobilization vouchers for the reward.');
  if(mob.bundle&&t.v>=need&&need<=mob.voucherLimit&&ready){
   t.v-=need;t.tmLastEvent=event.start;
   push(t,'Use '+need+' Mobilization Pack Vouchers. No Gold spent.','Met',{vouchers:need,gold:0});
  }else push(t,'Save vouchers: '+t.v+' of '+need+' ready. No Gold spent.','Saving',mob.previous?{couponsTotal:mob.previous,couponsTarget:mob.target}:{});
 }else if(mob){
   const funded=mob.bundle&&fundMobilization(s,mob.bundle,mob.voucherLimit,cfg);
   if(funded)push(funded.state,funded.detail,'Met',funded.payment);
  const skipped=copy(s);skipped.miss++;
  const detail=mob.target?'Save for the '+mob.target.toLocaleString('en-US')+'-Coupon milestone. '+mob.previous.toLocaleString('en-US')+' already spent.':'Save for '+cfg.tmPacks+' pack equivalents. Available: '+Math.floor(Math.min(20,skipped.v)+skipped.g/500)+'.';
  push(skipped,detail,'Shortfall',mob.target?{couponsTotal:mob.previous,couponsTarget:mob.target}:{});
 }else if(event.name==='Bounty Hunter'&&cfg.bountyGoal!=null){
  bountyClose(s,event,cfg,push);
 }else if(event.name==='Bounty Hunter'&&cfg.bountyII!=null){
  for(let n=0;n<=cfg.bountyII;n++)for(let q=0;q<=(cfg.bountyIII||0);q++){const t=copy(s),cost=n*5000+q*10000,ex=silver(t,cost);if(ex===false)continue;const met=n===cfg.bountyII&&q===(cfg.bountyIII||0);if(!met)t.miss++;t.goals+=(n+q)/Math.max(1,cfg.bountyII+(cfg.bountyIII||0));push(t,'Buy '+n+' Bounty Bullet Value Pack II and '+q+' Bounty Bullet Value Pack III ('+(n*80+q*100)+' bullets).',met?'Met':'Shortfall',{silver:cost,bountyPacks:{valueII:n,valueIII:q}});}
 }else if(event.name==='Bounty Hunter'){
  const modern=typeof cfg.buy6==='boolean';
  const counts=modern?(cfg.buy6?[0,6]:[0]):cfg.buy5?[0,5,...(cfg.extra6?[6]:[])]:cfg.extra6?[0,6]:[0];
  for(const n of counts){const t=copy(s),buy=silver(t,n*5000);if(buy===false)continue;
   if(modern){const met=!cfg.buy6||n===6;if(!met)t.miss++;if(cfg.buy6&&met)t.goals++;push(t,n?'6 Bounty Bullet Value Pack II purchases (480 bullets).':'No Bounty packs purchased.',cfg.buy6?(met?'Met':'Shortfall'):'Not targeted',{silver:n*5000,exchanges:buy});continue;}
   const met=!cfg.buy5||n>=5;
   if(!met&&!cfg.skip)t.miss++;
   if(cfg.buy5&&met)t.goals++;
   if(cfg.extra6&&n===6)t.goals++;
   push(t,n?n+' Bounty Bullet Value Pack II purchases ('+n*80+' bullets).':'Save Silver Bricks; no Bounty packs.',n?'Met':cfg.buy5?(cfg.skip?'Skipped':'Shortfall'):cfg.extra6?'Skipped':'Not targeted',{silver:n*5000,exchanges:buy});
  }
 }else if(cfg.glitterPurchaseGoal!=null){
  marketOptions(s,event,cfg,progress,dailyCoins,push);
 }else{
  const free=0;
  const previousPackCoins=(progress.valueII||0)*80+(progress.valueIII||0)*100+(progress.gold200||0)*200+(progress.gold500||0)*500+(progress.gold1000||0)*1000;
  const baselineBought=dailyCoins+previousPackCoins;
  const availableSilver=s.s+Math.min(s.stock.s,Math.floor(Math.max(0,s.c-balance(s).reserve*7)/35000))*5000;
  const maxII=Math.max(0,6-(progress.valueII||0)),maxIII=Math.max(0,15-(progress.valueIII||0));
  const canBuySix=availableSilver>=maxII*5000;
  const savingTarget=cfg.glitterSaveGoal||0;
  const bankCoins=savingTarget||cfg.glitterBuyGoal||cfg.keepGlitterCoins;
  const savingNeed=Math.max(0,savingTarget-s.k);
  const hasGoldPackTargets=Object.values(cfg.glitterPackTargets||{}).some(Boolean);
  const goldBundles=glitterGoldBundles(cfg,s.g,progress);
  const fillerCost=cfg.glitterFiller==='ur2'?120:100;const fillerNames={luxury:'1 Luxury Choice Chest',ur2:'2 Legendary Blueprints',valor2:'2 Valor Badges',urCore:'1 Legendary Blueprint + 1 Armament Core'};const goals=(savingTarget||cfg.keepGlitterCoins&&!cfg.glitterBuyGoal)?[0]:cfg.glitterBuyGoal?[0,cfg.glitterBuyGoal]:[0,900,...(cfg.reward1000?[900+fillerCost]:[]),...(cfg.mr4?[1200]:[]),...(cfg.mr5?[1500]:[]),...(cfg.glitterCustomGoal?[cfg.glitterCustomGoal]:[])].filter(n=>!cfg.glitterCustomGoal||n<=cfg.glitterCustomGoal);
  function spendingLeft(goal){
   const mythics=Math.min(5,Math.floor(goal/300));
   const mythicCost=Math.max(0,mythics-priorMythics)*300;
   const otherCost=goal-mythics*300;
   return mythicCost+(otherCost===fillerCost&&priorCoinSpend+mythicCost>=1000?0:otherCost);
  }
  for(const goal of goals){const target=bankCoins?0:spendingLeft(goal);
   const need=savingTarget?savingNeed:cfg.glitterBuyGoal?Math.max(0,goal-baselineBought):Math.max(0,target-s.k-free),routes=[];
   const maxGoldCoins=savingTarget?(need?need+999:0):Math.max(0,need-(canBuySix?maxII*80:0))+999;
   for(const {g2,g5,g10,coins:goldCoins} of goldBundles){
    if(goldCoins&&(!cfg.useGold||(!hasGoldPackTargets&&goldCoins>maxGoldCoins)))continue;if(cfg.glitterStoredGoldOnly&&goldCoins*10>s.g)continue;
    const gold=g2*2000+g5*5000+g10*10000;const goldExchanges=Math.max(0,Math.ceil((gold-s.g)/500));if((!cfg.useGold&&gold)||(!cfg.allowExtraGold&&gold>s.g+Math.min(s.stock.g,Math.floor(s.c/35000))*500))continue;
    const valueIITarget=cfg.glitterII??(cfg.glitterSix===false?0:6),valueIIITarget=cfg.glitterIII||0;
    const byPackGoals=new Map();
    if(savingTarget&&need){
     // Keep a few spending levels so partial savings can coexist with other goals.
     const budget=Math.min(availableSilver,180000,Math.ceil(need/100)*10000);
     for(const limit of new Set([0,budget/3,2*budget/3,budget,availableSilver])){
      for(let p2=0;p2<=maxII&&p2*5000<=limit;p2++){
       const want=Math.max(0,Math.ceil((need-goldCoins-p2*80)/100));
       const affordable=Math.min(maxIII,Math.floor((limit-p2*5000)/10000));
       for(const p3 of new Set([Math.min(want,affordable),Math.min(Math.max(want,valueIIITarget),affordable)])){
        const cost=p2*5000+p3*10000,coins=p2*80+p3*100+goldCoins;
        const fundedGoals=(p2>=valueIITarget?1:0)+(p3>=valueIIITarget?2:0);
        const key=limit+':'+fundedGoals,best=byPackGoals.get(key);
        const progress=Math.min(need,coins);
        if(!best||progress>Math.min(need,best.coins)||(progress===Math.min(need,best.coins)&&cost<best.cost))byPackGoals.set(key,{cost,coins,p2,p3,gold,g2,g5,g10});
       }
      }
     }
     routes.push(...new Map([...byPackGoals.values()].map(r=>[r.p2+':'+r.p3,r])).values());
     continue;
    }
    // A Silver pack goal and a coin spending goal can have different
    // priorities. Keep the cheapest route for each set of funded pack goals.
    for(let p2=0;p2<=maxII;p2++){
     const requiredIII=Math.max(0,Math.ceil((need-goldCoins-p2*80)/100));
     if(requiredIII>maxIII)continue;
     for(const p3 of new Set([requiredIII,Math.max(requiredIII,valueIIITarget)])){
      const cost=p2*5000+p3*10000,coins=p2*80+p3*100+goldCoins;
      if(p3>maxIII||cost>availableSilver)continue;
      const fundedGoals=(p2>=valueIITarget?1:0)+(p3>=valueIIITarget?2:0),best=byPackGoals.get(fundedGoals);
      if(!best||cost<best.cost||(cost===best.cost&&coins>best.coins))byPackGoals.set(fundedGoals,{cost,coins,p2,p3,gold,g2,g5,g10});
     }
    }
    routes.push(...byPackGoals.values());
   }
   for(const r of routes){if(target===0&&!cfg.glitterBuyGoal&&!savingNeed&&r.gold&&!hasGoldPackTargets)continue;const mythicsWithoutGold=Math.min(5,Math.floor((s.k+free+r.p2*80+r.p3*100)/300)),additionalMythics=Math.max(0,Math.min(5,Math.floor(target/300))-mythicsWithoutGold),goldPerMythic=additionalMythics?r.gold/additionalMythics:null;if(r.gold&&cfg.glitterGoldPerMythic>0&&(!additionalMythics||goldPerMythic>cfg.glitterGoldPerMythic))continue;let t=copy(s);const silverBuy=silver(t,r.cost);if(silverBuy===false)continue;const shopGold=cfg.glitterStoredGoldOnly?0:Math.min(Math.max(0,Math.ceil((r.gold-t.g)/500)),t.stock.g,Math.floor(t.c/35000));buy(t,'gold',shopGold,'Bring forward monthly Gold purchases to cover this Glittering shortfall.');const orders=[];for(const [count,cost,name] of [[r.g2,2000,'Premium Glitter Coin Pack'],[r.g5,5000,'Luxury Glitter Coin Pack'],[r.g10,10000,'Supreme Glitter Coin Pack']])for(let n=0;n<count;n++)orders.push({cost,name});const funded=fundGold(t,orders,cfg);if(!funded)continue;t=funded;t.optionalGoldUsed+=r.gold;
    t.k+=free+r.coins-target;
    const mr=Math.min(5-priorMythics,Math.floor(target/300));t.mr+=mr;
    if(savingTarget)t.savingProgress=[...s.savingProgress,{day:event.deadline,coins:Math.min(savingTarget,t.k)}];
    if(priorMythics+mr<3&&!bankCoins)t.miss++;if(cfg.glitterBuyGoal&&r.coins+baselineBought>=cfg.glitterBuyGoal)t.goals++;
    if(r.p2<(cfg.glitterII??(cfg.glitterSix===false?0:6)))t.miss++;if(r.p3<(cfg.glitterIII||0))t.miss++;
    if(cfg.reward1000&&target+priorCoinSpend>=1000)t.goals++;
    if(cfg.mr4&&mr+priorMythics>=4)t.goals++;
    if(cfg.mr5&&mr+priorMythics>=5)t.goals++;if(cfg.glitterCustomGoal&&target>=cfg.glitterCustomGoal)t.goals++;
    const requestedMR=bankCoins?0:cfg.glitterCustomGoal?Math.min(5,Math.floor(cfg.glitterCustomGoal/300)):cfg.mr5?5:cfg.mr4?4:3;
    const requestedCoins=bankCoins?0:spendingLeft(cfg.glitterCustomGoal||Math.max(requestedMR*300,cfg.reward1000?900+fillerCost:0));
    const fillerSpent=goal===900+fillerCost&&target-mr*300===fillerCost?fillerCost:0;
    const goalShortfall=target<requestedCoins;
    const missingSpend=Math.max(0,requestedCoins-target),missingCoins=Math.max(0,missingSpend-t.k);
    const extraPacks=Math.ceil(missingCoins/100);
    const extraSilver=r.p2===maxII&&extraPacks<=maxIII-r.p3?extraPacks*10000:null;
    const shortfallNote=goalShortfall?' Selected goal: '+requestedMR+' MR'+(cfg.reward1000?' and the 1,000-coin reward':'')+'. Planned: '+mr+' MR. To finish the selected goal, spend '+missingSpend+' more coins; '+t.k+' coins remain, so acquire '+missingCoins+' more.'+(extraSilver!==null?' The Silver-pack route needs '+extraPacks+' additional 100-coin packs ('+extraSilver.toLocaleString('en-US')+' Silver).':'')+' The plan prioritizes monthly buyouts and other events.'+(cfg.glitterGoldPerMythic>0?' Gold routes must also fit the '+cfg.glitterGoldPerMythic+' Gold per additional Mythic Blueprint limit.':''):'';
    const savingDetail=savingTarget?'Keep '+t.k.toLocaleString('en-US')+' Coins in inventory toward the '+savingTarget.toLocaleString('en-US')+'-Coin saving goal.':null;
    const reportSaving=savingTarget&&s.savingProgress.at(-1)?.coins!==savingTarget;
    push(t,savingDetail||(cfg.glitterBuyGoal?'Acquire '+(r.coins+baselineBought)+' Coins, including '+dailyCoins+' daily Diamond-purchased Coins, toward the '+cfg.glitterBuyGoal+'-Coin buying goal; keep all Coins for later spending.':target?'Spend '+target+' coins: '+mr+' MR'+(target===900+fillerCost?' + '+fillerCost+' coins on '+fillerNames[cfg.glitterFiller||'luxury']:'')+'. Buy '+r.p2+' × 80 and '+r.p3+' × 100 coin Silver packs'+(r.gold?', plus '+r.g2+' × 200, '+r.g5+' × 500 and '+r.g10+' × 1,000 coin Gold packs ('+r.gold+' Gold Bricks)':'')+'.'+shortfallNote+(cfg.glitterSix!==false&&r.p2<6?' Six Value II packs could not be funded after protecting monthly buyouts.':''):r.p2===6?'Buy all six Value II packs for 30,000 Silver and bank the coins. 3 MR baseline not funded.':'Carry coins forward; six Value II packs and the 3 MR baseline are not funded.'),(!cfg.glitterBuyGoal||r.coins+baselineBought>=cfg.glitterBuyGoal)&&target>=requestedCoins&&['gold200','gold500','gold1000'].every((k,i)=>([r.g2,r.g5,r.g10][i])>=(cfg.glitterPackTargets?.[k]||0))&&r.p2>=(cfg.glitterII??(cfg.glitterSix===false?0:6))&&r.p3>=(cfg.glitterIII||0)?'Met':'Shortfall',{silver:r.cost,gold:r.gold-(t.paymentPlan||[]).filter(p=>p.method==='cash').reduce((n,p)=>n+p.cost,0),paymentPlan:t.paymentPlan,coinBuyGoal:cfg.glitterBuyGoal||0,coinSaveGoal:reportSaving?savingTarget:0,savingGoalPreviouslyMet:!!savingTarget&&!reportSaving,coinsBought:r.coins,coinsAcquired:r.coins+baselineBought,dailyCoins,customCoinGoal:cfg.glitterCustomGoal||0,additionalMythics,goldPerMythic,exchanges:silverBuy,mr,requestedMR,requestedCoins,missingCoins,extraSilver,coinsSpent:target,reward1000Goal:!!cfg.reward1000,fillerItem:fillerSpent?fillerNames[cfg.glitterFiller||'luxury']:null,fillerCoins:fillerSpent,existingMythics:priorMythics,existingCoinSpend:priorCoinSpend,glitterPacks:{valueII:r.p2,valueIII:r.p3,gold200:r.g2,gold500:r.g5,gold1000:r.g10}});
   }
  }
 }
 if(!out.length){const t=copy(s);t.miss++;push(t,'Selected packs cannot be funded. Save resources for upcoming priorities.','Shortfall',{mr:0,coinBuyGoal:cfg.glitterBuyGoal||0,coinsBought:0,coinsAcquired:dailyCoins,requestedMR:cfg.glitterBuyGoal?0:cfg.mr5?5:cfg.mr4?4:3,glitterPacks:{valueII:0,valueIII:0}});}
 return out;
}
function weekDate(value){
 const m=/^(\d{4})-W(\d{2})$/.exec(value||'');if(!m)throw Error('Choose a valid season week.');
 const year=+m[1],week=+m[2],jan4=Date.UTC(year,0,4),monday=jan4-((new Date(jan4).getUTCDay()+6)%7)*DAY;
 const result=monday+(week-1)*7*DAY;
 if(week<1||week>53||new Date(result+3*DAY).getUTCFullYear()!==year)throw Error('Choose a valid season week.');return result;
}
const eventProgressInputs={
 'Bounty Hunter':{bountyCurrentProgress:'bountyShots'},
 'Glittering Market':{glitterCurrentProgress:'coinsSpent',glitterCurrentCoinsBought:'coinsBought',glitterCurrentMythics:'mythics'},
 Bullseye:{bullCurrentProgress:'ammoUsed',bullCurrentRounds:'roundsFinished'},
 'Total Mobilization':{mobCurrentProgress:'couponsSpent',mobCurrentCoupons:'couponsOnHand',mobCurrentCouponsBought:'couponsBought'},
};
const eventPurchaseHistory={
 'Bounty Hunter': ['bountyPacksDate','bountyPacksToday'],
 'Glittering Market': ['freeCoins','coinsBought','glitterBasePurchased'],
 'Total Mobilization': ['mobilizationPacks','mobilizationVouchersUsed'],
};
function currentEventProgress(cfg,name,start,end,day){
 if(day<start||day>end)return;
 const dayStamp=iso(start),saved=cfg.completedActions?.progress;
 const progress=saved?.start===dayStamp?{...saved}:{start:dayStamp};
 if(cfg.currentEventStatus==='none'){
  // Store limits still apply when the player has not started the reward goal.
  const purchaseKeys=new Set([...eventProgressPacks[name].map(pack=>pack.id),...(eventPurchaseHistory[name]||[])]);
  for(const key of Object.keys(progress)){
   const keepZero=key==='freeCoins'||key==='coinsBought';
   if(key!=='start'&&(!purchaseKeys.has(key)||(!progress[key]&&!keepZero)))delete progress[key];
  }
  return Object.keys(progress).length>1?progress:undefined;
 }
 for(const [field,key] of Object.entries(eventProgressInputs[name]||{})){
  const entry=cfg[field],value=Number(entry);
  if(entry==null||entry===''||!Number.isSafeInteger(value)||value<0)continue;
  const limit=key==='mythics'?5:key==='roundsFinished'?bullseyeGoalRounds:999999;
  progress[key]=Math.min(limit,value);
 }
 if(name==='Bullseye'){
  const round=Number(cfg.bullCurrentRound);
  if(Number.isInteger(round)&&round>=1&&round<=bullseyeGoalRounds)progress.roundsFinished=round-1;
 }
 return Object.keys(progress).length>1?progress:undefined;
}

function schedule(cfg){
 if(cfg.timelineSeason===0&&(!cfg.nextSeasonDate||cfg.nextSeasonDate==='unknown')){const begin=date(cfg.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY;return {events:[],markers:[{start:begin,title:"Season 0 — event schedule needed",detail:"Season 0 event dates are not modeled. This forecast includes income, monthly shop commitments and selected weekly/monthly passes only."}],lastDay:monday+(cfg.weeks*7-1)*DAY};}

 const begin=date(cfg.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY,inSeason=cfg.phase==='season',seasonStart=inSeason?(cfg.seasonCurrentWeek!=null?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek)):null;
 if(inSeason&&cfg.seasonCurrentWeek!=null&&(!Number.isInteger(Number(cfg.seasonCurrentWeek))||Number(cfg.seasonCurrentWeek)<1||Number(cfg.seasonCurrentWeek)>8))throw Error('Choose season week 1–8.');
 const anchor=inSeason?seasonStart+Math.floor((begin-seasonStart)/(7*DAY))*7*DAY:cfg.start?date(cfg.start):monday;
 const idx=names.indexOf(cfg.event),next=cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):cfg.nextSeasonKnown==='known'?weekDate(cfg.nextSeasonWeek):null;
 if(inSeason&&(begin<seasonStart||begin>=seasonStart+56*DAY))throw Error('The inventory date must be within this season’s eight weeks. Otherwise select Off-season.');
 if(cfg.timelineSeason!==0&&!inSeason&&(idx<0||begin<anchor||begin>=anchor+7*DAY))throw Error('Choose a current event and a start date within seven days of the inventory date.');
 if(next!==null&&(next<=begin||(next-anchor)%(7*DAY)!==0))throw Error('The next season must start after the inventory date, aligned with the current event’s weekly start.');
 if(next!==null&&inSeason&&next<seasonStart+56*DAY)throw Error('The next season cannot start before this eight-week season ends.');
 const seasonal=[null,'Bounty Hunter','Glittering Market','Bullseye','Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'];
 const off=['Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'],events=[],markers=[],weeklyHeaders=[];
 const previousMobilizationStarts=[];
 for(let i=0;i<cfg.weeks;i++){
  const start=anchor+i*7*DAY;let name,phaseNote;
  const activeSeason=next!==null&&start>=next?next:seasonStart;
  if(activeSeason!==null&&start>=activeSeason){const w=Math.floor((start-activeSeason)/(7*DAY));name=w<8?seasonal[w]:off[(w-8)%4];phaseNote=w<8?'Season week '+(w+1):'Projected off-season; next season start unknown.';}
  else {name=cfg.timelineSeason===0?null:names[(idx+i)%4];phaseNote=next===null?'Projected off-season; next season start unknown.':'Off-season';}
  const seasonNumber=Number(cfg.timelineSeason??cfg.passSeason??1)+(next!==null&&start>=next?1:0);
  const weekInSeason=activeSeason!==null?Math.floor((start-activeSeason)/(7*DAY)):null;
  const isSeason=weekInSeason!==null&&weekInSeason>=0&&weekInSeason<8;
  const offWeek=weekInSeason!==null&&weekInSeason>=8?weekInSeason-7:Number(cfg.phaseWeek||1)+i;
  const upcomingPre=next!==null&&start<next&&start>=next-14*DAY;
  const timing=upcomingPre?'Pre-Season S'+(Number(cfg.timelineSeason??cfg.passSeason??1)+1)+' · Week '+(Math.floor((start-(next-14*DAY))/(7*DAY))+1):isSeason?'Season '+seasonNumber+' · Week '+(weekInSeason+1):(cfg.seasonTiming==='pre'&&activeSeason===null?'Pre-Season S'+(seasonNumber+1):'Post-Season S'+seasonNumber)+' · Week '+offWeek;
  const weekPasses=[];
  const battlePass={'Bounty Hunter':'Hero Growth Battle Pass','Glittering Market':'Overlord Training Battle Pass','Bullseye':'Drone Training Battle Pass'}[name];
  if(battlePass&&(name!=='Glittering Market'||overlordAvailable(cfg,start)))weekPasses.push(battlePass);
  if(isSeason){weekPasses.push('Season Pass');if(seasonNumber>=1&&seasonNumber<=5){const order=seasonNumber<=3?['Tank','Air','Missile']:seasonNumber===4?['Air','Missile','Tank']:['Missile','Tank','Air'];for(let j=0;j<3;j++){const release=[0,2,5][j];if(weekInSeason===release||weekInSeason===release+1)weekPasses.push((shopData.weaponHeroes?.[seasonNumber]?.[order[j]]||order[j])+' EW Pass'+(weekInSeason===release?' (opens Thu)':' (until Thu)'));}}}
  const position={passSeason:seasonNumber,seasonTiming:upcomingPre?'pre'+(Math.floor((start-(next-14*DAY))/(7*DAY))+1):isSeason?'week'+(weekInSeason+1):seasonNumber===0?'none':'post',phaseWeek:offWeek,event:name,nextSeasonDate:next!==null&&start<next?iso(next):'unknown'};
  weeklyHeaders.push({position,passes:weekPasses,seasonNumber:upcomingPre?Number(cfg.timelineSeason??cfg.passSeason??1)+1:seasonNumber,isSeason,start,end:start+6*DAY,title:timing+' — '+(name||(isSeason&&weekInSeason===0?'Season Starts':'No Hot Deals Event'))+(isSeason&&weekInSeason===0?'':isSeason&&weekInSeason===7?' · Season ends':'') ,detail:'Week of '+iso(start)+' to '+iso(start+6*DAY)+'. '+(phaseNote||'')+(isSeason&&weekInSeason===7?' Season ends at the end of this week.':'')});
  if(!name){markers.push({start,title:cfg.timelineSeason===0&&start<next?'Before Season 1 — event schedule not modeled':'Season Starts',detail:'Season week 1 has none of the four planned Hot Deals events. Save resources; Bounty Hunter starts next week.'});continue;}
  const eventStart=start+DAY,duration=name==='Bullseye'?5:6,end=eventStart+(duration-1)*DAY;
  const finished=cfg.currentEventStatus==null?cfg.finished==='yes':cfg.currentEventStatus==='complete'&&begin>=eventStart;
  const mobilization=name==='Total Mobilization'?{previousMobilizationStart:previousMobilizationStarts[0],previousMobilizationStarts:previousMobilizationStarts.slice()}:{};
  events.push({name,start:eventStart,weekStart:start,end,progress:i===0?currentEventProgress(cfg,name,eventStart,end,begin):undefined,deadline:Math.max(begin,end),current:i===0,skip:i===0&&(finished||begin>end),phaseNote,...mobilization});
  if(name==='Total Mobilization'){
   previousMobilizationStarts.unshift(eventStart);
   previousMobilizationStarts.length=Math.min(previousMobilizationStarts.length,3);
  }
 }
 return {events,markers,weeklyHeaders,lastDay:anchor+(cfg.weeks*7-1)*DAY};
}
function eventPurchaseTitle(name,status,extra){
 if(status==='Finished')return 'Already completed — '+name;
 if(name==='Total Mobilization'&&status==='Saving'&&!extra.mobilizationPacks?.some(Boolean))return extra.mobilizationPurchaseProgress?'Save Mobilization Vouchers':'Save Mobilization Vouchers — next two-pack purchase';
 const packs=[];
 const add=(n,label)=>{if(n>0)packs.push(n+' × '+label);};
 if(name==='Bullseye')add((extra.silver||0)/5000,'Loot Special Ammo Pack II');
 if(name==='Bounty Hunter'&&extra.bountyGoal!=null){if(extra.bountyBulletsShot)return 'Shoot '+extra.bountyBulletsShot.toLocaleString('en-US')+' Bounty Bullets';if(extra.bountySaving)return 'Save Bounty Bullets';return status==='Shortfall'?'Bounty Hunter goal shortfall':'Bounty Hunter goals complete';}
 if(name==='Bounty Hunter'){add(extra.bountyPacks?.valueII??(extra.silver||0)/5000,'Bounty Bullet Value Pack II');add(extra.bountyPacks?.valueIII||0,'Bounty Bullet Value Pack III');}
 if(name==='Glittering Market'){const g=extra.glitterPacks||{};for(const [key,label] of [['valueII','Glitter Coin Value Pack II'],['valueIII','Glitter Coin Value Pack III'],['gold200','Premium Glitter Coin Pack'],['gold500','Luxury Glitter Coin Pack'],['gold1000','Supreme Glitter Coin Pack']])add(g[key],label);
  if(!packs.length&&extra.glitterBasePurchased)return 'Buy '+extra.glitterBaseName;
   if(!packs.length&&status==='Saving')return 'Save for '+extra.glitterBaseName;
 }
 if(name==='Total Mobilization')for(const [i,label] of mobilizationPackNames.entries())add(extra.mobilizationPacks?.[i],label);
 return packs.length?'Buy '+packs.join(' + '):status==='Shortfall'?'No packs funded — '+name:status==='Not targeted'||status==='Skipped'?'No packs planned — '+name:'Use saved resources — '+name;
}
function mobilizationBundles(used=[],minimums=[]){
 let bundles=[{units:0,counts:[]}];
 for(const [index,pack] of shopData.mobilization.goldPacks.entries()){
  const purchased=used[index]||0,required=Math.max(0,(minimums[index]||0)-purchased);
  const available=Math.max(0,pack.limit-purchased);
  bundles=bundles.flatMap(bundle=>Array.from({length:Math.max(0,available-required+1)},(_,offset)=>{
   const count=required+offset;
   return {units:bundle.units+count*pack.cost/500,counts:[...bundle.counts,count]};
  }));
 }
 return bundles;
}
const bundleCostOrder=(a,b)=>a.units-b.units||a.counts.reduce((s,n)=>s+n,0)-b.counts.reduce((s,n)=>s+n,0);
function mobilizationBundle(target,used=[],minimums=[]){
 return mobilizationBundles(used,minimums).filter(bundle=>bundle.units>=target).sort(bundleCostOrder)[0];
}
function mobilizationRewards(units,previous=0,onHand=0){
 const purchased=units*10;
 let total=previous+purchased+onHand,bonus=0,mr=0;
 for(const milestone of shopData.mobilization.milestones){
  if(milestone.spend<=previous)continue;
  if(total<milestone.spend)break;
  if(milestone.reward==='coupons'){bonus+=milestone.quantity;total+=milestone.quantity;}
  else if(milestone.reward==='MR')mr+=milestone.quantity;
 }
 return {purchased,bonus,spend:total-previous,mr};
}
function mobilizationReady(state,event,cycles=2){
 if(state.tmLastEvent!=null){
  if(event.start<=state.tmLastEvent)return false;
  if(cycles<=1)return true;
  const prior=event.previousMobilizationStarts?.[cycles-2]??(cycles===2?event.previousMobilizationStart:undefined);
  return prior==null?event.start-state.tmLastEvent>=cycles*28*DAY:state.tmLastEvent<prior;
 }
 const day=new Date(event.deadline);
 return state.tmLastMonth==null||day.getUTCFullYear()*12+day.getUTCMonth()-state.tmLastMonth>=cycles;
}

const mobilizationPlanCache=new WeakMap();
function goalMobilizationPlan(cfg,event,progress,bought,previous){
 const projection=cfg.tmProjection;
 const target=projection==='tmPackTargets'?0:projection?Number(projection.slice(2)):cfg.tmGoal;
 const targets=projection&&projection!=='tmPackTargets'?[]:cfg.tmPackTargets||[];
 const key=[target,targets.join(','),cfg.tmMode].join(':');
 const cache=mobilizationPlanCache.get(event)||new Map();
 if(cache.has(key))return cache.get(key);
 const used=progress?.mobilizationPacks||[];
 const needed=shopData.mobilization.goldPacks.map((pack,i)=>Math.max(0,(targets[i]||0)-(used[i]||0)));
 const claim=shopData.mobilization.milestones.filter(m=>m.reward==='coupons'&&m.spend<=previous).reduce((sum,m)=>sum+m.quantity,0);
 const onHand=Math.max(progress?.couponsOnHand||0,bought?bought+claim-previous:0);
 const unitsRequired=Math.max(0,Math.ceil((target-bought)/10));
 const milestones=selectedMobilizationMilestones(target).reverse();
 const alternatives=new Map();
 for(const bundle of mobilizationBundles(used).sort(bundleCostOrder)){
  const milestoneMet=bundle.units>=unitsRequired;
  const missing=needed.map((count,i)=>Math.max(0,count-bundle.counts[i]));
  const covered=needed.reduce((sum,count,i)=>sum+count-missing[i],0);
  // Save mode keeps the cheapest pack-target options while saving for the selected milestone.
  const reached=cfg.tmMode==='save'&&!milestoneMet?0:milestones.find(amount=>amount<=bought+bundle.units*10)||0;
  const outcome=reached+':'+covered;
  if(!alternatives.has(outcome))alternatives.set(outcome,{...bundle,milestoneMet,missing,covered});
 }
 const packCount=needed.reduce((sum,count)=>sum+count,0);
 const bundle=alternatives.get(target+':'+packCount);
 const voucherLimit=Math.max(0,(cfg.tmMode==='save'?67:20)-(progress?.mobilizationVouchersUsed||0));
 const cycles=Math.max(1,Math.ceil(cfg.tmGoal/200));
 const result={modern:true,bundle,alternatives:[...alternatives.values()].reverse(),target,needed,unitsRequired,previous,bought,onHand,voucherLimit,cycles,packCount};
 if(event){cache.set(key,result);mobilizationPlanCache.set(event,cache);}
 return result;
}
function mobilizationPlan(cfg,event){
 const progress=event?.progress,previous=progress?.couponsSpent||0;
 const couponsFromPacks=shopData.mobilization.goldPacks.reduce((total,pack,i)=>total+pack.coupons*(progress?.mobilizationPacks?.[i]||0),0);
 const bought=Math.max(progress?.couponsBought||0,couponsFromPacks);
 if(cfg.tmGoal!=null)return goalMobilizationPlan(cfg,event,progress,bought,previous);
 const voucherLimit=Math.max(0,(cfg.tmMode==='save'?40:20)-(progress?.mobilizationVouchersUsed||0));
 const available=progress?.couponsOnHand||0;
 if(!previous&&!available&&!bought)return {bundle:cfg.tmBundle,previous,voucherLimit,onHand:0};
 const target=cfg.tmMode==='all'?mobilizationRewards(cfg.tmPacks).spend:cfg.tmMode==='600'?600:400;
 // Purchased coupons and bonus coupons already earned can fund any spending still due.
 const claimed=shopData.mobilization.milestones.filter(m=>m.reward==='coupons'&&m.spend<=previous).reduce((sum,m)=>sum+m.quantity,0);
 const onHand=previous>=target?0:Math.max(available,bought?bought+claimed-previous:0);
 let needed=bought?Math.max(0,Math.ceil((cfg.tmPacks*10-bought)/10)):0;
 while(previous+mobilizationRewards(needed,previous,onHand).spend<target)needed++;
 const bundle=needed===0?{units:0,counts:[]}:mobilizationBundle(needed,progress?.mobilizationPacks);
 return {bundle,previous,bought,voucherLimit,target,onHand};
}

function fundMobilization(state,bundle,voucherLimit,cfg){
 const cap=Math.min(voucherLimit,bundle.units);
 const vouchersBought=Math.min(Math.max(0,cap-state.v),state.stock.v,Math.floor(state.c/35000));
 const vouchers=Math.min(cap,state.v+vouchersBought);
 const gold=(bundle.units-vouchers)*500;
 const goldBought=Math.max(0,bundle.units-vouchers-Math.floor(state.g/500));
 if(goldBought<=state.stock.g&&(vouchersBought+goldBought)*35000<=state.c){
  const funded=copy(state);
  buy(funded,'voucher',vouchersBought,'Bulk purchase to fund Total Mobilization before it ends.');
  buy(funded,'gold',goldBought,'Bulk purchase to finish funding Total Mobilization.');
  funded.v-=vouchers;
  funded.g-=gold;
  return {state:funded,detail:'Use '+vouchers+' Pack Vouchers and '+gold.toLocaleString('en-US')+' Gold Bricks.',payment:{gold,vouchers}};
 }
 if(!cfg.allowExtraGold)return;
 const candidate=copy(state);
 buy(candidate,'voucher',vouchersBought,'Use available vouchers first for Total Mobilization.');
 buy(candidate,'gold',Math.min(goldBought,candidate.stock.g,Math.floor(candidate.c/35000)),'Use available monthly Gold stock before acquiring extra Gold.');
 let remainingVouchers=vouchers;
 const orders=[];
 for(let i=bundle.counts.length-1;i>=0;i--)for(let count=0;count<bundle.counts[i];count++){
  const cost=shopData.mobilization.goldPacks[i].cost;
  const used=Math.min(remainingVouchers,cost/500);
  remainingVouchers-=used;
  if(cost>used*500)orders.push({name:mobilizationPackNames[i],cost:cost-used*500,allowDirect:used===0});
 }
 const funded=fundGold(candidate,orders,cfg);
 if(!funded)return;
 funded.v-=vouchers;
 const direct=funded.paymentPlan.filter(entry=>entry.method==='cash').reduce((sum,entry)=>sum+entry.cost,0);
 return {state:funded,detail:'Use '+vouchers+' Pack Vouchers and '+gold.toLocaleString('en-US')+' Gold Bricks. Includes the extra Gold acquisition listed above.',payment:{gold:gold-direct,vouchers,paymentPlan:funded.paymentPlan}};
}

function modernMobilizationOptions(state,event,cfg,mob,push){
 const save=cfg.tmMode==='save',ready=!save||mobilizationReady(state,event,mob.cycles);
 const availableVouchers=Math.min(state.stock.v,Math.floor(state.c/35000));
 let full=false;
 for(const bundle of mob.alternatives){
  if(!bundle.units&&!bundle.milestoneMet)continue;
  let funding;
  if(save){
   if(bundle.units&&((!ready&&mob.target&&bundle.milestoneMet)||bundle.units>state.v+availableVouchers||bundle.units>mob.voucherLimit))continue;
   const candidate=copy(state);
   buy(candidate,'voucher',Math.max(0,bundle.units-state.v),'Use available vouchers to fund Total Mobilization.');
   candidate.v-=bundle.units;
   if(mob.target&&bundle.milestoneMet)candidate.tmLastEvent=event.start;
   funding={state:candidate,detail:'Use '+bundle.units+' Mobilization Pack Vouchers. No Gold spent.',payment:{vouchers:bundle.units,gold:0}};
  }else funding=fundMobilization(state,bundle,mob.voucherLimit,cfg);
  if(!funding)continue;
  const candidate=funding.state;
  const met=bundle.milestoneMet&&!bundle.missing.some(Boolean);
  full||=met;
  if(!met)candidate.miss++;
  candidate.goals+=bundle.covered/Math.max(1,mob.packCount);
  const reward=mobilizationRewards(bundle.units,mob.previous,mob.onHand);
  candidate.mobilizationMR+=reward.mr;
  const status=met?'Met':save&&!bundle.milestoneMet&&!bundle.missing.some(Boolean)?'Saving':'Shortfall';
  push(candidate,funding.detail,status,{
   ...funding.payment,mobilizationPacks:bundle.counts,mobilizationMilestoneMet:bundle.milestoneMet,mobilizationMissingPacks:bundle.missing,
   mobilizationPurchaseProgress:{bought:mob.bought+reward.purchased,target:mob.target},mr:reward.mr,couponsPurchased:reward.purchased,
   couponBonuses:reward.bonus,couponsSpent:reward.spend,couponsTotal:mob.previous+reward.spend,couponsUsedFromInventory:mob.onHand,
  });
 }
 const progress={mobilizationMilestoneMet:mob.bought>=mob.target,mobilizationMissingPacks:mob.needed,
  mobilizationPurchaseProgress:{bought:mob.bought,target:mob.target}};
 if(save){
  if(!full){
   const saving=copy(state);
   buy(saving,'voucher',Math.min(Math.max(0,mob.unitsRequired-saving.v),availableVouchers),'Save Mobilization vouchers for the reward.');
   push(saving,'Save vouchers: '+saving.v+' of '+mob.unitsRequired+' ready. No Gold spent.','Saving',progress);
  }
 }else if(!full||mob.bundle?.units){
  const skipped=copy(state);skipped.miss++;
  push(skipped,'Save Gold and vouchers for later purchases.','Shortfall',progress);
 }
}

const individualWeeklyPassIds=shopData.passes.filter(pass=>pass.frequency==='Weekly'&&pass.id!=='takeAll').map(pass=>pass.id);
function weeklyPassExpiry(cfg,id,begin){
 const left=cfg['weeklyDays_'+id];
 if(left==null||left==='')return begin;
 const days=Number(left);
 if(!Number.isInteger(days)||days<0||days>9999)throw Error('Weekly pass Days Left must be a whole number from 0 to 9999.');
 return begin+(days+1)*DAY;
}
function weeklyBundleCoverage(cfg,begin){
 return Object.fromEntries(individualWeeklyPassIds.map(id=>[id,weeklyPassExpiry(cfg,id,begin)]));
}
function passSchedule(cfg,scheduled){
 const begin=date(cfg.asOf),last=scheduled.lastDay,monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY,items=[],notes=[];
 const currentStart=cfg.timelineSeason!==0&&cfg.phase==='season'?(cfg.seasonCurrentWeek?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek)):null;
 const next=cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):cfg.nextSeasonKnown==='known'?weekDate(cfg.nextSeasonWeek):null;
 const era=day=>Number(cfg.passSeason??5)+(next!==null&&day>=next?1:0);
 const weeklyPassName=(p,day)=>p.previous&&era(day)<p.fromSeason?p.previous:p.name;
 const add=(p,day,extra={})=>{
  const start=extra.start??p.start;
  const key=start==null?null:p.id+'@'+iso(start);
  if(day>=begin&&day<=last&&!(key&&cfg.completedActions?.passes?.[key]))items.push({...p,day,...extra});
 };
 for(const p of shopData.passes||[]){if(cfg.singleEW&&p.id==='weaponAdvanced')continue;const tier=p.id.endsWith('Advanced')?'Advanced':'Premium';const typedWeapons=p.frequency==='Release'&&['Tank','Air','Missile'].some(type=>typeof cfg['weapon'+type+tier]==='boolean');if(p.frequency==='Release'&&typedWeapons){if(!['Tank','Air','Missile'].some(type=>cfg['weapon'+type+tier]))continue;}else if(!cfg['pass_'+p.id])continue;
  if(p.frequency==='30 days'){const left=Number(cfg.monthlyDaysLeft||0);if(!Number.isInteger(left)||left<0||left>9999)throw Error('Monthly Pass Days Left must be a whole number from 0 to 9,999.');for(let expiry=begin+(cfg.monthlyDaysLeft===''||cfg.monthlyDaysLeft==null?0:left+1)*DAY;expiry<=last;expiry+=30*DAY)add(p,expiry,{early:cfg.monthlyEarly?Math.max(begin,expiry-2*DAY):expiry,expiry,nextExpiry:expiry+30*DAY});}
  if(p.frequency==='Weekly'){
   if(p.id==='takeAll'){
    const firstExpiry=Math.min(...Object.values(weeklyBundleCoverage(cfg,begin)));
    for(let day=firstExpiry;day<=last;day+=7*DAY)add(p,day,{coverageUntil:iso(day+7*DAY)});
   }else if(!cfg.pass_takeAll){
    if(Object.hasOwn(cfg,'weeklyDays_'+p.id)){
     for(let day=weeklyPassExpiry(cfg,p.id,begin);day<=last;day+=7*DAY)add(p,day,{name:weeklyPassName(p,day),coverageUntil:iso(day+7*DAY)});
    }else for(let day=monday;day<=last;day+=7*DAY){
     if(day<=begin&&cfg.weeklyPassesBought)continue;
     add(p,Math.max(begin,day),{name:weeklyPassName(p,day)});
    }
   }
  }
  if(p.frequency==='Event')for(const ev of scheduled.events){
   const start=ev.weekStart??ev.start,end=start+6*DAY;
   if((p.id.startsWith('overlord')&&!overlordAvailable(cfg,ev.start))||ev.name!==p.event||(ev.current&&cfg.battlePassesBought)||end<begin)continue;
   add(p,Math.max(begin,cfg.flexiblePasses?end:start),{start,end});
  }
  if(p.frequency==='Season'){
   if(currentStart!==null&&!cfg.seasonPassesBought)add(p,begin,{start:currentStart,end:currentStart+55*DAY});
   if(next!==null)add(p,next,{start:next,end:next+55*DAY});
   if(next===null)notes.push(p.name+': later season purchases need the next season start date.');
  }
  if(p.frequency==='Release'){
   for(const seasonStart of [currentStart,next].filter(x=>x!==null)){
    if(era(seasonStart)<1||era(seasonStart)>5)continue;
    const order=era(seasonStart)<=3?['Tank','Air','Missile']:era(seasonStart)===4?['Air','Missile','Tank']:['Missile','Tank','Air'];for(const [index,week] of [1,3,6].entries()){if(typedWeapons&&!cfg['weapon'+order[index]+tier])continue;const release=seasonStart+((week-1)*7+3)*DAY;if(release+(cfg.flexiblePasses?8:7)*DAY<=begin)continue;if(release<=begin&&cfg.weaponPassesBought)continue;add(p,Math.max(begin,cfg.flexiblePasses?release+7*DAY:release),{name:(shopData.weaponHeroes?.[era(seasonStart)]?.[order[index]]||order[index])+' '+(cfg.singleEW?'Exclusive Weapon Pass':p.name),heroType:order[index],priorityKey:'weapon'+order[index]+tier,start:release,end:release+(cfg.flexiblePasses?7:6)*DAY});}
   }
   if(next===null&&Number(cfg.passSeason??5)<=5)notes.push(p.name+': future releases need the next season start date.');
  }
 }
 if(cfg.bountyGoal==null)for(const ev of scheduled.events.filter(ev=>ev.name==='Bounty Hunter'&&!ev.skip))for(const [id,name,gold,bullets] of [['bountyGoldPremium','Daily Premium Bounty Bullet Pack',2000,200],['bountyGoldLuxury','Daily Luxury Bounty Bullet Pack',5000,500]]){const count=Math.min(6,Math.max(0,Number(cfg[id])||0));for(let i=0;i<count;i++){const intended=ev.deadline-(count-1-i)*DAY;add({id,priorityKey:id,name,gold,bullets,kind:'bountyGold',frequency:'Daily',eventStart:ev.start,eventEnd:ev.end,expired:intended<begin},Math.max(begin,intended),{start:intended,end:intended});}}
 for(const seasonStart of [currentStart,next].filter(x=>x!==null)){
  const season=era(seasonStart),info=shopData.seasons[season];if(!info||seasonStart+5*DAY<=begin||(seasonStart<=begin&&cfg.seasonPacksBought))continue;
  for(let tier=1;tier<=4;tier++)if(Array.from({length:5-tier},(_,i)=>tier+i).some(t=>cfg['seasonPack'+t]))add({id:'seasonPack'+tier,priorityKey:'seasonPacks',name:info.pack+' · Tier '+tier,gold:[500,1000,2000,5000][tier-1],frequency:'Season Resource',start:seasonStart,end:seasonStart+4*DAY},Math.max(begin,seasonStart));
 }
 function shiftedWeeklyPass(id,day){
  const p=shopData.passes.find(pass=>pass.id===id);
  return {...p,day,shiftedWeekly:true,name:weeklyPassName(p,day),coverageUntil:iso(day+7*DAY)};
 }
 items.sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
 return {items,notes:[...new Set(notes)],shiftedWeeklyPass};
}
const passVoucherMeta={weeklyTakeAll:{state:'pw',stock:'pw',cost:20000,label:'Weekly Take All voucher'},advancedPass:{state:'pa',stock:'pa',cost:5000,label:'Advanced Battle Pass voucher'},premiumPass:{state:'pp',stock:'pp',cost:20000,label:'Premium Battle Pass voucher'},monthlyPass:{state:'pm',label:'Monthly Pass voucher'}};
const passFundingFields={
 Event:['hotDealsFunding','hotDealsUseGold'],
 Season:['seasonPassFunding','seasonPassUseGold'],
 Release:['weaponPassFunding','weaponPassUseGold'],
};
function passOptions(s,p,cfg,early=false,canBudgetLatePass){
 const individualWeekly=p.frequency==='Weekly'&&p.id!=='takeAll';
 const shiftedDue=individualWeekly?s.nextWeeklyRenewal?.[p.id]:undefined;
 if(shiftedDue!=null?shiftedDue!==p.day:p.shiftedWeekly)return [s];
 const fields=passFundingFields[p.frequency];
 const mode=fields?(cfg[fields[0]]??(cfg[fields[1]]===false?'voucher':'either')):'either';
 const goldAllowed=mode!=='voucher';
 const out=[],meta=passVoucherMeta[p.voucher],voucherCount=p.voucherCount||1;const resourceTier=p.id.startsWith('seasonPack')?Number(p.id.slice(10)):0;const resourceKey=resourceTier?iso(p.start):null;
 const voucherAllowed=!!meta&&mode!=='gold';
 const ownedWeeklyBundle=individualWeekly&&cfg.weeklyBundleStart&&s.pw>0;
 function finish(t,usedVoucher){
  if(p.kind==='bountyGold'){t.goals++;log(t,{date:iso(t.day),type:'event',event:'Bounty Hunter',title:'Buy 1 '+p.name,status:'Met',gold:t.paymentPlan?.[0]?.method==='cash'?0:p.gold,paymentPlan:t.paymentPlan,detail:'Buy 1 '+p.name+' for '+p.bullets+' Bounty Bullets. Max 1 Daily.',start:iso(p.eventStart),end:iso(p.eventEnd),passId:p.id,availableFrom:iso(p.start),availableUntil:iso(p.end)});out.push(t);return;}
  if(individualWeekly&&cfg.weeklyBundleStart)t.weeklyCoverage={...t.weeklyCoverage,[p.id]:t.day+7*DAY};
  if(shiftedDue!=null)t.nextWeeklyRenewal={...t.nextWeeklyRenewal,[p.id]:p.day+7*DAY};
  if(resourceTier)t.resourceProgress={...(t.resourceProgress||{}),[resourceKey]:resourceTier};if(p.frequency==='30 days')t.monthlyPrepaid=p.day;t.passMet++;t.passGold+=usedVoucher||t.paymentPlan?.[0]?.method==='cash'?0:p.gold;
  log(t,{date:iso(t.day),type:'pass',title:(p.frequency==='30 days'?'Renew ':'Buy ')+p.name,detail:(usedVoucher?'Use '+voucherCount+' '+meta.label+'.':'Fund '+p.gold.toLocaleString('en-US')+' Gold using inventory or the whole cash purchase shown above.')+(p.nextExpiry?' Adds 30 days; covered until '+iso(p.nextExpiry)+'.':''),status:'Met',gold:usedVoucher||t.paymentPlan?.[0]?.method==='cash'?0:p.gold,paymentPlan:usedVoucher?[]:t.paymentPlan,passVoucher:usedVoucher?meta.label:undefined,passVoucherCount:usedVoucher?voucherCount:0,passId:p.id,availableFrom:iso(p.start??p.day),availableUntil:p.end!=null?iso(p.end):undefined,coverageUntil:p.nextExpiry?iso(p.nextExpiry):p.coverageUntil});out.push(t);
 }
 if(!p.expired&&(!resourceTier||resourceTier===1||(s.resourceProgress?.[resourceKey]||0)>=resourceTier-1||cfg.completedActions?.passes?.['seasonPack'+(resourceTier-1)+'@'+resourceKey])){
  if(ownedWeeklyBundle){
   const t=copy(s),day=t.day,coverage={...cfg.weeklyBundleStart,...t.weeklyCoverage};
   for(const id of individualWeeklyPassIds)coverage[id]=Math.max(day,coverage[id])+7*DAY;
   t.pw--;
   t.passMet++;
   t.weeklyCoverage=coverage;
   t.nextWeeklyRenewal=coverage;
   const passVoucher=passVoucherMeta.weeklyTakeAll.label;
   log(t,{date:iso(day),type:'pass',title:'Buy Weekly Take All Pass',detail:'Use 1 '+passVoucher+'. Adds 7 days to each Weekly Pass.',
    status:'Met',gold:0,passVoucher,passVoucherCount:1,passId:'takeAll',availableFrom:iso(day),
    coverageUntil:iso(Math.min(...Object.values(coverage))),
    weeklyCoverageUntil:Object.fromEntries(Object.entries(coverage).map(([id,until])=>[id,iso(until)])),
   });
   out.push(t);
  }
  if(voucherAllowed&&!ownedWeeklyBundle){
   const needed=Math.max(0,voucherCount-(s[meta.state]||0));
   const shopVoucherAllowed=p.id!=='takeAll'||(cfg.weeklyUseCrystalVoucher&&s.g<p.gold);
   if(!needed){const t=copy(s);t[meta.state]-=voucherCount;finish(t,true);}
   else if(shopVoucherAllowed&&meta.stock&&needed<=s.stock[meta.stock]&&needed*meta.cost*7<=Math.max(0,s.c-balance(s).reserve*7)){
    const t=copy(s);t.c-=needed*meta.cost*7;t.stock[meta.stock]-=needed;t[meta.state]=(t[meta.state]||0)+needed-voucherCount;t.batches++;
    log(t,{date:iso(t.day),type:'shop',title:'Buy '+needed+' '+meta.label,detail:'Crystal Shop purchase for '+p.name+'.',spent:needed*meta.cost,quantity:needed,item:p.voucher});
    finish(t,true);
   }
  }
  if(goldAllowed&&!ownedWeeklyBundle&&(!voucherAllowed||(s[meta.state]||0)<voucherCount)){
   const t=copy(s),needed=Math.max(0,Math.ceil((p.gold-t.g)/500)),shopGold=Math.min(needed,t.stock.g,Math.floor(t.c/35000));
   buy(t,'gold',shopGold,'Gold for '+p.name+'.');
   const order={name:p.name,cost:p.gold};
   const funded=fundGold(t,[order],cfg);
   if(funded)finish(funded,false);
   if(s.g>=p.gold&&canBudgetLatePass?.(s.day,p)){
    // Top-ups can cover part or all of the pass while preserving Gold for the next event.
    for(let replacement=500;replacement<=p.gold;replacement+=500){
     const paid=fundGold(s,[order],cfg,s.g-p.gold+replacement);
     if(!paid)break;
     finish(paid,false);
    }
   }
  }
 }
 if(early)out.push(s);else{
  const t=copy(s);t.miss++;if(p.kind!=='bountyGold')t.passMiss++;recordPriority(t,cfg,p.priorityKey||'pass_'+p.id,false);
  if(shiftedDue!=null)t.nextWeeklyRenewal={...t.nextWeeklyRenewal,[p.id]:p.day+7*DAY};
  const voucherNeed=voucherAllowed?(voucherCount+' '+meta.label+(voucherCount===1?'':'s')):'';
  const paymentNeed=goldAllowed?'Needs '+p.gold.toLocaleString('en-US')+' Gold'+(voucherNeed?' or '+voucherNeed:'')+'. Whole cash purchases and bonus Gold packs must fit the selected budgets.':
   voucherNeed?'Needs '+voucherNeed+'.':'Requires a matching pass voucher.';
   const prerequisite=resourceTier>1&&(s.resourceProgress?.[resourceKey]||0)<resourceTier-1&&
    !cfg.completedActions?.passes?.['seasonPack'+(resourceTier-1)+'@'+resourceKey];
   const unavailable=prerequisite?'Earlier tiers must be purchased first.':p.expired?'The daily purchase opportunity has passed.':null;
   log(t,{date:iso(t.day),type:p.kind==='bountyGold'?'event':'pass',event:p.kind==='bountyGold'?'Bounty Hunter':undefined,
    title:'Unfunded — '+p.name,detail:unavailable||paymentNeed,status:'Shortfall',passId:p.id});
   if(!t.projection)cfg.passShortfalls?.set(t.log.row,{state:s,pass:p,mode,unavailable});
   out.push(t);
 }
 return out;
}

const vipStars=shards=>survivorStarShards.findLastIndex(required=>shards>=required);
function vipProgress(cfg,key){
 const survivor=shopData.vipSurvivors[key];
 const purchased=cfg.vipBought||[];
 const shards=survivor.packs.reduce((sum,[level,,count])=>sum+(purchased.includes(level)?count:0),0);
 const target=cfg.vipTargets?.[key];
 return {
  shards,
  stars:vipStars(shards),
  needed:Math.max(0,(survivorStarShards[target]||0)-shards),
 };
}

function vipRoute(cfg,key){
 const survivor=shopData.vipSurvivors[key],{shards}=vipProgress(cfg,key);
 const target=cfg.vipTargets[key];
 const milestones=vipPriorityIds[key].flatMap((id,star)=>{
  const index=cfg.priorityOrder.indexOf(id);
  return index<0?[]:[{id,star,index,required:survivorStarShards[star]}];
 });
 const options=[{packs:[],gold:0,shards:0,mask:0}];
 for(const pack of survivor.packs){
  const [level,gold,count]=pack;
  if(cfg.vipBought?.includes(level))continue;
  options.push(...options.map(choice=>({packs:[...choice.packs,pack],gold:choice.gold+gold,shards:choice.shards+count,mask:choice.mask|(1<<level)})));
 }
 options.sort((a,b)=>a.gold-b.gold||b.shards-a.shards||a.packs.length-b.packs.length||a.mask-b.mask);
 return {key,survivor,shards,target,milestones,options,nextPacks:new Map()};
}

function vipShards(state,route){return state.vipShards?.[route.key]??route.shards;}

function nextVipPack(state,route){
 const shards=vipShards(state,route);
 const star=vipStars(shards);
 if(star>=route.target)return;
 // Taylor's 4-star boost is worth taking the cheapest direct route to 4.
 // The other routes choose the least Gold to cross the next star threshold.
 const checkpoint=route.key==='taylor'&&route.target>=4&&star<4?4:star+1;
 const mask=state.vipMask||0,key=mask+':'+checkpoint;
 if(!route.nextPacks.has(key)){
  const bundle=route.options.find(choice=>!(choice.mask&mask)&&shards+choice.shards>=survivorStarShards[checkpoint]);
  route.nextPacks.set(key,bundle?.packs.reduce((best,pack)=>best[1]<=pack[1]?best:pack));
 }
 return route.nextPacks.get(key);
}

function vipCashCapacity(cfg,begin,end){
 const capacity=new Map();
 if(!cfg.allowExtraGold)return capacity;
 let daily=0,weekly=0,monthly=0;
 for(let day=begin;day<=end;day+=DAY){
  const at=new Date(day);
  daily+=budgetLimit(cfg,'Daily',day);
  if(day===begin||at.getUTCDay()===1)weekly+=budgetLimit(cfg,'Weekly',day);
  if(day===begin||at.getUTCDate()===1)monthly+=budgetLimit(cfg,'Monthly',day);
  capacity.set(day,Math.min(daily,weekly,monthly));
 }
 return capacity;
}

function vipFunds(state,cfg){
 // Paid capacity is an upper bound. Actual purchases still need a whole pack
 // and a date that fits all three budget limits in fundGold.
 const cash=Math.max(0,(cfg.vipCashCapacity.get(state.day)||0)-(state.paidGold||0));
 return state.g+500*Math.min(state.stock.g,Math.floor(state.c/35000))+cash*1.05;
}

function advanceVipProgress(state,route,pack){
 const [level,,count]=pack,before=vipShards(state,route),after=before+count;
 state.vipMask=(state.vipMask||0)|(1<<level);
 state.vipShards={...state.vipShards,[route.key]:after};
 state.vipProgress={...state.vipProgress};
 for(const goal of route.milestones){
  if(before>=goal.required)continue;
  const shards=Math.min(after,goal.required);
  state.vipProgress[goal.index]=[...(state.vipProgress[goal.index]||[]),{day:state.day,shards}];
  if(!state.projection&&after>=goal.required){
   state.goals++;
   log(state,{date:iso(state.day),type:'vip_goal',vipSurvivor:route.key,vipStar:goal.star,
    title:route.survivor.name+' · '+(goal.star===0?'Unlock':goal.star+'★')+' Shards ready',
    status:'Met',detail:'The scheduled packs provide enough '+route.survivor.name+' Shards for the target.'});
  }
 }
}

function buyVipPack(state,route,pack,cfg){
 const [level,gold,shards]=pack;
 if(gold>vipFunds(state,cfg))return null;
 const name='VIP '+level+' Exclusive Pack for '+route.survivor.name;
 const candidate=copy(state);
 const shopGold=Math.min(Math.max(0,Math.ceil((gold-candidate.g)/500)),candidate.stock.g,Math.floor(candidate.c/35000));
 buy(candidate,'gold',shopGold,'Gold for '+name+'.');
 const funded=fundGold(candidate,[{name,cost:gold,vip:true}],cfg);
 if(!funded)return null;
 if(cfg.focusVipEnergy){
  const paidInMobilization=funded.cashLedger.slice(state.cashLedger.length)
   .filter(payment=>cfg.energyDays.has(date(payment.date))).reduce((paid,payment)=>paid+payment.paid,0);
  funded.vipMobilizationCash=(state.vipMobilizationCash||0)+paidInMobilization;
 }
 const paidWithGold=funded.paymentPlan[0].method==='gold';
 log(funded,{date:iso(funded.day),type:'vip_pack',title:'Buy '+name,status:'Met',gold:paidWithGold?gold:0,
  paymentPlan:funded.paymentPlan,availableFrom:cfg.asOf,vipSurvivor:route.key,vipLevel:level,vipShards:shards,detail:'Adds '+shards+' '+route.survivor.name+' Shards.'});
 advanceVipProgress(funded,route,pack);
 return funded;
}

function alignVipPacks(rows,cfg,lastDay){
 if(!cfg.alignVipPurchases)return;
 const nextBySurvivor=new Map();
 for(let i=rows.length-1;i>=0;i--){
  const row=rows[i];
  if(row.type!=='vip_pack')continue;
  const next=nextBySurvivor.get(row.vipSurvivor);
  nextBySurvivor.set(row.vipSurvivor,row);
  const day=date(row.date);
  if(!row.gold||cfg.energyDays.has(day))continue;
  const window=cfg.energyWindows.find(event=>event.start>day);
  if(!window||window.start>lastDay)continue;
  const stamp=iso(window.start);
  if(next&&next.date<stamp)continue;
  const after=next?.date===stamp?rows.indexOf(next)-1:rows.findLastIndex(entry=>entry.date<=stamp);
  // Delaying a Gold debit leaves those bricks available to all intervening actions.
  const balanceAtPurchase={...rows[after].balance};
  for(let j=i+1;j<=after;j++)rows[j].balance.gold+=row.gold;
  rows.splice(i,1);
  row.date=stamp;
  row.balance=balanceAtPurchase;
  row.detail+=' Scheduled during Total Mobilization.';
  rows.splice(after,0,row);
 }
}

function finishVipGoals(state,routes,cfg){
 for(const route of routes){
  const shards=vipShards(state,route);
  const remaining=route.milestones.filter(goal=>goal.required>shards);
  if(!remaining.length)continue;
  for(const goal of remaining)recordPriority(state,cfg,goal.id,false);
  const target=remaining.at(-1),next=remaining[0],pack=nextVipPack(state,route);
  const title=route.survivor.name+' · '+(target.star===0?'Unlock':target.star+'★')+' shard shortfall';
  const reserves=state.vipReserveDay?.[route.key]===state.day?' Resources are reserved for the next Total Mobilization.':'';
  const nextLabel=next.star===0?'unlock':next.star+'★';
  const detail=(target.required-shards)+' more '+route.survivor.name+' Shards needed. '+
   (pack?'Next toward '+nextLabel+': VIP '+pack[0]+' Exclusive Pack ('+pack[1].toLocaleString('en-US')+' Gold).':'')+reserves;
  state.miss++;
  log(state,{date:iso(state.day),type:'vip_goal',vipSurvivor:route.key,vipStar:target.star,title,status:'Shortfall',detail});
 }
}

function repairUnusedResources(rows,best,cfg,events,passes,keepsReserve){
 const resources={crystals:'c',silver:'s',gold:'g',vouchers:'v',ammo:'a',coins:'k',bountyBullets:'bountyBullets',weeklyTakeAll:'pw',advancedPass:'pa',premiumPass:'pp',monthlyPass:'pm',diamonds:'diamonds'};
 const stockFields={s:'shopSilver',g:'shopGold',v:'shopVouchers',pw:'shopWeeklyTakeAll',pa:'shopAdvancedPass',pp:'shopPremiumPass',d:'shopDiamonds'};
 for(const id of cfg.priorityOrder||[])for(const row of [...rows]){
  if(row.status!=='Shortfall'||row.paymentPlan?.some(p=>p.method==='cash'))continue;
  const ev=row.type==='event'?events.find(e=>e.name===row.event&&iso(e.deadline)===row.date):null;
  const pass=row.type==='pass'?passes.items.find(p=>p.id===row.passId&&iso(p.day)===row.date):null;
  if(ev?.name==='Bounty Hunter'&&cfg.bountyGoal!=null)continue;
  const eventId=ev?.name==='Total Mobilization'?'tm':ev?.name==='Bounty Hunter'?'bountyII':ev?.name==='Bullseye'?'bull':ev?.name==='Glittering Market'?'glitter3':null;
  const glitter=ev?.name==='Glittering Market';
  // A one-off base changes the target of every later event, so don't rewrite an isolated purchase.
  if(glitter&&cfg.glitterPurchaseGoal!=null)continue;
  if(glitter){const threshold={glitter3:900,glitter1000:1000,glitter4:1200,glitter5:1500}[id];if(!threshold||(row.coinsSpent||0)>=threshold)continue;}else if((pass?(pass.priorityKey||'pass_'+pass.id):eventId)!==id)continue;
  const index=rows.indexOf(row),period=row.date.slice(0,7),s=copy(best);s.day=date(row.date);s.month=period;s.log=null;s.priorityMiss=cfg.priorityOrder.map(()=>0);s.priorityMissDates=cfg.priorityOrder.map(()=>[]);
  for(const [key,state] of Object.entries(resources))s[state]=(row.balance[key]||0)*(key==='crystals'?7:1);
  // Re-evaluate the event from just before its existing consumption, retaining its shop purchases.
  if(ev){s.s+=row.silver||0;s.g+=row.gold||0;s.v+=row.vouchers||0;s.a+=(row.ammoUsed||0)-(ev.name==='Bullseye'?(row.silver||0)/5000*10:0);const g=row.glitterPacks;s.k+=(row.coinsSpent||0)-(g?g.valueII*80+g.valueIII*100+(g.gold200||0)*200+(g.gold500||0)*500+(g.gold1000||0)*1000:0);}
  s.stock={};const remaining={};
  for(const [key,m] of Object.entries(monthlyItems)){
   const start=period===cfg.asOf.slice(0,7)?(cfg[stockFields[key]]??m.cap):m.cap;
   const purchases=rows.filter(r=>r.type==='shop'&&r.item===m.item&&r.date.slice(0,7)===period);
   s.stock[key]=start-purchases.filter(r=>rows.indexOf(r)<index).reduce((n,r)=>n+r.quantity,0);
   remaining[key]=start-purchases.reduce((n,r)=>n+r.quantity,0);
  }
  // Historical edits cannot apply a Take All extension to the rest of the schedule.
  const choices=pass?passOptions(s,pass,{...cfg,weeklyBundleStart:undefined}):options(s,ev,cfg);choices.sort(compare);
  for(const candidate of choices){
   const additions=[];for(let p=candidate.log;p;p=p.prev)additions.push(p.row);additions.reverse();const threshold={glitter3:900,glitter1000:1000,glitter4:1200,glitter5:1500}[id];const action=additions.find(r=>r.type===row.type&&(glitter?(r.coinsSpent||0)>=threshold:r.status==='Met'));if(!action)continue;
   const delta={};for(const [key,state] of Object.entries(resources))delta[key]=(candidate[state]||0)/(key==='crystals'?7:1)-(row.balance[key]||0);
   if(!Object.entries(monthlyItems).every(([key])=>s.stock[key]-candidate.stock[key]<=remaining[key]))continue;
   if(!rows.slice(index).every(r=>Object.keys(resources).every(key=>(r.balance[key]||0)+delta[key]>=-0.001)))continue;
   // The replacement must also respect the next event's reserve.
   const updated=copy(best);
   for(const [key,state] of Object.entries(resources))updated[state]=(best[state]||0)+delta[key]*(key==='crystals'?7:1);
   if(period===best.month)for(const key of Object.keys(monthlyItems))updated.stock[key]-=s.stock[key]-candidate.stock[key];
   if(!keepsReserve(best,updated,cfg.priorityOrder.indexOf(id),date(row.date),best.day===monthLastDay(best.day)))continue;
   for(const r of rows.slice(index+1))for(const key of Object.keys(resources))r.balance[key]=(r.balance[key]||0)+delta[key];
   Object.assign(best,updated);
   const newRows=additions.filter(r=>r.type!=='event_end');for(const r of newRows)r.detail+=' Funded from surplus resources without reducing any later planned purchase.';
   rows.splice(index,1,...newRows);if(action.status==='Met')best.miss=Math.max(0,best.miss-1);if(pass){best.passMiss=Math.max(0,best.passMiss-1);best.passMet++;best.passGold+=action.gold||0;}best.mr+=(action.mr||0)-(row.mr||0);
   const fulfilled=glitter?Object.entries({glitter3:900,glitter1000:1000,glitter4:1200,glitter5:1500}).filter(([,n])=>(row.coinsSpent||0)<n&&(action.coinsSpent||0)>=n).map(([key])=>key):[id];
   for(const key of fulfilled){const priorityIndex=cfg.priorityOrder.indexOf(key);if(priorityIndex<0)continue;const dates=best.priorityMissDates[priorityIndex],at=dates.indexOf(s.day);if(at>=0){dates.splice(at,1);best.priorityMiss[priorityIndex]=Math.max(0,best.priorityMiss[priorityIndex]-1);}}
   break;
  }
 }
}

function batchShopGold(rows){
 const {amount,cost}=monthlyItems.g;
 for(let i=0;i<rows.length;i++){
  const first=rows[i];
  if(first.type!=='shop'||first.item!=='gold')continue;
  const j=rows.findIndex((row,index)=>index>i&&row.type==='shop'&&row.item==='gold');
  if(j<0)break;
  const second=rows[j];
  if(first.date.slice(0,7)!==second.date.slice(0,7))continue;

  const sameDay=first.date===second.date;
  const canAdvance=(sameDay||second.advanceMonthly)&&rows.slice(i,j).every(row=>row.balance.crystals>=second.quantity*cost);
  const nearby=date(second.date)-date(first.date)<=3*DAY;
  const canWait=(sameDay||(first.advanceMonthly&&(second.advanceMonthly||nearby)))&&rows.slice(i,j).every(row=>row.balance.gold>=first.quantity*amount);
  if(!canAdvance&&!canWait)continue;

  const batch=canAdvance?first:second;
  const moved=canAdvance?second:first;
  const movedGold=moved.quantity*amount,movedCost=moved.quantity*cost;
  for(let k=canAdvance?i:i+1;k<j;k++){
   rows[k].balance.gold+=canAdvance?movedGold:-movedGold;
   rows[k].balance.crystals+=canAdvance?-movedCost:movedCost;
  }
  batch.quantity+=moved.quantity;
  batch.spent=batch.quantity*cost;
  batch.title='Buy '+(batch.quantity*amount).toLocaleString('en-US')+' Gold Bricks';
  if(batch.detail!==moved.detail)batch.detail+=' '+moved.detail;
  // A later round of batching may only advance an entire purchase if all of it is within the monthly target.
  batch.advanceMonthly=Boolean(first.advanceMonthly&&second.advanceMonthly);
  rows.splice(canAdvance?j:i,1);
  i--;
 }
}

function advancePurchases(input,cfg){
 const keys=['crystals','silver','gold','vouchers','ammo','coins','bountyBullets','weeklyTakeAll','advancedPass','premiumPass','monthlyPass','diamonds'];
 const initial={crystals:cfg.amethyst,silver:cfg.silver,gold:cfg.gold,vouchers:cfg.vouchers,ammo:cfg.ammo,coins:cfg.coins,bountyBullets:cfg.bountyBullets||0,weeklyTakeAll:cfg.weeklyTakeAll||0,advancedPass:cfg.advancedPass||0,premiumPass:cfg.premiumPass||0,monthlyPass:cfg.monthlyPass||0,diamonds:0};
 const rows=[];
 // Separate pack acquisition from event spending so free daily currency is never received early.
 for(const original of input){const r={...original,balance:{...original.balance}};
  if(r.type==='event'&&['Glittering Market','Bullseye'].includes(r.event)&&r.status!=='Finished'&&(r.silver||r.gold)&&!r.paymentPlan?.some(p=>p.method==='cash')){
   const g=r.glitterPacks,delta={silver:-(r.silver||0),gold:-(r.gold||0)};
   if(g)delta.coins=g.valueII*80+g.valueIII*100+(g.gold200||0)*200+(g.gold500||0)*500+(g.gold1000||0)*1000;
   else delta.ammo=(r.silver||0)/5000*10;
   const acquired={...r.balance,coins:r.balance.coins+(r.coinsSpent||0),ammo:r.balance.ammo+(r.ammoUsed||0)};
   rows.push({...r,type:'event_purchase',purchaseOnly:true,mr:0,requestedMR:0,coinsSpent:0,ammoUsed:0,fillerItem:null,reward1000Goal:false,customCoinGoal:0,coinBuyGoal:0,coinSaveGoal:0,
    glitterMilestoneGoal:undefined,glitterMilestoneCoins:undefined,glitterMilestoneRewards:undefined,glitterPackMissing:undefined,
    glitterBaseGoal:undefined,glitterBasePurchased:undefined,glitterBaseName:undefined,glitterBaseIcon:undefined,glitterBaseCost:undefined,
    status:'Purchased',balance:acquired,moveDelta:delta});
   r.silver=0;r.gold=0;r.paymentPlan=[];r.glitterPacks=g?{valueII:0,valueIII:0,gold200:0,gold500:0,gold1000:0}:undefined;r.title='Complete '+r.event+' spending';
  }rows.push(r);
 }
 // Only the remaining monthly minimum may be stocked ahead of demand.
 const purchased=new Map(),stockFields={s:'shopSilver',g:'shopGold',v:'shopVouchers',pw:'shopWeeklyTakeAll',pa:'shopAdvancedPass',pp:'shopPremiumPass',d:'shopDiamonds'};
 for(const r of [...rows])if(r.type==='shop'){
  const entry=Object.entries(monthlyItems).find(([,m])=>m.item===r.item);if(!entry)continue;
  const [k,m]=entry,period=r.date.slice(0,7),id=period+':'+k;
  if(!purchased.has(id))purchased.set(id,period===cfg.asOf.slice(0,7)?Math.max(0,m.cap-(cfg[stockFields[k]]??m.cap)):0);
  const prior=purchased.get(id),eligible=Math.min(r.quantity,Math.max(0,(cfg.shopTargets?.[k]||0)-prior));purchased.set(id,prior+r.quantity);
  r.advanceMonthly=eligible>0;
  if(eligible>0&&eligible<r.quantity){
   const key={s:'silver',g:'gold',v:'vouchers',pw:'weeklyTakeAll',pa:'advancedPass',pp:'premiumPass',diamonds:'diamonds'}[m.state],remaining=r.quantity-eligible;
   const needed={...r,advanceMonthly:false,quantity:remaining,spent:remaining*m.cost,exchanges:undefined,title:'Buy '+(remaining*m.amount).toLocaleString('en-US')+' '+m.name,balance:{...r.balance}};
   r.quantity=eligible;r.spent=eligible*m.cost;r.exchanges=undefined;r.title='Buy '+(eligible*m.amount).toLocaleString('en-US')+' '+m.name;r.balance={...r.balance,crystals:r.balance.crystals+remaining*m.cost,[key]:r.balance[key]-remaining*m.amount};
   rows.splice(rows.indexOf(r)+1,0,needed);
  }
 }
 const previousVipPack=new Map();
 for(const r of [...rows]){
  const previous=r.type==='vip_pack'?previousVipPack.get(r.vipSurvivor):null;
  if(r.type==='vip_pack')previousVipPack.set(r.vipSurvivor,r);
  let delta=r.moveDelta,earliest=cfg.asOf;
  if(r.type==='shop'){
   if(!r.advanceMonthly)continue;
   const entry=Object.values(monthlyItems).find(m=>m.item===r.item);if(!entry)continue;
   const key={s:'silver',g:'gold',v:'vouchers',pw:'weeklyTakeAll',pa:'advancedPass',pp:'premiumPass',diamonds:'diamonds'}[entry.state];delta={crystals:-r.quantity*entry.cost,[key]:r.quantity*entry.amount};earliest=r.date.slice(0,7)+'-01';
  }else if(['pass','vip_pack'].includes(r.type)&&r.status==='Met'){
   if(r.paymentPlan?.some(p=>p.method==='cash'))continue;delta={gold:-(r.gold||0)};
   if(r.passVoucher){const key=/Advanced/i.test(r.passVoucher)?'advancedPass':/Premium/i.test(r.passVoucher)?'premiumPass':/Monthly/i.test(r.passVoucher)?'monthlyPass':'weeklyTakeAll';delta[key]=-(r.passVoucherCount||1);}earliest=r.availableFrom||r.date;
  }else if(r.type==='event_purchase')earliest=r.start||r.date;
  else if(r.type==='event'&&['Total Mobilization','Bounty Hunter'].includes(r.event)&&r.status==='Met'&&!r.paymentPlan?.some(p=>p.method==='cash')){
   if(r.event==='Bounty Hunter'&&(r.paymentPlan?.length||r.bountyDailyPurchase||r.bountyGoal!=null))continue;delta={gold:-(r.gold||0),silver:-(r.silver||0),vouchers:-(r.vouchers||0)};earliest=r.start||r.date;
  }else continue;
  const originalIndex=rows.indexOf(r),minDay=Math.max(date(cfg.asOf),date(earliest),previous?date(previous.date):-Infinity),lastDay=date(r.date);
  for(let day=minDay;day<lastDay;day+=DAY){const stamp=iso(day);let at=rows.findIndex(x=>x.date>=stamp);if(at<0)continue;while(at<originalIndex&&rows[at].date===stamp&&['income','week','reset','schedule','event_start'].includes(rows[at].type))at++;if(previous)at=Math.max(at,rows.indexOf(previous)+1);if(at>originalIndex||(at===originalIndex&&r.type!=='vip_pack'))continue;
   const before=at?rows[at-1].balance:initial;let safe=keys.every(k=>(before[k]||0)+(delta[k]||0)>=0);
   for(let j=at;safe&&j<originalIndex;j++)safe=keys.every(k=>(rows[j].balance[k]||0)+(delta[k]||0)>=0);
   if(!safe)continue;
   const movedBalance={...before};for(const k of keys)movedBalance[k]=(movedBalance[k]||0)+(delta[k]||0);
   for(let j=at;j<originalIndex;j++)for(const k of keys)rows[j].balance[k]=(rows[j].balance[k]||0)+(delta[k]||0);
   rows.splice(originalIndex,1);r.date=stamp;r.balance=movedBalance;r.detail+=' Bought earlier while preserving funding for the remaining plan.';rows.splice(at,0,r);break;
  }
  delete r.moveDelta;
 }
 batchShopGold(rows);
 return rows;
}

function plan(cfg,onProgress){
 // Saved-Gold mode must beat the complete Silver-first forecast, not merely leave more crystals.
 if(cfg.goldMode==='saved'&&!cfg._silverFirstChecked){
  const silverPlan=plan({...cfg,goldMode:'baseline',_silverFirstChecked:true});
  const assistedPlan=plan({...cfg,_silverFirstChecked:true});
  const noGoalLoss=priorityDifference(silverPlan,assistedPlan)<=0&&silverPlan.monthlyPurchasesMissed<=assistedPlan.monthlyPurchasesMissed&&silverPlan.eventMisses<=assistedPlan.eventMisses&&silverPlan.passMisses<=assistedPlan.passMisses&&silverPlan.goals>=assistedPlan.goals&&silverPlan.mr>=assistedPlan.mr;
  const result=noGoalLoss?silverPlan:assistedPlan;
  result.silverFirst=true;
  result.savedGoldReason=noGoalLoss?'Silver and crystals cover the same goals; saved Gold is preserved.':'Saved Gold covers a projected shortfall that the Silver-first forecast cannot cover.';
  return result;
 }
 cfg={...cfg};
 if(cfg.glitterPurchaseGoal!=null){
  if(cfg.glitterPurchaseGoal!=='none'&&!Object.hasOwn(shopData.glitter.purchases,cfg.glitterPurchaseGoal))throw Error('Choose a Glittering Market buying goal.');
  cfg.glitterMilestoneGoal=Number(cfg.glitterMilestoneGoal??defaultGlitterMilestone)||0;
  if(cfg.glitterMilestoneGoal&&!glitterMilestoneTargets.includes(cfg.glitterMilestoneGoal))throw Error('Choose a Glittering Market coin milestone.');
  cfg.glitterSaveGoal=cfg.glitterBuyGoal=cfg.glitterCustomGoal=0;
  cfg.reward1000=cfg.mr4=cfg.mr5=false;
  if(cfg.glitterFunding==='silver'||cfg.glitterUseSavedGold===false){
   for(const {coins,limit} of shopData.glitter.goldPacks){
    const field='glitterGold'+coins;
    cfg[field]=Math.min(cfg[field]??limit,cfg.glitterPackTargets?.['gold'+coins]||0);
   }
  }
 }
 if(cfg.glitterSaveGoal){
  cfg.glitterBuyGoal=cfg.glitterCustomGoal=0;
  cfg.reward1000=cfg.mr4=cfg.mr5=false;
  if(!Array.isArray(cfg.priorityOrder))cfg.priorityOrder=[];
 }
 if(cfg.goldMode==='gold'){cfg.goldWeeklyBudget=cfg.goldWeeklyBudget==null||cfg.goldWeeklyBudget===''?null:Number(cfg.goldWeeklyBudget);if(cfg.goldWeeklyBudget!=null&&(!Number.isInteger(cfg.goldWeeklyBudget)||cfg.goldWeeklyBudget<0||cfg.goldWeeklyBudget%500!==0))throw Error('Weekly Gold budget must be a nonnegative multiple of 500.');for(const key of ['goldDailyBudget','goldMonthlyBudget']){cfg[key]=cfg[key]==null||cfg[key]===''?null:Number(cfg[key]);if(cfg[key]!=null&&(!Number.isInteger(cfg[key])||cfg[key]<0||cfg[key]%500!==0))throw Error('Daily and monthly Gold budgets must be blank or nonnegative multiples of 500.');}}const limits=['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget'].map(k=>cfg[k]).filter(v=>v!=null&&v!=='');if(limits.some((v,i)=>i&&v<limits[i-1]))throw Error('Gold budgets must satisfy Daily ≤ Weekly ≤ Monthly; blank means unlimited.');
 const requestedPriorityOrder=Array.isArray(cfg.priorityOrder)?cfg.priorityOrder:null;
 if(cfg.tmGoal!=null){
  cfg.tmGoal=Number(cfg.tmGoal);
  if(![200,400,600].includes(cfg.tmGoal))throw Error('Choose a Total Mobilization milestone of 200, 400, or 600 Coupons.');
  cfg.tmMode=(cfg.tmFunding??cfg.tmMode)==='save'?'save':'gold';
  cfg.tmPacks=cfg.tmGoal/10;
  cfg.tmPackTargets=shopData.mobilization.goldPacks.map((pack,index)=>Math.min(pack.limit,Math.max(0,Math.floor(Number(cfg.tmPackTargets?.[index])||0))));
 }
 if(requestedPriorityOrder||cfg.tmGoal!=null||cfg.bountyGoal!=null||cfg.glitterPurchaseGoal!=null||Object.keys(cfg.vipTargets||{}).length){
  const available=priorityGoals(cfg).map(goal=>goal.id);
  const selected=normalizePriorities(requestedPriorityOrder||[],cfg.tmGoal);
  cfg.priorityOrder=[...new Set([...selected.filter(id=>available.includes(id)),...available])];
 }else cfg.priorityOrder=null;
 const tmBundle=mobilizationBundle(cfg.tmPacks,[],cfg.tmPackTargets);if(!tmBundle)throw Error('Mobilization target exceeds the available packs (67 × 500-Gold equivalents per event).');cfg.tmPacks=tmBundle.units;cfg.tmBundle=tmBundle;if(cfg.goldMode){cfg.useGold=cfg.goldMode!=='baseline';cfg.allowExtraGold=cfg.goldMode==='extra'||cfg.goldMode==='gold';}

 const begin=date(cfg.asOf),scheduled=schedule(cfg),events=scheduled.events,passes=passSchedule(cfg,scheduled);
 const voucherWeeklyIds=cfg.pass_takeAll?[]:individualWeeklyPassIds.filter(id=>cfg['pass_'+id]);
 if(voucherWeeklyIds.length&&(cfg.weeklyTakeAll>0||cfg.shopTargets?.pw>0))cfg.weeklyBundleStart=weeklyBundleCoverage(cfg,begin);
 const markets=events.filter(event=>event.name==='Glittering Market'&&!event.skip);
 for(let i=0;i<markets.length-1;i++)markets[i].nextGlitterMarket=markets[i+1];
 cfg.cashDateCache=new Map();
 cfg.passShortfalls=new WeakMap();

 let states=[{savingPriority:cfg.priorityOrder?.indexOf('glitterSave'),savingProgress:[],configuredShop:!!cfg.shopTargets,shopTiming:0,diamonds:0,c:cfg.amethyst*7,s:cfg.silver,g:cfg.gold,v:cfg.vouchers,a:cfg.ammo,k:cfg.coins,bountyBullets:cfg.bountyBullets||0,pw:cfg.weeklyTakeAll||0,pa:cfg.advancedPass||0,pp:cfg.premiumPass||0,pm:cfg.monthlyPass||0,priorityMiss:cfg.priorityOrder?cfg.priorityOrder.map(()=>0):[],priorityMissDates:cfg.priorityOrder?cfg.priorityOrder.map(()=>[]):[],passMet:0,passMiss:0,passGold:0,monthlyPrepaid:-1,stock:{s:cfg.shopSilver,g:cfg.shopGold,v:cfg.shopVouchers,pw:cfg.shopWeeklyTakeAll||0,pa:cfg.shopAdvancedPass||0,pp:cfg.shopPremiumPass||0,d:cfg.shopDiamonds??80},month:month(begin),miss:0,monthMiss:0,late:0,batches:0,extraGold:0,paidGold:0,bonusGold:0,cashLedger:[],tmLastMonth:cfg.completedActions?.tmLastMonth??undefined,tmLastEvent:cfg.completedActions?.tmLastEvent?date(cfg.completedActions.tmLastEvent):undefined,optionalGoldUsed:0,goals:0,mr:0,mobilizationMR:0,log:null}];
 const width=cfg.allowExtraGold?32:128,finalDay=new Date(cfg.phase?scheduled.lastDay:events.at(-1).deadline),monthEnd=cfg.boundedForecast?scheduled.lastDay:Date.UTC(finalDay.getUTCFullYear(),finalDay.getUTCMonth()+1,0);
 if(cfg.glitterPurchaseGoal!=null){
  states[0].glitterBasePurchased=!!cfg.glitterBasePurchased||events.some(event=>event.progress?.glitterBasePurchased===cfg.glitterPurchaseGoal);
  states[0].savingPriority=cfg.priorityOrder.indexOf('glitterBase');
 }
 const vipRoutes=Object.keys(shopData.vipSurvivors).filter(key=>
  vipPriorityIds[key].some(id=>cfg.priorityOrder?.includes(id))).map(key=>vipRoute(cfg,key));
 const vipGoals=vipRoutes.flatMap(route=>route.milestones.map(goal=>({...goal,route}))).sort((a,b)=>a.index-b.index);
 if(vipGoals.length)cfg.vipCashCapacity=vipCashCapacity(cfg,begin,monthEnd);
 const mobilizationPriorities=(cfg.priorityOrder||[]).flatMap((id,index)=>isMobilizationMilestone(id)?[{id,index}]:[]);
 const visibleMobilizations=events.filter(event=>event.name==='Total Mobilization'&&!event.skip);
 cfg.energyWindows=events.filter(event=>event.name==='Total Mobilization'&&event.end>=begin)
  .map(event=>({...event,priorPaid:cfg.completedActions?.energyPaid?.[iso(event.start)]||0}));
 cfg.energyDays=new Map();
 for(const window of cfg.energyWindows)for(let day=Math.max(begin,window.start);day<=window.end;day+=DAY)cfg.energyDays.set(day,window);
 cfg.alignVipPurchases=cfg.vipTimeWithMobilization===true&&vipGoals.length>0&&cfg.energyWindows.length>0;
 cfg.focusVipEnergy=cfg.alignVipPurchases&&cfg.allowExtraGold;
 if(cfg.focusVipEnergy)energyPoints(states[0],cfg);
 // Keep one projected rotation available beyond the visible schedule without adding rows or spending to it.
 const nextMobilization=cfg.boundedForecast&&mobilizationPriorities.length&&events.length?
  schedule({...cfg,weeks:cfg.weeks+4}).events.find(event=>event.name==='Total Mobilization'&&event.deadline>monthEnd):null;

 function outlook(s,day){
  // Optimistic baseline projection through the next four event deadlines.
  // Used for search ranking only; it never creates income or purchases in the actual ledger.
  let t=copy(s),last=day,miss=0;
  for(const ev of events.filter(x=>x.deadline>day&&!x.skip).slice(0,4)){
   t.c+=incomeBetween(cfg,last,ev.deadline);
   if(month(ev.deadline)!==month(last))t.stock={s:cfg.capSilver,g:cfg.capGold,v:cfg.capVoucher};
   last=ev.deadline;const before=copy(t);let cost=0;
   if(ev.name==='Total Mobilization'&&cfg.tmMode==='save'){continue;}else if(ev.name==='Total Mobilization'){
    const v=Math.min(Math.max(0,Math.min(20,cfg.tmPacks)-t.v),t.stock.v,Math.floor(t.c/35000));const gold=Math.max(0,cfg.tmPacks-Math.min(20,t.v+v)-Math.floor(t.g/500));const need=v+gold;cost=need*35000;
    if(gold>t.stock.g||cost>t.c){t=before;miss++;continue;}
    t.stock.v-=v;t.v+=v;t.stock.g-=need-v;t.g+=(need-v)*500;const use=Math.min(20,t.v,cfg.tmPacks);t.v-=use;t.g-=(cfg.tmPacks-use)*500;
   }else{
    let silverNeed=0;
    if(ev.name==='Bullseye'){t.a+=cfg.dailyAmmo?futureAmmo(ev,day):(ev.current?cfg.remainingAmmo:110);const packs=Math.max(0,cfg.bullAutoBuy===false?0:Math.ceil((cfg.bullseyeValue-t.a)/10),cfg.bullMinPacks||0);silverNeed=packs*5000;if(packs>5||t.a+packs*10<cfg.bullseyeValue){t=before;miss++;continue;}t.a+=packs*10-cfg.bullseyeValue;}
    if(ev.name==='Bounty Hunter'){if(cfg.bountyII!=null){silverNeed=cfg.bountyII*5000+(cfg.bountyIII||0)*10000;}else if(typeof cfg.buy6==='boolean'){if(!cfg.buy6)continue;silverNeed=30000;}else{if(!cfg.buy5||cfg.skip)continue;silverNeed=25000;}}
    if(ev.name==='Glittering Market'){t.k+=futureCoins(ev,s.day);const need=Math.max(0,900-t.k);let best={cost:Infinity,coins:0};for(const p of (cfg.glitterSix===false?[0,1,2,3,4,5,6]:[6])){const q=Math.max(0,Math.ceil((need-p*80)/100));if(q<=15&&p*5000+q*10000<best.cost)best={cost:p*5000+q*10000,coins:p*80+q*100};}silverNeed=best.cost;t.k+=best.coins-900;}
    const n=Math.max(0,Math.ceil((silverNeed-t.s)/5000));cost=n*35000;if(n>t.stock.s||cost>t.c){t=before;miss++;continue;}t.stock.s-=n;t.s+=n*5000-silverNeed;
   }
   t.c-=cost;
  }
  return miss;
 }

 const forecastCache=new Map();
 const shopPriority=cfg.priorityOrder?.indexOf('shopMonthly')??-1;
 function projectShopMonth(state){
  const needs=monthlyNeeds(state,cfg);
  const cost=Object.entries(needs).reduce((total,[key,count])=>total+count*monthlyItems[key].cost*7,0);
  if(cost>state.c)return false;
  for(const [key,count] of Object.entries(needs))monthlyBuy(state,key,count,cfg);
  return true;
 }
 function projectShopIncome(state,from,to,bankShopTargets,closedToday){
  // Cross month boundaries in order so later events can use stock already banked.
  for(let end=monthLastDay(from);end<to;end=monthLastDay(from)){
   state.c+=incomeBetween(cfg,from,end);
   state.day=end;
   if(bankShopTargets&&end!==closedToday)projectShopMonth(state);
   from=end+DAY;
   state.c+=incomeBetween(cfg,end,from);
   state.month=month(from);
   state.stock=monthlyStock(cfg);
  }
  state.c+=incomeBetween(cfg,from,to);
  state.day=to;
 }
 if(Number(cfg.bountyGoal)===3000&&!cfg.bountyUseSavedGold){
  const bountyPriority=cfg.priorityOrder.indexOf('bounty3000');
  const bankShopTargets=shopPriority>=0&&shopPriority<bountyPriority;
  const upcoming=schedule({...cfg,weeks:cfg.weeks+PRIORITY_WINDOW/(7*DAY)}).events.filter(event=>event.name==='Bounty Hunter'&&!event.skip);
  const nextByDeadline=new Map(upcoming.slice(0,-1).map((event,index)=>[event.deadline,upcoming[index+1]]));
  cfg.projectBountyCycle=(state,event)=>{
   const next=nextByDeadline.get(event.deadline);
   if(!next||next.deadline-event.deadline>PRIORITY_WINDOW)return;
   const bulletsByCost=new Map();
   return {
    date:iso(next.deadline),
    deadline:next.deadline,
    bulletsAfterSpending(cost){
     if(bulletsByCost.has(cost))return bulletsByCost.get(cost);
     const projected=copy(state);
     projected.projection=true;
     silver(projected,cost);
     projectShopIncome(projected,event.deadline,next.deadline,bankShopTargets);
     const days=bountyDaysLeft(next,event.deadline);
     projected.s+=days*bountyData.blitz.silver;
     const bullets=days*bountyDailyBullets+affordableBountyBullets(bountySilverBudget(projected));
     bulletsByCost.set(cost,bullets);
     return bullets;
    },
   };
  };
 }
 function mobilizationGap(state,event,projectCfg){
  const mob=mobilizationPlan(projectCfg,event),units=mob.bundle?.units??mob.unitsRequired??cfg.tmPacks;
  const exchanges=Math.floor(state.c/35000);
  if(cfg.tmMode==='save'){
   if(event&&!mobilizationReady(state,event,mob.cycles))return 0;
   return Math.max(0,units-Math.min(mob.voucherLimit,state.v+Math.min(exchanges,state.stock.v)))*500;
  }
  const voucherCap=Math.min(mob.voucherLimit,units);
  const vouchers=Math.min(voucherCap,state.v);
  const availableVouchers=Math.min(voucherCap-vouchers,state.stock.v);
  const maxExchanges=Math.min(exchanges,state.stock.g+availableVouchers);
  return Math.max(0,units-vouchers-Math.floor(state.g/500)-maxExchanges)*500;
 }
 function projectMobilization(state,cutoff,monthClosed,pendingEvent,checkVisible,{id,index}){
  const hidden=nextMobilization&&nextMobilization.deadline<=cutoff?nextMobilization:null;
  if(!hidden&&!checkVisible)return;
  const visible=[],bankShop=shopPriority>=0&&shopPriority<index;
  const projectCfg={...cfg,priorityOrder:[id],tmProjection:id};
  let t=copy(state),from=state.day;
  t.projection=true;
  // Spend resources on earlier events first so the same Gold, vouchers and budgets are never counted twice.
  for(const event of visibleMobilizations){
   if(event.deadline>cutoff)break;
   if(event.deadline<=state.day&&event!==pendingEvent)continue;
   projectShopIncome(t,from,event.deadline,bankShop,monthClosed?state.day:null);
   t.priorityMiss=[0];t.priorityMissDates=[[]];
   const funded=options(t,event,projectCfg).sort(compare)[0];
   if(checkVisible){
    const missed=funded.priorityMiss[0]>0;
    const gap=missed||cfg.tmMode==='save'?mobilizationGap(t,event,projectCfg):0;
    visible.push(missed?Math.max(500,gap):gap);
   }
   t=funded;
   from=event.deadline;
  }
  if(!hidden)return {visible};
  const day=hidden.deadline;
  projectShopIncome(t,from,day,bankShop,monthClosed?state.day:null);
  let gap=mobilizationGap(t,hidden,projectCfg);
  if(gap&&cfg.allowExtraGold&&cfg.tmMode!=='save'){
   t.priorityMiss=[0];t.priorityMissDates=[[]];
   // A hidden purchase may use future cash budgets, but cannot schedule unshown top-ups before the cutoff.
   const funded=options(t,hidden,{...projectCfg,cashEarliest:monthEnd+DAY}).sort(compare)[0];
   const mob=mobilizationPlan(projectCfg,hidden);
   // A later Gold Tier milestone stays funded when the remaining budget can cover it.
   gap=funded.priorityMiss[0]?(mob.bundle?.units??mob.unitsRequired??cfg.tmPacks)*500+gap:cfg.goldMode==='gold'?0:funded.paidGold-t.paidGold;
  }
  return {day,gap,visible};
 }

 function futureMobilization(state,cutoff,monthClosed,pendingEvent){
  if(!nextMobilization||nextMobilization.deadline>cutoff)return;
  // Visible milestones take precedence over reserving for the unshown event.
  return {
   index:Math.max(mobilizationPriorities.at(-1).index,cfg.priorityOrder.indexOf('tmPackTargets')),
   day:nextMobilization.deadline,
   gaps:mobilizationPriorities.map(priority=>projectMobilization(state,cutoff,monthClosed,pendingEvent,false,priority).gap),
  };
 }

 function keepsMobilizationReserve(before,after,rank,decisionDay,monthClosed){
  const higher=mobilizationPriorities.filter(priority=>priority.index<rank);
  if(!higher.length)return true;
  const cutoff=decisionDay+PRIORITY_WINDOW;
  const visible=visibleMobilizations.some(event=>event.deadline>before.day&&event.deadline<=cutoff);
  if(!visible&&(!nextMobilization||nextMobilization.deadline>cutoff))return true;
  for(const priority of higher){
   const saved=projectMobilization(before,cutoff,monthClosed,null,visible,priority);
   const spent=projectMobilization(after,cutoff,monthClosed,null,visible,priority);
   for(let i=0;i<saved.visible.length;i++){
    if(spent.visible[i]!==saved.visible[i])return spent.visible[i]<saved.visible[i];
   }
   const difference=(spent.gap??0)-(saved.gap??0);
   if(difference)return difference<0;
  }
  return true;
 }

 const lastVisibleMobilization=visibleMobilizations.at(-1)?.deadline??-Infinity;
 const canBudgetLatePass=cfg.goldMode==='gold'&&nextMobilization?(day,pass)=>{
  if(day<=lastVisibleMobilization||nextMobilization.deadline>day+PRIORITY_WINDOW)return false;
  const rank=cfg.priorityOrder.indexOf(pass.priorityKey||'pass_'+pass.id);
  return mobilizationPriorities.some(priority=>priority.index<rank);
 }:undefined;

 function explainUnfundedPass({state,pass,mode,unavailable},ledger){
  if(unavailable)return unavailable;
  const before={...state,projection:true,cashLedger:ledger};
  const alternatives=passOptions(before,pass,cfg,true,canBudgetLatePass).filter(option=>option!==before);
  if(alternatives.length){
   const rank=cfg.priorityOrder?.indexOf(pass.priorityKey||'pass_'+pass.id)??-1;
   if(rank>=0&&alternatives.every(option=>!keepsMobilizationReserve(before,option,rank,before.day,false))){
    return 'The plan reserves Gold and Crystal Shop resources for higher-priority Total Mobilization.';
   }
   return 'This purchase could fit on its own. It remained unfunded when the planner compared the other goals.';
  }
  if(mode==='voucher')return 'The available vouchers and Crystal Shop exchanges cannot cover this voucher-only pass.';
  if(!cfg.allowExtraGold)return 'Owned resources and available Crystal Shop exchanges cannot cover this purchase.';
  const shopGold=Math.min(before.stock.g||0,Math.floor(before.c/35000))*500;
  const short=Math.max(0,pass.gold-before.g-shopGold);
  if(short){
   const needed=Math.ceil(short/525)*500;
   const caps=blockingGoldBudgets(cfg,ledger,before.day,needed);
   if(caps.length){
    const limits=caps.join(' and ');
    return 'The '+limits+' Gold '+(caps.length===1?'budget has':'budgets have')+
     ' too little room for the '+needed.toLocaleString('en-US')+' paid Gold needed by this date.';
   }
   return 'The remaining Gold budget cannot fit the required purchase before its deadline.';
  }
  return 'The available funding options cannot cover this purchase before its deadline.';
 }

 function bountyOutlook(s,event){
  const run=bountyRun(s,event),remaining=bountyDaysLeft(event,s.day),progress=event.progress;
  const futureStock=month(s.day)===month(event.deadline)?s.stock.s:cfg.capSilver;
  const futureCrystals=s.c+incomeBetween(cfg,s.day,event.deadline);
  let silverBudget=s.s+remaining*bountyData.blitz.silver+5000*Math.min(futureStock,Math.floor(futureCrystals/35000));
  let shots=s.bountyBullets+(progress?.bountyShots||0)+remaining*bountyDailyBullets;
  const gaps={},packBudget=silverBudget;
  for(const [index,pack] of bountyData.silverPacks.entries()){
   const id=index===0?'bountyII':'bountyIII';
   const bought=(index===0?progress?.bountyValueII:progress?.bountyValueIII)||0;
   const rank=cfg.priorityOrder.indexOf(id);
   if(rank>=0)gaps[rank]=Math.max(0,cfg[id]-bought-Math.floor(packBudget/pack.cost));
   const packs=Math.min(Math.max(0,pack.limit-bought),Math.floor(silverBudget/pack.cost));
   shots+=packs*pack.bullets;
   silverBudget-=packs*pack.cost;
  }
  for(const milestone of bountyLevels(cfg).slice(1)){
   const rank=cfg.priorityOrder.indexOf(bountyMilestoneId(milestone));
   if(rank>=0)gaps[rank]=Math.max(0,milestone.bullets-shots);
  }
  for(const [key,id,limit] of [['voucherV','bountyVoucherPacks',bountyData.voucherPack.dailyLimit],...bountyGoldPacks.map(p=>[p.key,p.id,p.limit])]){
   const rank=cfg.priorityOrder.indexOf(id);
   if(rank>=0)gaps[rank]=Math.max(0,(cfg[id]||0)-run[key]-remaining*limit);
  }
  return {day:event.deadline,gaps};
 }

 function priorityOutlook(s,day,limit,pending){
  const continuationLimit=limit;
  limit=Math.min(limit,scheduled.lastDay);
  if(!cfg.priorityOrder)return s;
  const result=copy(s),cacheKey=[s.glitterBasePurchased,s.c,s.s,s.g,JSON.stringify(s.cashLedger),s.v,s.a,s.k,s.bountyBullets,s.bountyFollowUp,JSON.stringify(s.bountyRun),s.pw,s.pa,s.pp,s.pm,s.tmLastMonth,s.tmLastEvent,s.monthlyPrepaid,JSON.stringify(s.resourceProgress),JSON.stringify(s.stock),JSON.stringify(s.weeklyCoverage),JSON.stringify(s.nextWeeklyRenewal)].join('|');const cached=forecastCache.get(cacheKey);
  if(pending.bounty&&pending.bounty.deadline<=limit)result.bountyOutlook=bountyOutlook(s,pending.bounty);
  if(vipGoals.length&&day<=limit&&(day<limit||!pending.vipClosed)){
   const forecast=copy(s);
   forecast.projection=true;
   projectShopIncome(forecast,day,limit,shopPriority>=0&&shopPriority<vipGoals[0].index,pending.monthClosed?day:null);
   let funds=vipFunds(forecast,cfg);
   for(const goal of vipGoals){
    while(vipShards(forecast,goal.route)<goal.required){
     const pack=nextVipPack(forecast,goal.route);
     if(!pack||pack[1]>funds)break;
     funds-=pack[1];
     advanceVipProgress(forecast,goal.route,pack);
    }
   }
   result.vipProgress=forecast.vipProgress;
  }
  result.nextMobilization=cached?cached.nextMobilization:futureMobilization(s,continuationLimit,pending.monthClosed,pending.event);
  if(cached){
   for(let i=0;i<cached.misses.length;i++){result.priorityMiss[i]+=cached.misses[i].length;result.priorityMissDates[i].push(...cached.misses[i]);}
   result.savingProgress=[...s.savingProgress,...cached.savings];
   return result;
  }
  const checkedPriorities=new Set();
  for(const id of cfg.priorityOrder){
   if(id==='shopMonthly'&&cfg.shopTargets){
     const shop=copy(s);
     shop.projection=true;
     let last=day;
     for(let end=monthLastDay(day);end<=limit;end=monthLastDay(end+DAY)){
      if(pending.monthClosed&&end===day)continue;
      projectShopIncome(shop,last,end,false);
      if(!projectShopMonth(shop)){
       result.priorityMiss[shopPriority]++;
       result.priorityMissDates[shopPriority].push(end);
      }
      last=end;
     }
     continue;
    }
   const mobilizationMilestone=isMobilizationMilestone(id);
   if(cfg.allowExtraGold&&cfg.goldMode!=='gold'&&((mobilizationMilestone&&cfg.tmMode!=='save')||id.startsWith('pass_')||id.startsWith('weapon')))continue;
   if(cfg.bountyGoal!=null&&(id==='bountyVoucherPacks'||id.startsWith('bountyGold')||(pending.bounty&&id.startsWith('bounty'))))continue;
   if(id==='glitterBase'&&s.glitterBasePurchased)continue;
   const name=mobilizationMilestone||id==='tmPackTargets'?'Total Mobilization':id==='bull'?'Bullseye':id.startsWith('bounty')&&!id.startsWith('bountyGold')?'Bounty Hunter':id.startsWith('glitter')?'Glittering Market':null;
   const group=mobilizationMilestone?'tm':id;
   if(checkedPriorities.size>=3&&!checkedPriorities.has(group))continue;
   const jobs=name?events.filter(ev=>ev.name===name&&!ev.skip&&(ev.deadline>day||ev===pending.event)&&ev.deadline<=limit).map(ev=>({day:ev.deadline,ev})):projectedPassJobs(s,id,day,limit,pending.passes);
   if(!jobs.length)continue;
   checkedPriorities.add(group);
   let t=copy(s),last=day;const pc={...cfg,priorityOrder:[id]};
   t.projection=true;
   if(name==='Total Mobilization')pc.tmProjection=id;
   if(name==='Bounty Hunter'&&cfg.bountyII!=null){
     pc.bountyII=id==='bountyII'?cfg.bountyII:0;
     pc.bountyIII=id==='bountyIII'?cfg.bountyIII:0;
    }
    if(name==='Bounty Hunter'&&cfg.bountyGoal!=null){
     pc.bountyGoal=/^bounty\d+$/.test(id)?Number(id.slice(6)):0;
     pc.bountyVoucherPacks=pc.bountyGoldPremium=pc.bountyGoldLuxury=0;
    }
     if(name==='Glittering Market'&&cfg.glitterPurchaseGoal!=null){
      pc.glitterProjection=id;
      pc.glitterMilestoneGoal=id.startsWith('glitterMilestone')?Number(id.slice('glitterMilestone'.length)):0;
      pc.glitterII=id==='glitterSix'?cfg.glitterII:0;
      pc.glitterIII=id==='glitterIII'?cfg.glitterIII:0;
      pc.glitterPackTargets=Object.fromEntries(Object.entries(cfg.glitterPackTargets||{}).filter(([key])=>id==='glitterPack_'+key));
      if(id==='glitterSix'||id==='glitterIII')pc.useGold=false;
     }else if(name==='Glittering Market'){
     const silverPackGoal=id==='glitterSix'||id==='glitterIII';
     pc.mr5=id==='glitter5';
     pc.mr4=id==='glitter4'||pc.mr5;
     pc.reward1000=id==='glitter1000';
     pc.glitterBuyGoal=id==='glitterBuy'?cfg.glitterBuyGoal:0;
     pc.glitterSaveGoal=id==='glitterSave'?cfg.glitterSaveGoal:0;
     pc.keepGlitterCoins=!!cfg.glitterSaveGoal||silverPackGoal||id.startsWith('glitterPack_');
     pc.glitterCustomGoal=id==='glitterCustom'?cfg.glitterCustomGoal:0;
     pc.glitterPackTargets=Object.fromEntries(Object.entries(cfg.glitterPackTargets||{}).filter(([key])=>id==='glitterPack_'+key));
     if(silverPackGoal){
      // Silver pack counts do not depend on spending Coins or buying any Gold packs.
      pc.useGold=false;
      pc.glitterGold200=pc.glitterGold500=pc.glitterGold1000=0;
      if(id==='glitterSix')pc.glitterIII=0;
      else pc.glitterII=0;
     }
    }
    t.priorityMiss=[0];t.priorityMissDates=[[]];t.savingPriority=id==='glitterSave'||id==='glitterBase'?0:-1;t.savingProgress=[];
   for(const job of jobs){
    if(cfg.shopTargets){
     const bankTargets=shopPriority>=0&&shopPriority<cfg.priorityOrder.indexOf(id);
     projectShopIncome(t,last,job.day,bankTargets,pending.monthClosed?day:null);
    }else for(let d=last+DAY;d<=job.day;d+=DAY){t.day=d;t.c+=incomeUnits(cfg,d);if(month(d)!==t.month){t.month=month(d);t.stock={s:cfg.capSilver,g:cfg.capGold,v:cfg.capVoucher,pw:2,pa:4,pp:2};}if(month(d+DAY)!==month(d)){const units=Math.min(t.stock.v+t.stock.g,Math.floor(t.c/35000)),v=Math.min(units,t.stock.v),g=units-v;t.c-=units*35000;t.v+=v;t.g+=g*500;t.stock.v-=v;t.stock.g-=g;}}
    if(job.ev&&name==='Bounty Hunter'&&cfg.bountyGoal!=null){
     const days=bountyDaysLeft(job.ev,last);
     t.bountyBullets+=days*bountyDailyBullets;
     t.s+=days*bountyData.blitz.silver;
    }
    if(job.ev&&name==='Glittering Market')t.k+=futureCoins(job.ev,last);
    if(job.ev&&cfg.dailyAmmo&&name==='Bullseye')t.a+=futureAmmo(job.ev,last);
    const choices=job.ev?options(t,job.ev,pc):job.p.frequency==='30 days'&&t.monthlyPrepaid===job.day?[t]:passOptions(t,job.p,pc);choices.sort(compare);t=choices[0];last=job.day;
     if(id==='glitterBase'&&t.glitterBasePurchased)break;
   }
    const index=cfg.priorityOrder.indexOf(id);
    result.priorityMiss[index]+=t.priorityMiss[0]||0;
    result.priorityMissDates[index].push(...(t.priorityMissDates[0]||[]));
    if(id==='glitterSave'||id==='glitterBase')result.savingProgress=[...s.savingProgress,...t.savingProgress];
  }
  forecastCache.set(cacheKey,{
   nextMobilization:result.nextMobilization,
   misses:result.priorityMissDates.map((dates,i)=>dates.slice(s.priorityMissDates[i].length)),
   savings:result.savingProgress.slice(s.savingProgress.length)
  });return result;
 }
 function projectedPassJobs(state,id,day,limit,pending){
  const matchingPass=p=>(p.priorityKey||'pass_'+p.id)===id;
  const weeklyId=id.startsWith('pass_')?id.slice(5):'';
  const shiftedDue=state.nextWeeklyRenewal?.[weeklyId];
  if(shiftedDue!=null){
   const jobs=[];
   for(let due=shiftedDue;due<=limit;due+=7*DAY){
    if(due>day||(due===day&&pending?.some(matchingPass)))jobs.push({day:due,p:passes.shiftedWeeklyPass(weeklyId,due)});
   }
   return jobs;
  }
  return passes.items.filter(p=>matchingPass(p)&&(p.day>day||pending?.includes(p))&&p.day<=limit).map(p=>({day:p.day,p}));
 }
 function settlePastDecisions(candidates,day){
  if(!cfg.priorityOrder||candidates.length<2)return candidates;
  let earliest=earliestDifferentOutcome(candidates);
  while(earliest+PRIORITY_WINDOW<day){
   const cutoff=earliest+PRIORITY_WINDOW;
   const close=monthLastDay(day);
   const openShopMonth=shopPriority>=0&&month(cutoff)===month(day)&&day<close&&close<=monthEnd;
   let preferred;
   if(openShopMonth){
    // Account for the unpaid part of a monthly commitment already underway at the cutoff.
    const income=incomeBetween(cfg,day,close);
    const ranked=candidates.map(state=>{
     const cost=Object.entries(monthlyNeeds(state,cfg)).reduce((sum,[key,count])=>sum+count*monthlyItems[key].cost*7,0);
     if(state.c+income>=cost)return {state,score:state};
     const score=copy(state);
     score.day=cutoff;
     recordPriority(score,cfg,'shopMonthly',false);
     return {state,score};
    });
    preferred=ranked.reduce((best,entry)=>priorityThrough(entry.score,best.score,cutoff)<0?entry:best).state;
   }else preferred=candidates.reduce((best,state)=>priorityThrough(state,best,cutoff)<0?state:best);
   // Lock the result at the old deadline, keeping alternatives for newer ones.
   candidates=candidates.filter(state=>priorityThrough(state,preferred,earliest)===0);
   earliest=earliestDifferentOutcome(candidates);
  }
  return candidates;
 }
 function prune(next,day,pending={}){
  forecastCache.clear();
  next=settlePastDecisions(next,day);
  const unique=new Map();
  for(const s of next){const key=[s.glitterBasePurchased,s.c,s.s,s.g,s.extraGold,s.paidGold,JSON.stringify(s.cashLedger),s.v,s.a,s.k,s.bountyBullets,s.bountyFollowUp,JSON.stringify(s.bountyRun),s.stock.s,s.stock.g,s.stock.v,s.pw,s.pa,s.pp,s.pm,s.stock.pw,s.stock.pa,s.stock.pp,s.stock.d,s.monthlyPrepaid,JSON.stringify(s.resourceProgress),s.tmLastMonth,s.tmLastEvent,s.vipMask,s.passMet,s.passMiss,s.passGold,s.miss,s.monthMiss,s.goals,s.mr,(s.priorityMiss||[]).join(','),JSON.stringify(s.priorityMissDates||[]),JSON.stringify(s.weeklyCoverage),JSON.stringify(s.nextWeeklyRenewal)].join('|');const previous=unique.get(key);if(!previous||compare(s,previous)<0)unique.set(key,s);}
  next=Array.from(unique.values());
  if(next.length<=width)return next;
  if(cfg.allowExtraGold&&next.length>width*2){const ranked=next.slice().sort(compare).slice(0,width);const liquid=next.slice().sort((a,b)=>(b.c/7+b.g*10+b.v*5000)-(a.c/7+a.g*10+a.v*5000)||compare(a,b)).slice(0,width);next=[...new Set([...ranked,...liquid])];}
  const earliest=cfg.priorityOrder?earliestDifferentOutcome(next):Infinity;
  // Look forward from this decision. Keep a lane for the oldest open decision
   // so the longer forecast cannot displace an outcome beyond its own window.
  const limit=Math.min(nextMobilization?.deadline??scheduled.lastDay,day+PRIORITY_WINDOW);
   const olderLimit=Math.min(limit,earliest+PRIORITY_WINDOW);
  for(const s of next){s.predicted=cfg.priorityOrder?0:outlook(s,day);s.priorityForecast=priorityOutlook(s,day,limit,pending);}
  const ranked=(a,b)=>(cfg.shopTargets?0:a.monthMiss-b.monthMiss)||priorityDifference(a.priorityForecast||a,b.priorityForecast||b)||priorityDifference(a,b)||(a.miss+a.predicted)-(b.miss+b.predicted)||compare(a,b);
  next.sort(ranked);const seen=new Set(),chosen=[];
  function add(s){if(!seen.has(s)){seen.add(s);chosen.push(s);}}
  // Preserve liquid alternatives as well as the best goal score, so the monthly commitment can be met without premature purchases.
  for(const s of next){add(s);if(chosen.length>=width/2)break;}
  // Do not prune away funded Silver-first paths just because a Gold-funded path has more cash.
  next.sort(olderLimit<limit?(a,b)=>priorityThrough(a.priorityForecast,b.priorityForecast,olderLimit)||compare(a,b):compare);
  for(const s of next){add(s);if(chosen.length>=width*3/4)break;}
  if(cfg.priorityOrder){
   const protectedCount=Math.min(2,cfg.priorityOrder.length);
   const topGoals=(a,b)=>priorityThrough(a.priorityForecast||a,b.priorityForecast||b,limit,protectedCount);
   const mobilizationCapacity=s=>s.g+Math.min(s.v,20)*500+Math.min(s.stock.g,Math.floor(s.c/35000))*500;
   // Keep stock-rich paths even when their lower-priority outcomes look worse.
   next.sort((a,b)=>topGoals(a,b)||mobilizationCapacity(b)-mobilizationCapacity(a)||b.c-a.c||ranked(a,b));
   for(const s of next){add(s);if(chosen.length>=Math.ceil(width*7/8))break;}
  }
  next.sort((a,b)=>cfg.priorityOrder?(b.c/7+b.g*10+b.v*5000)-(a.c/7+a.g*10+a.v*5000)||ranked(a,b):a.miss-b.miss||b.c-a.c||ranked(a,b));
  for(const s of next){add(s);if(chosen.length>=width)break;}
  return chosen;
 }
 for(let day=begin;day<=monthEnd;day+=DAY){
  if(onProgress)onProgress({date:iso(day),percent:Math.round((day-begin)/(monthEnd-begin+DAY)*100)});
  const ev=events.find(x=>day>=Math.max(begin,x.start)&&day<=x.deadline)||{start:-1,current:false};
  for(const s of states){s.day=day;for(const header of scheduled.weeklyHeaders||[])if(day===header.start||(day===begin&&day>header.start&&day<=header.end))log(s,{date:iso(day),type:'week',title:header.title,weekPasses:header.passes,seasonNumber:header.seasonNumber,isSeason:header.isSeason,detail:header.detail,start:iso(header.start),end:iso(header.end)});daily(s,day,cfg,day===begin,ev);for(const marker of scheduled.markers)if(day===marker.start||(day===begin&&day>marker.start&&day<marker.start+7*DAY))log(s,{date:iso(day),type:'schedule',title:marker.title,detail:marker.detail});}
  const due=events.find(x=>x.deadline===day);
  const duePasses=passes.items.filter(p=>p.day===day);
  if(cfg.weeklyBundleStart){
   for(const id of voucherWeeklyIds){
    if(!duePasses.some(pass=>pass.id===id)&&states.some(state=>state.nextWeeklyRenewal?.[id]===day)){
     duePasses.push(passes.shiftedWeeklyPass(id,day));
    }
   }
  }
  for(const p of passes.items.filter(p=>p.early===day&&p.day>day))states=prune(states.flatMap(s=>passOptions(s,p,cfg,true,canBudgetLatePass)),day,{event:due,passes:duePasses});
  for(const [index,p] of duePasses.entries())states=prune(states.flatMap(s=>p.frequency==='30 days'&&s.monthlyPrepaid===p.day?[s]:passOptions(s,p,cfg,false,canBudgetLatePass)),day,{event:due,passes:duePasses.slice(index+1)});
  if(cfg.bountyGoal!=null&&ev.name==='Bounty Hunter'&&!ev.skip&&day<=ev.end){
   const choices=states.flatMap(s=>bountyDayOptions(s,ev,cfg));
   if(choices.length>states.length)states=prune(choices,day,{bounty:ev,event:due});
  }
  if(due)states=prune(states.flatMap(s=>options(s,due,cfg)),day);
  const close=monthLastDay(day),early=close-2*DAY;
  if(cfg.shopTargets&&close<=monthEnd){const choices=[];for(const s of states){choices.push(s);const needs=monthlyNeeds(s,cfg),cost=Object.entries(needs).reduce((sum,[k,n])=>sum+n*monthlyItems[k].cost*7,0);if(cost>0&&cost<=s.c){const t=copy(s);for(const [k,n] of Object.entries(needs))monthlyBuy(t,k,n,cfg);choices.push(t);}}if(choices.length>states.length)states=prune(choices,day);}
  if(!cfg.shopTargets&&day>=early&&month(day+DAY)===month(day)){
   const earlyChoices=[];
   for(const s of states){earlyChoices.push(s);if(s.stock.v+s.stock.g>0&&(s.stock.v+s.stock.g)*35000<=s.c){const t=copy(s);buy(t,'voucher',t.stock.v,'Early monthly buyout, with a buffer before reset.');buy(t,'gold',t.stock.g,'Early monthly buyout, with a buffer before reset.');log(t,{date:iso(day),type:'monthly_complete',title:'Monthly buyout complete',detail:'All monthly Gold and vouchers are bought ahead of reset.'});earlyChoices.push(t);}}
   states=prune(earlyChoices,day);
  }
  const monthClosed=month(day+DAY)!==month(day);
  if(monthClosed)states=prune(states.flatMap(s=>monthClose(s,cfg)),day,{monthClosed});
  for(const goal of vipGoals){
   const {route,index,required}=goal;
   const choices=states.slice();
   for(const original of states){
    let current=original;
    while(vipShards(current,route)<required){
     const pack=nextVipPack(current,route);
     const bought=pack&&buyVipPack(current,route,pack,cfg);
     if(!bought)break;
     if(!keepsMobilizationReserve(current,bought,index,day,monthClosed)){
      current.vipReserveDay={...current.vipReserveDay,[route.key]:day};
      break;
     }
     // Keep every affordable prefix and the option to save the Gold.
     choices.push(bought);
     current=bought;
    }
   }
   if(choices.length>states.length)states=prune(choices,day,{monthClosed,vipClosed:true});
  }
 }
 for(const state of states)finishVipGoals(state,vipRoutes,cfg);
 let best;
 if(nextMobilization){
  const cutoff=monthEnd+PRIORITY_WINDOW,monthClosed=monthEnd===monthLastDay(monthEnd);
  const ranked=states.map(state=>({state,order:{...state,nextMobilization:futureMobilization(state,cutoff,monthClosed)}}));
  ranked.sort((a,b)=>compare(a.order,b.order));
  best=ranked[0].state;
 }else{
  states.sort(compare);
  best=states[0];
 }
 const rows=[];for(let p=best.log;p;p=p.prev)rows.push(p.row);rows.reverse();
 if(cfg.shopTargets&&!cfg.allowExtraGold)repairUnusedResources(rows,best,cfg,events,passes,keepsMobilizationReserve);
 for(const row of rows){
  const context=cfg.passShortfalls.get(row);
  if(context)row.shortfallReason=explainUnfundedPass(context,best.cashLedger);
 }
 if(cfg.goldMode==='gold'){const spread=spreadGoldPurchases(rows,cfg);rows.splice(0,rows.length,...spread);}
 if(cfg.earlyPurchases){const advanced=advancePurchases(rows,cfg);rows.splice(0,rows.length,...advanced);}
 if(cfg.pass_takeAll){
  const coverage=weeklyBundleCoverage(cfg,begin);
  for(const row of rows){
   if(row.type!=='pass'||row.passId!=='takeAll'||row.status!=='Met')continue;
   const day=date(row.date);
   for(const id of individualWeeklyPassIds)coverage[id]=Math.max(day,coverage[id])+7*DAY;
   row.coverageUntil=iso(Math.min(...Object.values(coverage)));
   row.weeklyCoverageUntil=Object.fromEntries(Object.entries(coverage).map(([id,until])=>[id,iso(until)]));
  }
 }
 alignVipPacks(rows,cfg,monthEnd);
 // Attach each milestone to the pack that actually reaches it after purchase dates are final.
 for(const route of vipRoutes){
  const milestones=rows.filter(row=>row.type==='vip_goal'&&row.status==='Met'&&row.vipSurvivor===route.key);
  for(const row of milestones)rows.splice(rows.indexOf(row),1);
  let shards=route.shards;
  for(const pack of rows.filter(row=>row.type==='vip_pack'&&row.vipSurvivor===route.key)){
   const after=shards+pack.vipShards;
   const completed=milestones.filter(row=>shards<survivorStarShards[row.vipStar]&&after>=survivorStarShards[row.vipStar]);
   if(completed.length)rows.splice(rows.indexOf(pack)+1,0,...completed.map(row=>({...row,date:pack.date,balance:{...pack.balance}})));
   shards=after;
  }
 }
 const energyLootRewards=addEnergyLootRewards(rows,cfg,best);
 const misses=best.miss-rows.filter(row=>row.type==='event'&&row.status==='Saving'&&row.glitterBaseGoal).length;
 return {rows,energyLootRewards,vipProgress:best.vipProgress,priorityMiss:best.priorityMiss,priorityMissDates:best.priorityMissDates,priorityOrder:cfg.priorityOrder,passMisses:best.passMiss,passPurchases:best.passMet,passGold:best.passGold,passScheduleNotes:passes.notes,extraGold:best.extraGold,paidGold:best.paidGold,bonusGold:best.bonusGold,cashPurchases:best.cashLedger,goldAcquisitions:rows.filter(r=>r.type==='acquire_gold').length,optionalGoldUsed:best.optionalGoldUsed,end:balance(best),misses:misses+rows.filter(r=>r.type==='warning').length,eventMisses:misses-best.passMiss,monthlyPurchasesMissed:best.monthMiss,goals:best.goals,mr:best.mr+best.mobilizationMR,events,stock:best.stock};
}
root.CrystalEngine={defaultPriorityOrder,wasDefaultPriorityOrder,normalizePriorities,plan,date,iso,names,schedule,weekDate,mobilizationBundle,mobilizationRewards,incomeUnits,incomeBetween,passSchedule,priorityGoals,overlordAvailable,vipProgress,vipStars,eventProgressPacks};
})(typeof self!=='undefined'?self:globalThis);
