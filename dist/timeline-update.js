/* Reconcile checked timeline actions against the inventory that started the plan. */
(function(root){
'use strict';
const engine=root.CrystalEngine,DAY=86400000,RESET_UTC=2*60*60*1000;
const inventory={
 amethyst:['crystals','Amethyst Crystal'],gold:['gold','Gold Bricks'],silver:['silver','Silver Bricks'],
 ammo:['ammo','Bullseye Ammo'],coins:['coins','Glitter Coins'],bountyBullets:['bountyBullets','Bounty Bullets'],
 weeklyTakeAll:['weeklyTakeAll','Weekly Take All Voucher'],
 advancedPass:['advancedPass','Advanced Battle Pass Voucher I'],premiumPass:['premiumPass','Premium Battle Pass Voucher I'],
 monthlyPass:['monthlyPass','Monthly Pass Voucher'],vouchers:['vouchers','Mobilization Pack Voucher'],
};
const shop={
 shopGold:['gold',24,'Gold Bricks'],shopWeeklyTakeAll:['weeklyTakeAll',2,'Weekly Take All Voucher'],
 shopAdvancedPass:['advancedPass',4,'Advanced Battle Pass Voucher I'],shopPremiumPass:['premiumPass',2,'Premium Battle Pass Voucher I'],
 shopSilver:['silver',50,'Silver Bricks'],shopVouchers:['voucher',20,'Mobilization Pack Voucher'],shopDiamonds:['diamonds',80,'Diamonds'],
};
const weeklyPassIds=['core','parts','components','exp','coin'];
const passIds=['monthly',...weeklyPassIds];
const collectionTypes=new Set(['income','coin_income','ammo_income','bounty_income']);
const eventProgressFields={
 'Bounty Hunter':{field:'bountyCurrentProgress',key:'bountyShots',rowKey:'bountyBulletsShot',label:'Bounty Bullets Used'},
 'Glittering Market':{field:'glitterCurrentCoinsBought',key:'coinsBought',label:'Glitter Coins Bought'},
 'Bullseye':{field:'bullCurrentRound',key:'roundsFinished',label:'Current Round',max:20,offset:1},
 'Total Mobilization':{field:'mobCurrentCouponsBought',key:'couponsBought',rowKey:'couponsPurchased',label:'Coupons Bought'},
};
const marketBases=Object.fromEntries(['enchantedFungus','dualPropeller']
 .map(id=>[id,root.ShopData.glitter.purchases[id]]));
const glitter=root.ShopData.glitter;
const glitterPackCoins={valueII:glitter.silverPacks[0].coins,valueIII:glitter.silverPacks[1].coins,
 ...Object.fromEntries(glitter.goldPacks.map(({coins})=>['gold'+coins,coins]))};
const eventProgressLimit=999999;
const progressFields=Object.values(eventProgressFields);
const progressScope=position=>position.eventStart?position.event+'@'+position.eventStart:'';
const bountyPackCounters={valueII:'bountyValueII',valueIII:'bountyValueIII',goldPremium:'bountyGoldPremium',goldLuxury:'bountyGoldLuxury',voucherV:'bountyVoucherPacks'};
const bountyDailyLimits={goldPremium:1,goldLuxury:1,voucherV:3};
const dailyGoldKeys={bountyGoldPremium:'goldPremium',bountyGoldLuxury:'goldLuxury'};
const eventPacks=new Map(Object.values(engine.eventProgressPacks).flat().map(pack=>[String(pack.id),pack]));
const mobilizationPacks=root.ShopData.mobilization.goldPacks;
const mobilizationVoucherLimit=mobilizationPacks.reduce((total,pack)=>total+pack.limit*pack.cost/500,0);
const datePattern=/^\d{4}-\d\d-\d\d$/;
const within=(value,limit)=>Math.max(0,Math.min(limit,Math.floor(Number(value)||0)));
const progressValue=(item,value)=>within(Number(value)-(item.offset||0),item.max??eventProgressLimit);
const coinsFromGlitterPacks=packs=>Object.entries(glitterPackCoins).reduce((total,[id,coins])=>total+(packs?.[id]||0)*coins,0);
const glitterCoinsBought=progress=>progress?.coinsBought??((progress?.freeCoins||0)+coinsFromGlitterPacks(progress));
function addToRecordedGlitterCoins(progress,coins){
 if(progress.coinsBought!=null)progress.coinsBought=within(progress.coinsBought+coins,eventProgressLimit);
}
const daysField=id=>id==='monthly'?'monthlyDaysLeft':'weeklyDays_'+id;
const mallPassSelected=(settings,id)=>passIds.includes(id)&&!!(settings['pass_'+id]||(id!=='monthly'&&settings.pass_takeAll));
const monday=day=>day-((new Date(day).getUTCDay()+6)%7)*DAY;
const month=value=>value.slice(0,7);
const gameDate=(now=Date.now())=>new Date(now-RESET_UTC).toISOString().slice(0,10);
const nextGameReset=(now=Date.now())=>engine.date(gameDate(now))+DAY+RESET_UTC;

const eventPackLimit=pack=>Object.hasOwn(dailyGoldKeys,pack.id)?1:pack.limit;
function bountyDayIndex(progress,day){
 if(!datePattern.test(day)||!datePattern.test(progress?.start))return -1;
 const index=(Date.parse(day+'T00:00:00Z')-Date.parse(progress.start+'T00:00:00Z'))/DAY;
 return index>=0&&index<6?index:-1;
}
function bountyGoldHistory(progress){
 const history=Object.fromEntries(Object.entries(progress.bountyDailyPacks||{})
  .filter(([day])=>bountyDayIndex(progress,day)>=0)
  .map(([day,counts])=>[day,Object.fromEntries(Object.values(dailyGoldKeys)
   .filter(key=>counts?.[key]!=null).map(key=>[key,within(counts[key],1)]))]));
 const legacy=progress.bountyPacksDate;
 for(const key of Object.values(dailyGoldKeys)){
  if(bountyDayIndex(progress,legacy)<0||!progress.bountyPacksToday?.[key]||history[legacy]?.[key]!=null)continue;
  (history[legacy]??={})[key]=1;
 }
 return history;
}
function eventPackValue(progress,id,day){
 const pack=eventPacks.get(String(id));
 if(!pack||!progress)return 0;
 const key=dailyGoldKeys[id];
 if(!key)return within(typeof pack.id==='number'?progress.mobilizationPacks?.[id]:progress[id],pack.limit);
 const elapsed=bountyDayIndex(progress,day);
 if(elapsed<0)return 0;
 const history=bountyGoldHistory(progress);
 if(history[day]?.[key]!=null)return history[day][key];
 const recorded=Object.entries(history).filter(([,counts])=>Object.hasOwn(counts,key));
 const unknownBought=(progress[id]||0)-recorded.reduce((count,[,counts])=>count+counts[key],0);
 const unknownEarlier=elapsed-recorded.filter(([date])=>date<day).length;
 // An undated purchase can only be assigned to today when it cannot fit in earlier days.
 return within(unknownBought-unknownEarlier,1);
}
function projectBountyDay(progress,day){
 if(bountyDayIndex(progress,day)<0||!progress.bountyDailyPacks?.[day])return;
 const counts=Object.fromEntries(Object.entries(dailyGoldKeys).map(([id,key])=>[key,eventPackValue(progress,id,day)]));
 counts.voucherV=progress.bountyPacksDate===day?(progress.bountyPacksToday?.voucherV||0):0;
 progress.bountyPacksDate=day;
 progress.bountyPacksToday=counts;
}
function setEventPackValue(progress,id,day,value){
 const pack=eventPacks.get(String(id));
 if(!pack)return;
 const count=within(value,eventPackLimit(pack)),key=dailyGoldKeys[id];
 if(key){
  if(bountyDayIndex(progress,day)<0)return;
  const prior=eventPackValue(progress,id,day);
  const history=bountyGoldHistory(progress);
  (history[day]??={})[key]=count;
  progress.bountyDailyPacks=history;
  progress[id]=within((progress[id]||0)+count-prior,pack.limit);
  if(!progress.bountyPacksDate||day>=progress.bountyPacksDate)projectBountyDay(progress,day);
 }else if(typeof pack.id==='number'){
  (progress.mobilizationPacks??=[0,0,0,0,0])[id]=count;
 }else{
  progress[id]=count;
  if(id==='bountyVoucherPacks'&&progress.bountyPacksToday)progress.bountyPacksToday.voucherV=Math.min(count,progress.bountyPacksToday.voucherV||0);
 }
}

function scheduleThrough(settings,today){
 const week=monday(engine.date(today)),start=monday(engine.date(settings.asOf));
 return engine.schedule({...settings,weeks:Math.max(settings.weeks,Math.round((week-start)/(7*DAY))+1)});
}
function positionAt(settings,today){
 const week=monday(engine.date(today));
 const schedule=scheduleThrough(settings,today);
 const slot=schedule.weeklyHeaders?.find(header=>header.start===week)?.position;
 const event=schedule.events.find(item=>item.weekStart===week);
 const position=slot||{passSeason:0,seasonTiming:'none',phaseWeek:1,event:null,nextSeasonDate:'unknown'};
 return {
  ...position,event:position.event||settings.event,asOf:today,
  eventStart:event?engine.iso(event.start):null,eventEnd:event?engine.iso(event.end):null,
  seasonStart:position.seasonTiming.startsWith('week')?engine.iso(week-(Number(position.seasonTiming.slice(4))-1)*7*DAY):null,
 };
}

function readActivity(value,day){
 try{
  const saved=JSON.parse(value);
  const passes=Object.fromEntries(Object.entries(saved.passes||{}).filter(([key,end])=>
   /^[A-Za-z0-9_]+@\d{4}-\d\d-\d\d$/.test(key)&&typeof end==='string'&&/^\d{4}-\d\d-\d\d$/.test(end)));
  const counters={ammoPacks:5,valueII:6,valueIII:15,gold200:5,gold500:2,gold1000:2,mythics:5,freeCoins:360,
   coinsSpent:eventProgressLimit,ammoUsed:eventProgressLimit,couponsSpent:eventProgressLimit,couponsOnHand:eventProgressLimit,
   bountyValueII:6,bountyValueIII:6,bountyGoldPremium:6,bountyGoldLuxury:6,bountyVoucherPacks:18};
  for(const {key,max} of progressFields)counters[key]=max??eventProgressLimit;
  const progress=saved.progress;
  const event=progress&&datePattern.test(progress.start)?
   {start:progress.start,...Object.fromEntries(Object.entries(counters).map(([key,limit])=>[key,within(progress[key],limit)]))}:null;
  if(event&&datePattern.test(progress.bountyPacksDate)&&progress.bountyPacksDate>=event.start){
   event.bountyPacksDate=progress.bountyPacksDate;
   event.bountyPacksToday=Object.fromEntries(Object.entries(bountyDailyLimits).map(([key,limit])=>[key,within(progress.bountyPacksToday?.[key],limit)]));
  }
  if(event){
   const history=bountyGoldHistory(progress);
   if(Object.keys(history).length)event.bountyDailyPacks=history;
   projectBountyDay(event,day);
   if(progress.coinsBought==null)delete event.coinsBought;
   if(progress.coinsSpent==null)delete event.coinsSpent;
   if(progress.freeCoins==null)delete event.freeCoins;
   if(progress.roundsFinished==null)delete event.roundsFinished;
   if(Object.hasOwn(marketBases,progress.glitterBasePurchased))event.glitterBasePurchased=progress.glitterBasePurchased;
   if(Array.isArray(progress.mobilizationPacks))event.mobilizationPacks=mobilizationPacks.map((pack,index)=>within(progress.mobilizationPacks[index],pack.limit));
   event.mobilizationVouchersUsed=within(progress.mobilizationVouchersUsed,mobilizationVoucherLimit);
  }
  const tmLastMonth=Number.isInteger(saved.tmLastMonth)?saved.tmLastMonth:null;
  const tmLastEvent=typeof saved.tmLastEvent==='string'&&datePattern.test(saved.tmLastEvent)?saved.tmLastEvent:null;
  const energyPaid=Object.fromEntries(Object.entries(saved.energyPaid||{}).filter(([key])=>datePattern.test(key))
   .map(([key,paid])=>[key,within(paid,10000000)]).filter(([,paid])=>paid>0));
  const glitterBasesBought=Array.isArray(saved.glitterBasesBought)?
   [...new Set(saved.glitterBasesBought.filter(id=>typeof id==='string'&&Object.hasOwn(marketBases,id)))]:[];
  if(event?.glitterBasePurchased&&!glitterBasesBought.includes(event.glitterBasePurchased))glitterBasesBought.push(event.glitterBasePurchased);
  return {passes,progress:event,tmLastMonth,tmLastEvent,energyPaid,glitterBasesBought};
 }catch{return {passes:{},progress:null,tmLastMonth:null,tmLastEvent:null,energyPaid:{},glitterBasesBought:[]};}
}

function reviewRows(settings,rows,display,today){
 const values=Object.fromEntries(Object.entries(inventory).map(([field,[balance]])=>[balance,Number(settings[field])||0]));
 const ledger=new Map();
 let before=values;
 for(const row of rows){
  if(row.date>today)break;
  const delta=Object.fromEntries(Object.keys(values).map(key=>[key,(row.balance[key]||0)-(before[key]||0)]));
  ledger.set(row,{row,delta});
  before=row.balance;
 }
 return display.filter(row=>row.date<=today).map(row=>{
  const entries=(row.reviewRows||[]).map(raw=>ledger.get(raw)).filter(Boolean);
  const automatic=collectionTypes.has(row.type);
  const actionable=!automatic&&entries.some(({row:raw,delta})=>Object.values(delta).some(Boolean)||raw.type==='cash_purchase'||
   raw.type==='event'&&(raw[eventProgressFields[raw.event]?.rowKey]>0||raw.coinsSpent>0||raw.ammoUsed>0||raw.couponsSpent>0)||
   raw.status==='Met'&&(['pass','vip_pack'].includes(raw.type)||raw.type==='event'&&raw.paymentPlan?.some(order=>order.method==='cash')));
  return {row,entries,actionable,automatic};
 });
}

function expiryFromCount(asOf,value){
 return value===''||value==null?0:engine.date(asOf)+(Number(value)+1)*DAY;
}

function passInstance(row,position){
 if(!row.passId||row.coverageUntil)return null;
 if(row.availableUntil)return {key:row.passId+'@'+row.availableFrom,end:row.availableUntil};
 if(!row.availableFrom)return null;
 const pass=root.ShopData.passes.find(item=>item.id===row.passId);
 if(pass?.frequency==='Season'&&position.seasonStart&&row.date>=position.seasonStart){
  return {key:row.passId+'@'+position.seasonStart,end:engine.iso(engine.date(position.seasonStart)+55*DAY)};
 }
 const duration=row.passId.startsWith('seasonPack')?4:pass?.frequency==='Release'?7:pass?.frequency==='Event'?6:null;
 return duration===null?null:{key:row.passId+'@'+row.availableFrom,end:engine.iso(engine.date(row.availableFrom)+duration*DAY)};
}

function collectBountyProgress(progress,row,today){
 const purchases={...row.bountyPacks,voucherV:row.bountyVoucherPacks||0};
 for(const [key,field] of Object.entries(bountyPackCounters)){
  const count=purchases[key]||0;
  if(!count)continue;
  if(Object.hasOwn(dailyGoldKeys,field)){
   setEventPackValue(progress,field,row.date,1);
   continue;
  }
  progress[field]=(progress[field]||0)+count;
  if(row.date!==today||!Object.hasOwn(bountyDailyLimits,key))continue;
  if(progress.bountyPacksDate!==today){
   progress.bountyPacksDate=today;
   progress.bountyPacksToday={};
  }
  const perDay=progress.bountyPacksToday;
  perDay[key]=(perDay[key]||0)+count;
 }
}

function collectReview(settings,review,selected,today){
 const position=positionAt(settings,today);
 const day=engine.date(today),start=engine.date(settings.asOf),sameWeek=monday(day)===monday(start);
 const values=Object.fromEntries(Object.keys(inventory).map(field=>[field,Number(settings[field])||0]));
 const remaining=Object.fromEntries(Object.entries(shop).map(([field,[,cap]])=>[field,month(today)===month(settings.asOf)?settings[field]??cap:cap]));
 const shopFields=Object.fromEntries(Object.entries(shop).map(([field,[item]])=>[item,field]));
 const expires=Object.fromEntries(passIds.map(id=>[id,expiryFromCount(settings.asOf,settings[daysField(id)])]));
 const carry=readActivity(JSON.stringify(settings.completedActions||{}));
 carry.passes=Object.fromEntries(Object.entries(carry.passes).filter(([,end])=>end>=today));
 const energyWindow=position.event==='Total Mobilization'&&position.eventStart<=today&&today<=position.eventEnd?position.eventStart:null;
 const previousPaid=energyWindow?carry.energyPaid[energyWindow]||0:0;
 carry.energyPaid=previousPaid?{[energyWindow]:previousPaid}:{};
 if(settings.tmMode==='save'&&settings.finished==='yes'){
  const event=engine.schedule(settings).events.find(item=>item.current&&item.name==='Total Mobilization'&&item.start<=start&&start<=item.end);
  if(event)carry.tmLastEvent=engine.iso(event.start);
 }
 const activeProgress=position.eventStart&&today>=position.eventStart&&today<=position.eventEnd?eventProgressFields[position.event]:null;
 const activeMarket=activeProgress&&position.event==='Glittering Market';
 if(!activeProgress||carry.progress?.start!==position.eventStart)carry.progress=null;
 if(carry.progress&&settings.currentEventStatus==='none'){
  if(!activeMarket)delete carry.progress[activeProgress.key];
  for(const key of ['mythics','ammoUsed','couponsSpent','couponsOnHand'])delete carry.progress[key];
 }
 if(carry.progress?.bountyPacksDate&&carry.progress.bountyPacksDate!==today){
  delete carry.progress.bountyPacksDate;
  delete carry.progress.bountyPacksToday;
 }
 if(activeMarket&&carry.progress?.freeCoins==null){
  const days=Math.max(0,Math.min(6,(start-engine.date(position.eventStart))/DAY+1));
  const progress=carry.progress??={start:position.eventStart};
  progress.freeCoins=days*glitter.dailyCoins.quantity;
 }
 const startingInEvent=activeProgress&&settings.asOf>=position.eventStart&&settings.asOf<=position.eventEnd;
 let entered=startingInEvent?settings[activeProgress.field]:null;
 if(startingInEvent&&position.event==='Bullseye'&&entered==null&&settings.bullCurrentRounds!=null&&settings.bullCurrentRounds!==''){
  entered=Number(settings.bullCurrentRounds)+1;
 }
 let currentEventStatus='none';
 if(startingInEvent){
  const hasProgress=entered!=null&&entered!==''||carry.progress?.[activeProgress.key]>0;
  currentEventStatus=settings.currentEventStatus??(settings.finished==='yes'?'complete':hasProgress?'partial':'none');
  if(currentEventStatus==='partial'&&entered!=null&&entered!==''){
   const progress=carry.progress??={start:position.eventStart};
   progress[activeProgress.key]=progressValue(activeProgress,entered);
  }
  const legacyCoinsSpent=activeMarket?settings.glitterCurrentProgress:null;
  if(currentEventStatus==='partial'&&legacyCoinsSpent!=null&&legacyCoinsSpent!==''){
   const progress=carry.progress??={start:position.eventStart};
   progress.coinsSpent=within(legacyCoinsSpent,eventProgressLimit);
  }
 }
 const vipBought=new Set(settings.vipBought||[]),glitterBasesBought=[];
 const paid={Daily:0,Weekly:0,Monthly:0};
 const entries=review.filter((group,index)=>group.automatic||(group.actionable&&selected.has(index))).flatMap(group=>group.entries);
 for(const {row,delta} of entries){
  for(const [field,[balance]] of Object.entries(inventory))values[field]+=delta[balance]||0;
  if(row.type==='shop'&&month(row.date)===month(today)&&shopFields[row.item])remaining[shopFields[row.item]]-=row.quantity||0;
  if(row.type==='vip_pack'&&row.vipLevel)vipBought.add(row.vipLevel);
  const marketBase=row.type==='event'&&row.event==='Glittering Market'&&Object.hasOwn(marketBases,row.glitterBasePurchased)
   ?row.glitterBasePurchased:null;
  if(marketBase&&!carry.glitterBasesBought.includes(marketBase)){
   carry.glitterBasesBought.push(marketBase);
   glitterBasesBought.push(marketBase);
  }
  if(row.paidGold){
   const paidOn=row.purchaseDate||row.date;
   if(energyWindow&&energyWindow<=paidOn&&paidOn<=today)carry.energyPaid[energyWindow]=(carry.energyPaid[energyWindow]||0)+row.paidGold;
   if(row.date===today)paid.Daily+=row.paidGold;
   if(monday(engine.date(row.date))===monday(day))paid.Weekly+=row.paidGold;
   if(month(row.date)===month(today))paid.Monthly+=row.paidGold;
  }
  const oldBountyPack=!row.passId&&!row.bountyPacks&&row.event==='Bounty Hunter'&&/^Buy 1 Daily (Premium|Luxury) Bounty Bullet Pack$/.exec(row.title);
  const instance=oldBountyPack?{key:'bountyGold'+oldBountyPack[1]+'@'+row.date,end:row.date}:passInstance(row,position);
  if(instance?.end>=today&&row.status==='Met'){
   carry.passes[instance.key]=instance.end;
   const tier=/^seasonPack([2-4])@(.+)$/.exec(instance.key);
   if(tier)for(let n=1;n<Number(tier[1]);n++)carry.passes['seasonPack'+n+'@'+tier[2]]=instance.end;
  }
  if(row.type==='pass'&&row.status==='Met'){
   if(row.passId==='takeAll'){
    const bought=engine.date(row.date);
    for(const id of weeklyPassIds)expires[id]=Math.max(expires[id],bought)+7*DAY;
   }else if(row.coverageUntil&&passIds.includes(row.passId)){
    expires[row.passId]=Math.max(expires[row.passId],engine.date(row.coverageUntil));
   }
  }
  const mobilizationReached=row.status==='Met'||(row.mobilizationMilestoneMet&&row.couponsSpent>0);
  if(row.event==='Total Mobilization'&&mobilizationReached&&settings.tmMode==='save'){
   const when=new Date(engine.date(row.date));
   carry.tmLastMonth=when.getUTCFullYear()*12+when.getUTCMonth();
   if(row.start)carry.tmLastEvent=row.start;
  }
  if(activeMarket&&row.type==='coin_income'&&position.eventStart<=row.date&&row.date<=position.eventEnd){
   const coins=delta.coins||0;
   carry.progress.freeCoins+=coins;
   addToRecordedGlitterCoins(carry.progress,coins);
  }
  if(!activeProgress||row.event!==position.event||row.start!==position.eventStart||oldBountyPack||!['event','event_purchase'].includes(row.type))continue;
  const bounty=row.event==='Bounty Hunter';
  if(row.passId&&!bounty)continue;
  const bountyResult=bounty&&!row.bountyDailyPurchase&&(row.bountyGoal!=null||row.bountyBulletsShot!=null);
  if(row.type==='event'&&row.status==='Met'&&(!bounty||bountyResult))currentEventStatus='complete';
  else if(currentEventStatus==='none')currentEventStatus='partial';
  const progress=carry.progress??={start:position.eventStart};
  if(row.event==='Bullseye'){
   progress.ammoPacks=(progress.ammoPacks||0)+(row.silver||0)/5000;
   progress.ammoUsed=(progress.ammoUsed||0)+(row.ammoUsed||0);
   if(row.type==='event'&&row.roundsFinished!=null)progress.roundsFinished=within(row.roundsFinished,activeProgress.max);
  }
  if(row.event==='Glittering Market'){
   for(const [key,count] of Object.entries(row.glitterPacks||{}))progress[key]=(progress[key]||0)+count;
   addToRecordedGlitterCoins(progress,coinsFromGlitterPacks(row.glitterPacks));
   progress.coinsSpent=(progress.coinsSpent||0)+(row.coinsSpent||0);
   progress.mythics=(progress.mythics||0)+(row.mr||0);
   if(marketBase)progress.glitterBasePurchased=marketBase;
  }
  if(bounty)collectBountyProgress(progress,row,today);
  if(row.event==='Total Mobilization'){
   progress.couponsSpent=(progress.couponsSpent||0)+(row.couponsSpent||0);
   progress.couponsOnHand=Math.max(0,(progress.couponsOnHand||0)-(row.couponsUsedFromInventory||0));
   if(row.mobilizationPacks){
    progress.mobilizationPacks=[0,1,2,3,4].map(i=>(progress.mobilizationPacks?.[i]||0)+(row.mobilizationPacks[i]||0));
    progress.mobilizationVouchersUsed=(progress.mobilizationVouchersUsed||0)+(row.vouchers||0);
   }
  }
  if(row[activeProgress.rowKey])progress[activeProgress.key]=within((progress[activeProgress.key]||0)+row[activeProgress.rowKey],eventProgressLimit);
 }
 if(carry.progress?.bountyPacksDate&&carry.progress.bountyPacksDate!==today){
  delete carry.progress.bountyPacksDate;
  delete carry.progress.bountyPacksToday;
 }
 if(carry.progress)projectBountyDay(carry.progress,today);
 const negative=[...Object.entries(values).filter(([,n])=>n<0).map(([key])=>inventory[key][1]),
  ...Object.entries(remaining).filter(([,n])=>n<0).map(([key])=>shop[key][2]+' shop stock')];
 const budgets={};
 for(const kind of Object.keys(paid)){
  const limit=settings['gold'+kind+'Budget'],same=kind==='Daily'?today===settings.asOf:kind==='Weekly'?sameWeek:month(today)===month(settings.asOf);
  const before=same?settings['gold'+kind+'Left']??limit:limit;
  const remainingBudget=before==null?null:Math.max(0,before-paid[kind]);
  budgets['gold'+kind+'Left']=remainingBudget==null||remainingBudget===limit?'':remainingBudget;
 }
 const days=Object.fromEntries(Object.entries(expires).map(([id,end])=>[daysField(id),end>day?(end-day)/DAY-1:'']));
 const inferred=activeMarket?glitterCoinsBought(carry.progress):0;
 const recorded=carry.progress?.[activeProgress?.key]??(inferred||undefined);
 const eventProgress=activeProgress?[{...activeProgress,value:recorded==null?'':Math.min(activeProgress.max??eventProgressLimit,recorded+(activeProgress.offset||0))}]:[];
 return {position,values,remaining,days,budgets,carry,eventProgress,currentEventStatus,vipBought:[...vipBought],
  glitterBasesBought,isFinished:currentEventStatus==='complete',negative};
}

root.TimelineUpdate={inventory,shop,passIds,weeklyPassIds,daysField,mallPassSelected,gameDate,nextGameReset,readActivity,reviewRows,collectReview,progressFields,progressScope,progressValue,eventPackLimit,eventPackValue,setEventPackValue,scheduleThrough,marketBases,glitterCoinsBought};
})(globalThis);
