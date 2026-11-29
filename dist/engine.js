/* Browser-only forecast engine. All dates are UTC calendar dates. */
(function(root){
'use strict';
const shopData=root.ShopData;

function glitterGoldBundles(cfg){const bundles=new Map();for(let g2=0;g2<=Math.min(5,cfg.glitterGold200??5);g2++)for(let g5=0;g5<=Math.min(2,cfg.glitterGold500??2);g5++)for(let g10=0;g10<=Math.min(2,cfg.glitterGold1000??2);g10++){const coins=g2*200+g5*500+g10*1000,previous=bundles.get(coins);if(!previous||g2+g5+g10<previous.g2+previous.g5+previous.g10)bundles.set(coins,{g2,g5,g10,coins});}return bundles.values();}
const DAY=86400000, names=['Bullseye','Total Mobilization','Bounty Hunter','Glittering Market'];
const date=s=>{const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==s)throw Error('Enter a valid calendar date.');return +d;};
const iso=d=>new Date(d).toISOString().slice(0,10);
const month=d=>iso(d).slice(0,7);
function incomeUnits(cfg,day){return cfg.sixDayIncome?(cfg.factory+cfg.weeklyBoss)+(new Date(day).getUTCDay()===0?0:63000):cfg.weekly;}
function incomeBetween(cfg,from,to){const days=Math.max(0,Math.round((to-from)/DAY));if(!cfg.sixDayIncome)return days*(cfg.weekly||0);const full=Math.floor(days/7);let total=full*cfg.weekly*7;for(let i=full*7+1;i<=days;i++)total+=incomeUnits(cfg,from+i*DAY);return total;}
const copy=s=>({...s,priorityMiss:(s.priorityMiss||[]).slice(),priorityMissDates:(s.priorityMissDates||[]).map(d=>d.slice()),stock:{...s.stock},log:s.log});
const balance=s=>({crystals:Math.floor(s.c/7),silver:s.s,gold:s.g,vouchers:s.v,ammo:s.a,coins:s.k,weeklyTakeAll:s.pw||0,advancedPass:s.pa||0,premiumPass:s.pp||0,monthlyPass:s.pm||0,reserve:s.day==null?0:Math.ceil(Math.max(0,(s.stock.g+s.stock.v)*35000-incomeBetween(s.incomeConfig||s,s.day,Date.UTC(new Date(s.day).getUTCFullYear(),new Date(s.day).getUTCMonth()+1,0)))/7)});
function log(s,row){s.log={row:{...row,balance:balance(s)},prev:s.log};}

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
function priorityGoals(cfg){
 const result=[{id:'bull',label:'Bullseye — '+cfg.bullseyeValue+' ammo'},{id:'tm',label:'Total Mobilization — '+cfg.tmPacks+' equivalents'},{id:'glitterSix',label:'Glittering Market — six Value II packs'},{id:'glitter3',label:'Glittering Market — 3 MR baseline'}];
 if(cfg.bountyII!=null){if(cfg.bountyII)result.push({id:'bountyII',label:'Bounty Bullet Value Pack II — '+cfg.bountyII});if(cfg.bountyIII)result.push({id:'bountyIII',label:'Bounty Bullet Value Pack III — '+cfg.bountyIII});}else if(cfg.buy6||cfg.buy5)result.push({id:'bounty',label:'Bounty Hunter packs'});if(cfg.glitterII!=null){const i=result.findIndex(g=>g.id==='glitterSix');if(cfg.glitterII>0)result[i].label='Glitter Coin Value Pack II — '+cfg.glitterII;else result.splice(i,1);if(cfg.glitterIII>0)result.push({id:'glitterIII',label:'Glitter Coin Value Pack III — '+cfg.glitterIII});}else if(cfg.glitterSix===false)result.splice(result.findIndex(g=>g.id==='glitterSix'),1);
 for(const [id,label] of [['bountyGoldPremium','Daily Premium Bounty Bullet Pack'],['bountyGoldLuxury','Daily Luxury Bounty Bullet Pack']])if(cfg[id]>0)result.push({id,label:label+' — '+cfg[id]+' per event'});
 for(const [field,id,label] of [['reward1000','glitter1000','1,000-coin reward'],['mr4','glitter4','4th MR'],['mr5','glitter5','5th MR']])if(cfg[field])result.push({id,label:'Glittering Market — '+label});
 const season=Number(cfg.passSeason??5);
 for(const p of shopData.passes||[]){if(p.frequency==='Release')continue;if(!cfg['pass_'+p.id])continue;if(p.id.startsWith('overlord')&&!overlordAvailable(cfg,schedule(cfg).lastDay))continue;if(p.frequency==='Weekly'&&cfg.pass_takeAll&&p.id!=='takeAll')continue;result.push({id:'pass_'+p.id,label:p.previous&&season<p.fromSeason?p.previous:p.name});}
 const weaponSeason=Number(cfg.weaponSeason??season);if(weaponSeason>=1&&weaponSeason<=5)for(const type of ['Tank','Air','Missile'])for(const tier of (cfg.singleEW?['Premium']:['Advanced','Premium'])){const id='weapon'+type+tier;if(cfg[id])result.push({id,label:(shopData.weaponHeroes?.[weaponSeason]?.[type]||type)+' EW Pass'});}
 return result;
}
function priorityDifference(a,b){const aa=a.priorityMiss||[],bb=b.priorityMiss||[];for(let i=0;i<Math.max(aa.length,bb.length);i++){const ad=a.priorityMissDates?.[i]||[],bd=b.priorityMissDates?.[i]||[];for(let j=0;j<Math.max(ad.length,bd.length);j++){const av=ad[j]??Infinity,bv=bd[j]??Infinity;if(av!==bv)return av>bv?-1:1;}const d=(aa[i]||0)-(bb[i]||0);if(d)return d;}return 0;}
function recordPriority(s,cfg,id,met){if(met||!cfg.priorityOrder)return;const i=cfg.priorityOrder.indexOf(id);if(i>=0){s.priorityMiss[i]=(s.priorityMiss[i]||0)+1;if(!s.priorityMissDates)s.priorityMissDates=[];if(!s.priorityMissDates[i])s.priorityMissDates[i]=[];s.priorityMissDates[i].push(s.day);}}

function worth(s){return s.c/7+s.s+s.g*10+s.v*5000+s.a*500+s.k*62.5;}
function compare(a,b){return a.monthMiss-b.monthMiss||priorityDifference(a,b)||a.miss-b.miss||(b.passMet||0)-(a.passMet||0)||b.goals-a.goals||b.mr-a.mr||a.extraGold-b.extraGold||a.optionalGoldUsed-b.optionalGoldUsed||a.late-b.late||worth(b)-worth(a)||a.batches-b.batches;}

function buy(s,item,n,reason){
 if(!n)return;const key=item==='voucher'?'v':'g';s.c-=n*35000;s.stock[key]-=n;s[key]+=n*(key==='g'?500:1);s.batches++;const d=new Date(s.day),early=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)-2*DAY;if(s.day>early)s.late+=n;
 log(s,{date:iso(s.day),type:'shop',title:'Buy '+(key==='g'?(n*500).toLocaleString('en-US')+' Gold Bricks':n+' Mobilization Pack Voucher'+(n===1?'':'s')),detail:reason+' '+s.stock[key]+' '+(key==='g'?'Gold':'voucher')+' purchases remain this month.',spent:n*5000,quantity:n,item});
}
function goldBudgetSlots(cfg,last){
 const slots=[],weeks=new Map(),months=new Map();let capacity=0;
 for(let day=date(cfg.asOf);day<=last;day+=DAY){const week=day-((new Date(day).getUTCDay()+6)%7)*DAY,m=month(day),limit=Math.max(0,Math.min(cfg.goldDailyBudget??Infinity,(cfg.goldWeeklyBudget??Infinity)-(weeks.get(week)||0),(cfg.goldMonthlyBudget??Infinity)-(months.get(m)||0)));if(!limit)continue;if(Number.isFinite(limit)){weeks.set(week,(weeks.get(week)||0)+limit);months.set(m,(months.get(m)||0)+limit);}capacity+=limit;slots.push({date:iso(day),limit,capacity});}return slots;
}
function canAcquireGold(s,amount,cfg){
 if(amount<=0)return true;
 if(!cfg.allowExtraGold)return false;
 if(cfg.goldMode!=='gold')return true;
 let capacity=0;for(const slot of cfg._goldBudgetSlots||[]){if(slot.date>iso(s.day))break;capacity=slot.capacity;}return (s.extraGold||0)+Math.ceil(amount/500)*500<=capacity;
}
function acquireGold(s,amount,event){
 if(amount<=0)return;
 const goldShortfall=amount;amount=Math.ceil(amount/500)*500;
 s.g+=amount;s.extraGold+=amount;
 log(s,{date:iso(s.day),type:'acquire_gold',title:'Acquire '+amount.toLocaleString('en-US')+' extra Gold',detail:'Needed before '+event+'. Funding gap: '+goldShortfall.toLocaleString('en-US')+' Gold; acquire '+amount.toLocaleString('en-US')+' in 500-Gold increments. Unused Gold carries forward. This is additional Gold to obtain outside the Crystal Shop, through purchases or other sources. The forecast assumes you obtain this amount; no purchase is made.',extraGold:amount,goldShortfall,status:'Required'});
}
function futureAmmo(event,after){let n=0;for(let i=1;i<=5;i++)if(event.start+i*DAY>after)n+=22;return n;}
function daily(s,day,cfg,first,event){
 s.day=day;s.weekly=cfg.weekly;s.incomeConfig=cfg;if(cfg.dailyAmmo&&!first&&event.name==='Bullseye'&&!event.skip&&day>=event.start+DAY&&day<=event.start+5*DAY)s.a+=22;
 if(month(day)!==s.month){s.month=month(day);s.stock={s:cfg.capSilver,g:cfg.capGold,v:cfg.capVoucher,pw:2,pa:4,pp:2};log(s,{date:iso(day),type:'reset',title:'Crystal shop resets',detail:'New monthly stock is available. Keep crystals liquid for upcoming events; remaining monthly purchases are batched before reset.'});}
 if(!first){const earned=incomeUnits(cfg,day);s.c+=earned;log(s,{date:iso(day),type:'income',title:'Collect projected crystal income',detail:cfg.sixDayIncome?(new Date(day).getUTCDay()===0?'Sunday: Factory income and accrued weekly boss share only; no daily boss chest or VS rewards.':'Factory income, accrued weekly boss share, 2,500 boss chest crystals and 6,500 VS crystals.'):'Daily share of '+cfg.weekly.toLocaleString('en-US')+' weekly crystals.',income:earned/7});}
 if(day===event.start||(first&&event.current))log(s,{date:iso(day),start:iso(event.start),end:iso(event.end),type:'event_start',title:(day===event.start?'Event starts — ':'Current event — ')+event.name,detail:event.skip?'Already finished; no further event spending is scheduled.':'Keep resources available for this event. Required purchases are batched on its action date. '+(event.phaseNote||''),status:event.skip?'Finished':undefined});
 const now=new Date(day),reset=Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1);
 s.reserve=Math.max(0,(s.stock.g+s.stock.v)*35000-incomeBetween(cfg,day,reset-DAY));
}
function monthClose(s){
 const max=Math.min(s.stock.v+s.stock.g,Math.floor(s.c/35000)),out=[];
 // Compare spending versus saving, and both inventory mixes, at the true monthly deadline.
 const totals=max<=100?Array.from({length:max+1},(_,i)=>i):[0,...Array.from({length:50},(_,i)=>Math.floor(max*(i+1)/50))];
 for(const total of totals){const lo=Math.max(0,total-s.stock.g),hi=Math.min(total,s.stock.v);
  for(const v of new Set([lo,hi,Math.max(lo,Math.min(hi,20-s.v))])){
   const t=copy(s);buy(t,'voucher',v,'Month-end bulk purchase. Bank vouchers for upcoming Mobilization events.');buy(t,'gold',total-v,'Month-end bulk purchase. Bank Gold for upcoming events.');
   const left=t.stock.g+t.stock.v;t.monthMiss+=left;
   log(t,{date:iso(t.day),type:left?'warning':'month_end',title:left?'Monthly buyout shortfall':'Monthly buyout complete',detail:left?t.stock.v+' Pack Voucher and '+t.stock.g+' Gold purchases left unbought. Available crystals cannot fund the remaining monthly commitment on this path.':'All monthly Gold and Pack Voucher stock purchased. Resources carry into next month.'});out.push(t);
  }
 }
 return out;
}
function silver(s,amount){const n=Math.max(0,Math.ceil((amount-s.s)/5000));if(n>s.stock.s||n*35000>Math.max(0,s.c-balance(s).reserve*7))return false;s.stock.s-=n;s.c-=n*35000;s.s+=n*5000;if(n)log(s,{date:iso(s.day),type:'shop',title:'Buy '+(n*5000).toLocaleString('en-US')+' Silver Bricks',detail:n+' Crystal Shop exchange(s). Save these for the event purchase below. '+s.stock.s+' Silver purchases remain this month.',exchanges:n,quantity:n,item:'silver'});s.s-=amount;return n;}
function options(s,event,cfg){
 const out=[], push=(t,detail,status,extra={})=>{if(!event.skip){if(event.name==='Bullseye')recordPriority(t,cfg,'bull',status==='Met');if(event.name==='Total Mobilization')recordPriority(t,cfg,'tm',status==='Met'||status==='Saving');if(event.name==='Bounty Hunter'){if(cfg.bountyII!=null){recordPriority(t,cfg,'bountyII',(extra.bountyPacks?.valueII||0)>=cfg.bountyII);recordPriority(t,cfg,'bountyIII',(extra.bountyPacks?.valueIII||0)>=(cfg.bountyIII||0));}else recordPriority(t,cfg,'bounty',status==='Met'||status==='Not targeted');}if(event.name==='Glittering Market'){recordPriority(t,cfg,'glitterSix',(extra.glitterPacks?.valueII||0)>=(cfg.glitterII??(cfg.glitterSix===false?0:6)));recordPriority(t,cfg,'glitterIII',(extra.glitterPacks?.valueIII||0)>=(cfg.glitterIII||0));recordPriority(t,cfg,'glitter3',(extra.mr||0)>=3);if(cfg.reward1000)recordPriority(t,cfg,'glitter1000',(extra.coinsSpent||0)>=1000);if(cfg.mr4)recordPriority(t,cfg,'glitter4',(extra.mr||0)>=4);if(cfg.mr5)recordPriority(t,cfg,'glitter5',(extra.mr||0)>=5);}}if(event.name==='Total Mobilization'&&status==='Met'){const reward=mobilizationRewards(cfg.tmPacks);t.mobilizationMR+=reward.mr;extra={...extra,mr:reward.mr,mobilizationPacks:cfg.tmBundle.counts,couponsPurchased:reward.purchased,couponBonuses:reward.bonus,couponsSpent:reward.spend};detail+=' Packs: '+cfg.tmBundle.counts.map((n,i)=>n?n+' × '+shopData.mobilization.goldPacks[i].coupons+' coupons':null).filter(Boolean).join(', ')+'. Buy '+reward.purchased+' coupons; spending them and redeeming milestone coupons yields '+reward.bonus+' bonus coupons and '+reward.mr+' MR ('+reward.spend+' total coupons spent). Assumes all coupons are spent during this event.';}log(t,{date:iso(event.deadline),start:iso(event.start),end:iso(event.end),type:'event',event:event.name,reward1000Goal:event.name==='Glittering Market'&&!event.skip&&!!cfg.reward1000,title:eventPurchaseTitle(event.name,status,extra),detail,status,...extra,exchanges:undefined});if(!event.skip)log(t,{date:iso(event.end),type:'event_end',title:'Event ends — '+event.name,detail:'Last day for this event’s purchases and rewards. Saved inventory remains available for future events.'});out.push(t);};
 if(event.skip){push(copy(s),'Marked finished; inventory is already after this event.','Finished');return out;}
 if(event.name==='Bullseye'){
  const t=copy(s);t.a+=cfg.dailyAmmo?0:(event.current?cfg.remainingAmmo:110);const packs=Math.max(0,cfg.bullAutoBuy===false?0:Math.ceil((cfg.bullseyeValue-t.a)/10),cfg.bullMinPacks||0);const buy=packs<=5?silver(t,packs*5000):false;
  if(buy!==false){t.a+=packs*10;if(packs>0)t.goals++;if(t.a>=cfg.bullseyeValue){t.a-=cfg.bullseyeValue;t.mr+=2;push(t,packs+' × Loot Special Ammo Pack II; use '+cfg.bullseyeValue+' ammo. Earn 2 MR.','Met',{silver:packs*5000,exchanges:buy,mr:2,ammoUsed:cfg.bullseyeValue});}else{t.miss++;push(t,'Bought the selected minimum packs. '+(cfg.bullseyeValue-t.a)+' more ammo needed; automatic top-up is off.','Shortfall',{silver:packs*5000,mr:0});}}
  const skip=copy(s);skip.a+=cfg.dailyAmmo?0:(event.current?cfg.remainingAmmo:110);skip.miss++;push(skip,'Save ammo for next time. This Bullseye target is not funded.','Shortfall');
 }else if(event.name==='Total Mobilization'&&cfg.tmMode==='save'){
  const t=copy(s),monthIndex=new Date(t.day).getUTCFullYear()*12+new Date(t.day).getUTCMonth(),ready=t.tmLastMonth==null||monthIndex-t.tmLastMonth>=2,vBuy=Math.min(Math.max(0,40-t.v),t.stock.v,Math.floor(t.c/35000));buy(t,'voucher',vBuy,'Save Mobilization vouchers for the two-pack reward.');if(t.v>=40&&ready){t.v-=40;t.tmLastMonth=monthIndex;push(t,'Use 40 Mobilization Pack Vouchers for 2 Preparation Super Packs. No Gold spent.','Met',{vouchers:40,gold:0});}else push(t,'Save vouchers: '+t.v+' of 40 ready. No Gold spent.','Saving');
 }else if(event.name==='Total Mobilization'){
  const preferredV=Math.min(Math.max(0,Math.min(20,cfg.tmPacks)-s.v),s.stock.v,Math.floor(s.c/35000));
  const need=preferredV+Math.max(0,cfg.tmPacks-Math.min(20,s.v+preferredV)-Math.floor(s.g/500));
  // Buy exactly what this event still needs, in one voucher batch and one Gold batch.
  for(const boughtV of [preferredV]){
   const boughtG=need-boughtV;if(boughtV>s.stock.v||boughtG>s.stock.g||need*35000>s.c)continue;
   const t=copy(s);buy(t,'voucher',boughtV,'Bulk purchase to fund Total Mobilization before it ends.');buy(t,'gold',boughtG,'Bulk purchase to finish funding Total Mobilization.');
   const v=Math.min(20,t.v,cfg.tmPacks),g=(cfg.tmPacks-v)*500;t.v-=v;t.g-=g;
   push(t,'Use '+v+' Pack Vouchers + '+g.toLocaleString('en-US')+' Gold Bricks ('+cfg.tmPacks+' pack equivalents).','Met',{gold:g,vouchers:v});
  }
  if(cfg.allowExtraGold&&!out.some(t=>t.miss===s.miss)){
   const t=copy(s),vBuy=Math.min(Math.max(0,Math.min(20,cfg.tmPacks)-t.v),t.stock.v,Math.floor(t.c/35000));
   buy(t,'voucher',vBuy,'Use available vouchers first for Total Mobilization.');
   const v=Math.min(20,t.v,cfg.tmPacks),goldNeeded=(cfg.tmPacks-v)*500;
   const gBuy=Math.min(Math.max(0,Math.ceil((goldNeeded-t.g)/500)),t.stock.g,Math.floor(t.c/35000));
   buy(t,'gold',gBuy,'Use available monthly Gold stock before acquiring extra Gold.');
   if(canAcquireGold(t,Math.max(0,goldNeeded-t.g),cfg)){acquireGold(t,Math.max(0,goldNeeded-t.g),'Total Mobilization');t.v-=v;t.g-=goldNeeded;
   push(t,'Use '+v+' Pack Vouchers + '+goldNeeded.toLocaleString('en-US')+' Gold Bricks. Includes the extra Gold acquisition listed above.','Met',{gold:goldNeeded,vouchers:v});}
  }
  const t2=copy(s);t2.miss++;push(t2,'Save for '+cfg.tmPacks+' pack equivalents. Available: '+Math.floor(Math.min(20,t2.v)+t2.g/500)+'.','Shortfall');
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
 }else{
  const free=event.current?cfg.remainingCoins:360;
  const canBuySix=silver(copy(s),30000)!==false;
  const fillerCost=cfg.glitterFiller==='ur2'?120:100;const fillerNames={luxury:'1 Luxury Choice Chest',ur2:'2 Legendary Blueprints',valor2:'2 Valor Badges',urCore:'1 Legendary Blueprint + 1 Armament Core'};const goals=[0,900,...(cfg.reward1000?[900+fillerCost]:[]),...(cfg.mr4?[1200]:[]),...(cfg.mr5?[1500]:[])];
  for(const target of goals){
   const need=Math.max(0,target-s.k-free),routes=[];
   for(const {g2,g5,g10,coins:goldCoins} of glitterGoldBundles(cfg)){
    if(goldCoins&&(!cfg.useGold||goldCoins>Math.max(0,need-(canBuySix?480:0))+199))continue;
    const gold=g2*2000+g5*5000+g10*10000;const goldExchanges=Math.max(0,Math.ceil((gold-s.g)/500));if((!cfg.useGold&&gold)||(!cfg.allowExtraGold&&gold>s.g+Math.min(s.stock.g,Math.floor(s.c/35000))*500))continue;
    let best=null;
    for(const p2 of (cfg.glitterII!=null?Array.from({length:7-cfg.glitterII},(_,i)=>i+cfg.glitterII):cfg.glitterSix===false?[0,1,2,3,4,5,6]:[canBuySix?6:0])){const p3=Math.max(cfg.glitterIII||0,Math.ceil((need-g2*200-g5*500-g10*1000-p2*80)/100));if(p3>15)continue;const cost=p2*5000+p3*10000,coins=p2*80+p3*100+g2*200+g5*500+g10*1000;
     if(!best||cost<best.cost||(cost===best.cost&&coins>best.coins))best={cost,coins,p2,p3,gold,g2,g5,g10};}
    if(best)routes.push(best);
   }
   for(const r of routes){if(target===0&&r.gold)continue;const mythicsWithoutGold=Math.min(5,Math.floor((s.k+free+r.p2*80+r.p3*100)/300)),additionalMythics=Math.max(0,Math.min(5,Math.floor(target/300))-mythicsWithoutGold),goldPerMythic=additionalMythics?r.gold/additionalMythics:null;if(r.gold&&cfg.glitterGoldPerMythic>0&&(!additionalMythics||goldPerMythic>cfg.glitterGoldPerMythic))continue;const t=copy(s);const silverBuy=silver(t,r.cost);if(silverBuy===false)continue;const shopGold=Math.min(Math.max(0,Math.ceil((r.gold-t.g)/500)),t.stock.g,Math.floor(t.c/35000));buy(t,'gold',shopGold,'Bring forward monthly Gold purchases to cover this Glittering shortfall.');if(!canAcquireGold(t,Math.max(0,r.gold-t.g),cfg))continue;acquireGold(t,Math.max(0,r.gold-t.g),'Glittering Market');t.optionalGoldUsed+=r.gold;
    t.g-=r.gold;t.k+=free+r.coins-target;
    const mr=Math.min(5,Math.floor(target/300));t.mr+=mr;
    if(target<900)t.miss++;
    if(r.p2<(cfg.glitterII??(cfg.glitterSix===false?0:6)))t.miss++;if(r.p3<(cfg.glitterIII||0))t.miss++;
    if(cfg.reward1000&&target>=1000)t.goals++;
    if(cfg.mr4&&target>=1200)t.goals++;
    if(cfg.mr5&&target>=1500)t.goals++;
    const requestedMR=cfg.mr5?5:cfg.mr4?4:3;
    const requestedCoins=Math.max(requestedMR*300,cfg.reward1000?900+fillerCost:0);
    const goalShortfall=target<requestedCoins;
    const missingSpend=Math.max(0,requestedCoins-target),missingCoins=Math.max(0,missingSpend-t.k);
    const extraPacks=Math.ceil(missingCoins/100);
    const extraSilver=r.p2===6&&extraPacks<=15-r.p3?extraPacks*10000:null;
    const shortfallNote=goalShortfall?' Selected goal: '+requestedMR+' MR'+(cfg.reward1000?' and the 1,000-coin reward':'')+'. Planned: '+mr+' MR. To finish the selected goal, spend '+missingSpend+' more coins; '+t.k+' coins remain, so acquire '+missingCoins+' more.'+(extraSilver!==null?' The Silver-pack route needs '+extraPacks+' additional 100-coin packs ('+extraSilver.toLocaleString('en-US')+' Silver).':'')+' The plan prioritizes monthly buyouts and other events.'+(cfg.glitterGoldPerMythic>0?' Gold routes must also fit the '+cfg.glitterGoldPerMythic+' Gold per additional Mythic Blueprint limit.':''):'';
    push(t,target?'Spend '+target+' coins: '+mr+' MR'+(target===900+fillerCost?' + '+fillerCost+' coins on '+fillerNames[cfg.glitterFiller||'luxury']:'')+'. Buy '+r.p2+' × 80 and '+r.p3+' × 100 coin Silver packs'+(r.gold?', plus '+r.g2+' × 200, '+r.g5+' × 500 and '+r.g10+' × 1,000 coin Gold packs ('+r.gold+' Gold Bricks)':'')+'.'+shortfallNote+(cfg.glitterSix!==false&&r.p2<6?' Six Value II packs could not be funded after protecting monthly buyouts.':''):r.p2===6?'Buy all six Value II packs for 30,000 Silver and bank the coins. 3 MR baseline not funded.':'Carry coins forward; six Value II packs and the 3 MR baseline are not funded.',target>=requestedCoins&&r.p2>=(cfg.glitterII??(cfg.glitterSix===false?0:6))&&r.p3>=(cfg.glitterIII||0)?'Met':'Shortfall',{silver:r.cost,gold:r.gold,additionalMythics,goldPerMythic,exchanges:silverBuy,mr,requestedMR,requestedCoins,missingCoins,extraSilver,coinsSpent:target,reward1000Goal:!!cfg.reward1000,fillerItem:target===900+fillerCost?fillerNames[cfg.glitterFiller||'luxury']:null,fillerCoins:target===900+fillerCost?fillerCost:0,glitterPacks:{valueII:r.p2,valueIII:r.p3,gold200:r.g2,gold500:r.g5,gold1000:r.g10}});
   }
  }
 }
 if(!out.length){const t=copy(s);if(event.name==='Glittering Market')t.k+=event.current?cfg.remainingCoins:360;t.miss++;push(t,'Selected packs cannot be funded. Save resources for upcoming priorities.','Shortfall',{mr:0,requestedMR:cfg.mr5?5:cfg.mr4?4:3,glitterPacks:{valueII:0,valueIII:0}});}
 return out;
}
function weekDate(value){
 const m=/^(\d{4})-W(\d{2})$/.exec(value||'');if(!m)throw Error('Choose a valid season week.');
 const year=+m[1],week=+m[2],jan4=Date.UTC(year,0,4),monday=jan4-((new Date(jan4).getUTCDay()+6)%7)*DAY;
 const result=monday+(week-1)*7*DAY;
 if(week<1||week>53||new Date(result+3*DAY).getUTCFullYear()!==year)throw Error('Choose a valid season week.');return result;
}
function schedule(cfg){
 if(cfg.timelineSeason===0){const begin=date(cfg.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY;return {events:[],markers:[{start:begin,title:"Season 0 — event schedule needed",detail:"Season 0 event dates are not modeled. This forecast includes income, monthly shop commitments and selected weekly/monthly passes only."}],lastDay:monday+(cfg.weeks*7-1)*DAY};}

 const begin=date(cfg.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY,inSeason=cfg.phase==='season',seasonStart=inSeason?(cfg.seasonCurrentWeek!=null?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek)):null;
 if(inSeason&&cfg.seasonCurrentWeek!=null&&(!Number.isInteger(Number(cfg.seasonCurrentWeek))||Number(cfg.seasonCurrentWeek)<1||Number(cfg.seasonCurrentWeek)>8))throw Error('Choose season week 1–8.');
 const anchor=inSeason?seasonStart+Math.floor((begin-seasonStart)/(7*DAY))*7*DAY:cfg.start?date(cfg.start):monday;
 const idx=names.indexOf(cfg.event),next=cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):cfg.nextSeasonKnown==='known'?weekDate(cfg.nextSeasonWeek):null;
 if(inSeason&&(begin<seasonStart||begin>=seasonStart+56*DAY))throw Error('The inventory date must be within this season’s eight weeks. Otherwise select Off-season.');
 if(!inSeason&&(idx<0||begin<anchor||begin>=anchor+7*DAY))throw Error('Choose a current event and a start date within seven days of the inventory date.');
 if(next!==null&&(next<=begin||(next-anchor)%(7*DAY)!==0))throw Error('The next season must start after the inventory date, aligned with the current event’s weekly start.');
 if(next!==null&&inSeason&&next<seasonStart+56*DAY)throw Error('The next season cannot start before this eight-week season ends.');
 const seasonal=[null,'Bounty Hunter','Glittering Market','Bullseye','Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'];
 const off=['Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'],events=[],markers=[],weeklyHeaders=[];
 for(let i=0;i<cfg.weeks;i++){
  const start=anchor+i*7*DAY;let name,phaseNote;
  const activeSeason=next!==null&&start>=next?next:seasonStart;
  if(activeSeason!==null&&start>=activeSeason){const w=Math.floor((start-activeSeason)/(7*DAY));name=w<8?seasonal[w]:off[(w-8)%4];phaseNote=w<8?'Season week '+(w+1):'Projected off-season; next season start unknown.';}
  else {name=names[(idx+i)%4];phaseNote=next===null?'Projected off-season; next season start unknown.':'Off-season';}
  const seasonNumber=Number(cfg.timelineSeason??cfg.passSeason??1)+(next!==null&&start>=next?1:0);
  const weekInSeason=activeSeason!==null?Math.floor((start-activeSeason)/(7*DAY)):null;
  const isSeason=weekInSeason!==null&&weekInSeason>=0&&weekInSeason<8;
  const offWeek=weekInSeason!==null&&weekInSeason>=8?weekInSeason-7:Number(cfg.phaseWeek||1)+i;
  const upcomingPre=next!==null&&start<next&&start>=next-14*DAY;
  const timing=upcomingPre?'Pre-Season S'+(Number(cfg.timelineSeason??cfg.passSeason??1)+1)+' · Week '+(Math.floor((start-(next-14*DAY))/(7*DAY))+1):isSeason?'Season '+seasonNumber+' · Week '+(weekInSeason+1):(cfg.seasonTiming==='pre'&&activeSeason===null?'Pre-Season S'+(seasonNumber+1):'Post-Season S'+seasonNumber)+' · Week '+offWeek;
  const weekPasses=[];
  const battlePass={'Bounty Hunter':'Hero Growth Battle Pass','Glittering Market':'Overlord Training Battle Pass','Bullseye':'Drone Training Pass','Total Mobilization':'Special Training Pass'}[name];
  if(battlePass&&(name!=='Glittering Market'||overlordAvailable(cfg,start)))weekPasses.push(battlePass);
  if(isSeason){weekPasses.push('Season Pass');if(seasonNumber>=1&&seasonNumber<=5){const order=seasonNumber<=3?['Tank','Air','Missile']:seasonNumber===4?['Air','Missile','Tank']:['Missile','Tank','Air'];for(let j=0;j<3;j++){const release=[0,2,5][j];if(weekInSeason===release||weekInSeason===release+1)weekPasses.push((shopData.weaponHeroes?.[seasonNumber]?.[order[j]]||order[j])+' EW Pass'+(weekInSeason===release?' (opens Thu)':' (until Thu)'));}}}
  weeklyHeaders.push({passes:weekPasses,start,end:start+6*DAY,title:timing+' — '+(name||'No Crystal Shop event')+(isSeason&&weekInSeason===0?' · Season starts':isSeason&&weekInSeason===7?' · Season ends':'') ,detail:'Week of '+iso(start)+' to '+iso(start+6*DAY)+'. '+(phaseNote||'')+(isSeason&&weekInSeason===7?' Season ends at the end of this week.':'')});
  if(!name){markers.push({start,title:'Season starts — no Crystal Shop event',detail:'Season week 1 has none of the four planned shop events. Save resources; Bounty Hunter starts next week.'});continue;}
  const duration=name==='Bullseye'?(cfg.dailyAmmo?6:5):(name==='Bounty Hunter'||name==='Glittering Market')?6:7,end=start+(duration-1)*DAY;
  events.push({name,start,end,deadline:Math.max(begin,end),current:i===0,skip:i===0&&(cfg.finished==='yes'||begin>end),phaseNote});
 }
 return {events,markers,weeklyHeaders,lastDay:anchor+(cfg.weeks*7-1)*DAY};
}
function eventPurchaseTitle(name,status,extra){
 if(status==='Finished')return 'Already completed — '+name;if(status==='Saving')return 'Save Mobilization Vouchers — next two-pack purchase';
 const packs=[];
 const add=(n,label)=>{if(n>0)packs.push(n+' × '+label);};
 if(name==='Bullseye')add((extra.silver||0)/5000,'Loot Special Ammo Pack II');
 if(name==='Bounty Hunter'){add(extra.bountyPacks?.valueII??(extra.silver||0)/5000,'Bounty Bullet Value Pack II');add(extra.bountyPacks?.valueIII||0,'Bounty Bullet Value Pack III');}
 if(name==='Glittering Market'){const g=extra.glitterPacks||{};for(const [key,label] of [['valueII','Glitter Coin Value Pack II'],['valueIII','Glitter Coin Value Pack III'],['gold200','Premium Glitter Coin Pack'],['gold500','Luxury Glitter Coin Pack'],['gold1000','Supreme Glitter Coin Pack']])add(g[key],label);}
 if(name==='Total Mobilization')for(const [i,label] of ['Preparation Value Pack','Preparation Premium Pack','Preparation Rare Pack','Preparation Deluxe Pack','Preparation Super Pack'].entries())add(extra.mobilizationPacks?.[i],label);
 return packs.length?'Buy '+packs.join(' + '):status==='Shortfall'?'No packs funded — '+name:status==='Not targeted'||status==='Skipped'?'No packs planned — '+name:'Use saved resources — '+name;
}
function mobilizationBundle(target){
 let bundles=[{units:0,counts:[]}];
 for(const pack of shopData.mobilization.goldPacks)bundles=bundles.flatMap(b=>Array.from({length:pack.limit+1},(_,n)=>({units:b.units+n*pack.cost/500,counts:[...b.counts,n]})));
 return bundles.filter(b=>b.units>=target).sort((a,b)=>a.units-b.units||a.counts.reduce((s,n)=>s+n,0)-b.counts.reduce((s,n)=>s+n,0))[0];
}
function mobilizationRewards(units){
 const purchased=units*10;let spend=purchased,bonus=0,mr=0;
 for(const milestone of shopData.mobilization.milestones){if(spend<milestone.spend)break;if(milestone.reward==='coupons'){bonus+=milestone.quantity;spend+=milestone.quantity;}else if(milestone.reward==='MR')mr+=milestone.quantity;}
 return {purchased,bonus,spend,mr};
}

function passSchedule(cfg,scheduled){
 const begin=date(cfg.asOf),last=scheduled.lastDay,monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY,items=[],notes=[];
 const currentStart=cfg.timelineSeason!==0&&cfg.phase==='season'?(cfg.seasonCurrentWeek?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek)):null;
 const next=cfg.timelineSeason===0?null:cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):cfg.nextSeasonKnown==='known'?weekDate(cfg.nextSeasonWeek):null;
 const era=day=>Number(cfg.passSeason??5)+(next!==null&&day>=next?1:0);
 const add=(p,day,extra={})=>{if(day>=begin&&day<=last)items.push({...p,day,...extra});};
 for(const p of shopData.passes||[]){if(cfg.singleEW&&p.id==='weaponAdvanced')continue;const tier=p.id.endsWith('Advanced')?'Advanced':'Premium';const typedWeapons=p.frequency==='Release'&&['Tank','Air','Missile'].some(type=>typeof cfg['weapon'+type+tier]==='boolean');if(p.frequency==='Release'&&typedWeapons){if(!['Tank','Air','Missile'].some(type=>cfg['weapon'+type+tier]))continue;}else if(!cfg['pass_'+p.id])continue;
  if(p.frequency==='30 days'){const left=Number(cfg.monthlyDaysLeft||0);if(!Number.isInteger(left)||left<0||left>9999)throw Error('Monthly Pass Days Left must be a whole number from 0 to 9,999.');for(let expiry=begin+(cfg.monthlyDaysLeft===''||cfg.monthlyDaysLeft==null?0:left+1)*DAY;expiry<=last;expiry+=30*DAY)add(p,expiry,{early:cfg.monthlyEarly?Math.max(begin,expiry-2*DAY):expiry,expiry,nextExpiry:expiry+30*DAY});}
  if(p.frequency==='Weekly'){
   if(cfg.pass_takeAll&&p.id!=='takeAll')continue;
   const daysKey='weeklyDays_'+p.id;if(Object.prototype.hasOwnProperty.call(cfg,daysKey)){const days=Number(cfg[daysKey]||0);if(!Number.isInteger(days)||days<0||days>9999)throw Error('Weekly pass Days Left must be a whole number from 0 to 9999.');for(let day=begin+(cfg[daysKey]===''||cfg[daysKey]==null?0:days+1)*DAY;day<=last;day+=7*DAY)add(p,day,{name:p.previous&&era(day)<p.fromSeason?p.previous:p.name,coverageUntil:iso(day+7*DAY)});}else {for(let day=monday;day<=last;day+=7*DAY){if(day<=begin&&cfg.weeklyPassesBought)continue;add(p,Math.max(begin,day),{name:p.previous&&era(day)<p.fromSeason?p.previous:p.name});}}
  }
  if(p.frequency==='Event')for(const ev of scheduled.events){if((p.id.startsWith('overlord')&&!overlordAvailable(cfg,ev.start))||ev.name!==p.event||(ev.current&&cfg.battlePassesBought)||ev.end<begin)continue;add(p,Math.max(begin,cfg.flexiblePasses?ev.start+6*DAY:ev.start),{start:ev.start,end:cfg.flexiblePasses?ev.start+6*DAY:ev.end});}
  if(p.frequency==='Season'){
   if(currentStart!==null&&!cfg.seasonPassesBought)add(p,begin);
   if(next!==null)add(p,next);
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
 for(const ev of scheduled.events.filter(ev=>ev.name==='Bounty Hunter'&&!ev.skip))for(const [id,name,gold,bullets] of [['bountyGoldPremium','Daily Premium Bounty Bullet Pack',2000,200],['bountyGoldLuxury','Daily Luxury Bounty Bullet Pack',5000,500]]){const count=Math.min(6,Math.max(0,Number(cfg[id])||0));for(let i=0;i<count;i++){const intended=ev.deadline-(count-1-i)*DAY;add({id,priorityKey:id,name,gold,bullets,kind:'bountyGold',frequency:'Daily',eventStart:ev.start,eventEnd:ev.end,expired:intended<begin},Math.max(begin,intended));}}
 items.sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));return {items,notes:[...new Set(notes)]};
}
const passVoucherMeta={weeklyTakeAll:{state:'pw',stock:'pw',cost:20000,label:'Weekly Take All voucher'},advancedPass:{state:'pa',stock:'pa',cost:5000,label:'Advanced Battle Pass voucher'},premiumPass:{state:'pp',stock:'pp',cost:20000,label:'Premium Battle Pass voucher'},monthlyPass:{state:'pm',label:'Monthly Pass voucher'}};
function passOptions(s,p,cfg,early=false){
 if(p.kind==='bountyGold'){
  const out=[];
  if(!p.expired){const t=copy(s),needed=Math.max(0,Math.ceil((p.gold-t.g)/500)),shopGold=Math.min(needed,t.stock.g,Math.floor(t.c/35000));if(p.gold<=t.g+shopGold*500||canAcquireGold(t,Math.max(0,p.gold-t.g-shopGold*500),cfg)){buy(t,'gold',shopGold,'Gold for '+p.name+'.');acquireGold(t,Math.max(0,p.gold-t.g),p.name);t.g-=p.gold;t.goals++;recordPriority(t,cfg,p.id,true);log(t,{date:iso(t.day),type:'event',event:'Bounty Hunter',title:'Buy 1 '+p.name,status:'Met',gold:p.gold,detail:'Buy 1 '+p.name+' using '+p.gold+' Gold for '+p.bullets+' Bounty Bullets. Limit: one of this pack per day.',start:iso(p.eventStart),end:iso(p.eventEnd)});out.push(t);}}
  const skipped=copy(s);skipped.miss++;recordPriority(skipped,cfg,p.id,false);log(skipped,{date:iso(skipped.day),type:'event',event:'Bounty Hunter',title:'Unfunded — 1 '+p.name,status:'Shortfall',detail:p.expired?'This daily purchase opportunity has passed. Each pack can only be bought once per day.':'Needs '+p.gold+' Gold for 1 '+p.name+'. Higher-priority goals and monthly buyouts are protected.'});out.push(skipped);return out;
 }

 const meta=passVoucherMeta[p.voucher],out=[];
 function finish(t,usedVoucher){
  if(p.frequency==='30 days')t.monthlyPrepaid=p.day;
  t.passMet++;t.passGold+=usedVoucher?0:p.gold;
  const detail=(usedVoucher?'Use 1 '+meta.label+'.':'Use '+p.gold.toLocaleString('en-US')+' Gold.')+(p.nextExpiry?' Adds 30 days; covered until '+iso(p.nextExpiry)+'.'+(t.day<p.day?' Bought early; remaining days are retained.':''):'')+' Selected pass purchase.';
  log(t,{date:iso(t.day),type:'pass',title:(p.frequency==='30 days'?'Renew ':'Buy ')+p.name,detail,status:'Met',gold:usedVoucher?0:p.gold,passVoucher:usedVoucher?meta.label:undefined,passId:p.id,coverageUntil:p.nextExpiry?iso(p.nextExpiry):p.coverageUntil});out.push(t);
 }
 if(meta&&s[meta.state]>0){const t=copy(s);t[meta.state]--;finish(t,true);}
 else {
  if(meta?.stock&&s.stock[meta.stock]>0&&meta.cost*7<=Math.max(0,s.c-balance(s).reserve*7)){
   const t=copy(s);t.c-=meta.cost*7;t.stock[meta.stock]--;t.batches++;log(t,{date:iso(t.day),type:'shop',title:'Buy '+meta.label,detail:'Crystal Shop purchase for '+p.name+'. '+t.stock[meta.stock]+' remaining this month.',spent:meta.cost,quantity:1,item:p.voucher});finish(t,true);
  }
  const t=copy(s),needed=Math.max(0,Math.ceil((p.gold-t.g)/500)),shopGold=Math.min(needed,t.stock.g,Math.floor(t.c/35000));
  if(p.gold<=t.g+shopGold*500||canAcquireGold(t,Math.max(0,p.gold-t.g-shopGold*500),cfg)){buy(t,'gold',shopGold,'Bulk Gold purchase to fund '+p.name+'.');acquireGold(t,Math.max(0,p.gold-t.g),p.name);t.g-=p.gold;finish(t,false);}
 }
 if(early)out.push(s);
 else {const t=copy(s);t.miss++;t.passMiss++;recordPriority(t,cfg,p.priorityKey||'pass_'+p.id,false);log(t,{date:iso(t.day),type:'pass',title:'Unfunded — '+p.name,detail:'Needs '+p.gold.toLocaleString('en-US')+' Gold'+(meta?' or 1 '+meta.label:'')+'. Not purchased; monthly commitments and other selected goals compete for the available resources.',status:'Shortfall',passId:p.id});out.push(t);}
 return out;
}

function spreadGoldPurchases(rows,cfg){
 if([cfg.goldDailyBudget,cfg.goldWeeklyBudget,cfg.goldMonthlyBudget].every(limit=>limit==null))return rows;
 const requests=rows.filter(r=>r.type==='acquire_gold');if(!requests.length)return rows;
 const last=requests.at(-1).date,slots=cfg._goldBudgetSlots.filter(slot=>slot.date<=last).map(slot=>({...slot,amount:0,needs:new Set()}));
 for(const request of requests){let remaining=request.extraGold;const eligible=slots.filter(s=>s.date<=request.date);while(remaining>0){const slot=eligible.filter(s=>s.amount<s.limit).sort((a,b)=>a.amount-b.amount||a.date.localeCompare(b.date))[0];if(!slot)throw Error('Gold budgets cannot fund a scheduled purchase.');slot.amount+=500;slot.needs.add(request.date);remaining-=500;}}
 const byDate=new Map();for(const row of rows){if(!byDate.has(row.date))byDate.set(row.date,[]);byDate.get(row.date).push(row);}for(const slot of slots)if(slot.amount&&!byDate.has(slot.date))byDate.set(slot.date,[]);
 const out=[];let delta=0,previous={crystals:cfg.amethyst,silver:cfg.silver,gold:cfg.gold,vouchers:cfg.vouchers,ammo:cfg.ammo,coins:cfg.coins,weeklyTakeAll:cfg.weeklyTakeAll||0,advancedPass:cfg.advancedPass||0,premiumPass:cfg.premiumPass||0,monthlyPass:cfg.monthlyPass||0};
 const emit=row=>{if(row.type==='acquire_gold'){delta-=row.extraGold;return;}const next={...row,balance:{...row.balance,gold:row.balance.gold+delta}};out.push(next);previous=next.balance;};
 for(const [day,dayRows] of [...byDate].sort((a,b)=>a[0].localeCompare(b[0]))){let i=0;while(i<dayRows.length&&['week','income','reset','schedule','event_start'].includes(dayRows[i].type))emit(dayRows[i++]);const slot=slots.find(s=>s.date===day&&s.amount);if(slot){delta+=slot.amount;previous={...previous,gold:previous.gold+slot.amount};out.push({date:day,type:'acquire_gold',title:'Buy '+slot.amount.toLocaleString('en-US')+' Extra Gold',extraGold:slot.amount,goldShortfall:slot.amount,status:'Required',detail:'Budgeted Gold purchase: '+slot.amount.toLocaleString('en-US')+' Gold, within your daily, weekly and monthly limits. Saved toward goals due '+[...slot.needs].join(', ')+'. Gold carries forward. No purchase is made automatically.',balance:{...previous}});}for(;i<dayRows.length;i++)emit(dayRows[i]);}
 return out;
}
function plan(cfg){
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
 cfg={...cfg};if(cfg.goldMode==='gold'){cfg.goldWeeklyBudget=cfg.goldWeeklyBudget==null||cfg.goldWeeklyBudget===''?null:Number(cfg.goldWeeklyBudget);if(cfg.goldWeeklyBudget!=null&&(!Number.isInteger(cfg.goldWeeklyBudget)||cfg.goldWeeklyBudget<0||cfg.goldWeeklyBudget%500!==0))throw Error('Weekly Gold budget must be a nonnegative multiple of 500.');for(const key of ['goldDailyBudget','goldMonthlyBudget']){cfg[key]=cfg[key]==null||cfg[key]===''?null:Number(cfg[key]);if(cfg[key]!=null&&(!Number.isInteger(cfg[key])||cfg[key]<0||cfg[key]%500!==0))throw Error('Daily and monthly Gold budgets must be blank or nonnegative multiples of 500.');}}if(Array.isArray(cfg.priorityOrder)){const available=priorityGoals(cfg).map(g=>g.id);cfg.priorityOrder=[...new Set([...cfg.priorityOrder.filter(id=>available.includes(id)),...available])];}else cfg.priorityOrder=null;const tmBundle=mobilizationBundle(cfg.tmPacks);if(!tmBundle)throw Error('Mobilization target exceeds the available packs (67 × 500-Gold equivalents per event).');cfg.tmPacks=tmBundle.units;cfg.tmBundle=tmBundle;if(cfg.goldMode){cfg.useGold=cfg.goldMode!=='baseline';cfg.allowExtraGold=cfg.goldMode==='extra'||cfg.goldMode==='gold';}

 const begin=date(cfg.asOf),scheduled=schedule(cfg),events=scheduled.events,passes=passSchedule(cfg,scheduled);if(cfg.goldMode==='gold')cfg._goldBudgetSlots=goldBudgetSlots(cfg,scheduled.lastDay);

 let states=[{c:cfg.amethyst*7,s:cfg.silver,g:cfg.gold,v:cfg.vouchers,a:cfg.ammo,k:cfg.coins,pw:cfg.weeklyTakeAll||0,pa:cfg.advancedPass||0,pp:cfg.premiumPass||0,pm:cfg.monthlyPass||0,priorityMiss:cfg.priorityOrder?cfg.priorityOrder.map(()=>0):[],priorityMissDates:cfg.priorityOrder?cfg.priorityOrder.map(()=>[]):[],passMet:0,passMiss:0,passGold:0,monthlyPrepaid:-1,stock:{s:cfg.shopSilver,g:cfg.shopGold,v:cfg.shopVouchers,pw:cfg.shopWeeklyTakeAll||0,pa:cfg.shopAdvancedPass||0,pp:cfg.shopPremiumPass||0},month:month(begin),miss:0,monthMiss:0,late:0,batches:0,extraGold:0,optionalGoldUsed:0,goals:0,mr:0,mobilizationMR:0,log:null}];
 const width=128,finalDay=new Date(cfg.phase?scheduled.lastDay:events.at(-1).deadline),monthEnd=cfg.boundedForecast?scheduled.lastDay:Date.UTC(finalDay.getUTCFullYear(),finalDay.getUTCMonth()+1,0);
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
    if(ev.name==='Glittering Market'){t.k+=ev.current?cfg.remainingCoins:360;const need=Math.max(0,900-t.k);let best={cost:Infinity,coins:0};for(const p of (cfg.glitterSix===false?[0,1,2,3,4,5,6]:[6])){const q=Math.max(0,Math.ceil((need-p*80)/100));if(q<=15&&p*5000+q*10000<best.cost)best={cost:p*5000+q*10000,coins:p*80+q*100};}silverNeed=best.cost;t.k+=best.coins-900;}
    const n=Math.max(0,Math.ceil((silverNeed-t.s)/5000));cost=n*35000;if(n>t.stock.s||cost>t.c){t=before;miss++;continue;}t.stock.s-=n;t.s+=n*5000-silverNeed;
   }
   t.c-=cost;
  }
  return miss;
 }

 function knownThrough(day){let end=day+28*DAY;const monday=begin-((new Date(begin).getUTCDay()+6)%7)*DAY;if(cfg.phase==='season'){const start=cfg.seasonCurrentWeek?monday-(Number(cfg.seasonCurrentWeek)-1)*7*DAY:weekDate(cfg.seasonWeek);end=Math.max(end,start+84*DAY-1);}const next=cfg.nextSeasonDate&&cfg.nextSeasonDate!=='unknown'?date(cfg.nextSeasonDate):cfg.nextSeasonKnown==='known'?weekDate(cfg.nextSeasonWeek):null;if(next!==null)end=Math.max(end,next+84*DAY-1);return Math.min(end,scheduled.lastDay);}
 const forecastCache=new Map();
 function priorityOutlook(s,day){
  if(!cfg.priorityOrder)return s;
  const result=copy(s),limit=knownThrough(day),cacheKey=[day,s.c,s.s,s.g,s.extraGold,s.v,s.a,s.k,s.pw,s.pa,s.pp,s.pm,JSON.stringify(s.stock)].join('|');const cached=forecastCache.get(cacheKey);if(cached){for(let i=0;i<cached.length;i++){result.priorityMiss[i]+=cached[i].length;result.priorityMissDates[i].push(...cached[i]);}return result;}
  for(const id of cfg.priorityOrder){
   if(cfg.allowExtraGold&&cfg.goldMode!=='gold'&&((id==='tm'&&cfg.tmMode!=='save')||id.startsWith('pass_')||id.startsWith('weapon')))continue;
   const name=id==='tm'?'Total Mobilization':id==='bull'?'Bullseye':id.startsWith('bounty')&&!id.startsWith('bountyGold')?'Bounty Hunter':id.startsWith('glitter')?'Glittering Market':null;
   const jobs=name?events.filter(ev=>ev.name===name&&!ev.skip&&ev.deadline>day&&ev.deadline<=limit).map(ev=>({day:ev.deadline,ev})):passes.items.filter(p=>(p.priorityKey||'pass_'+p.id)===id&&p.day>day&&p.day<=limit).map(p=>({day:p.day,p}));
   if(!jobs.length)continue;let t=copy(s),last=day;const pc={...cfg,priorityOrder:[id]};
   if(name==='Bounty Hunter'&&cfg.bountyII!=null){pc.bountyII=id==='bountyII'?cfg.bountyII:0;pc.bountyIII=id==='bountyIII'?cfg.bountyIII:0;}if(name==='Glittering Market'){pc.mr5=id==='glitter5';pc.mr4=id==='glitter4'||pc.mr5;pc.reward1000=id==='glitter1000';}
   t.priorityMiss=[0];t.priorityMissDates=[[]];
   for(const job of jobs){
    for(let d=last+DAY;d<=job.day;d+=DAY){t.day=d;t.c+=incomeUnits(cfg,d);if(month(d)!==t.month){t.month=month(d);t.stock={s:cfg.capSilver,g:cfg.capGold,v:cfg.capVoucher,pw:2,pa:4,pp:2};}if(month(d+DAY)!==month(d)){const units=Math.min(t.stock.v+t.stock.g,Math.floor(t.c/35000)),v=Math.min(units,t.stock.v),g=units-v;t.c-=units*35000;t.v+=v;t.g+=g*500;t.stock.v-=v;t.stock.g-=g;}}
    if(job.ev&&cfg.dailyAmmo&&name==='Bullseye')t.a+=futureAmmo(job.ev,last);
    const choices=job.ev?options(t,job.ev,pc):passOptions(t,job.p,pc);choices.sort(compare);t=choices[0];last=job.day;
   }
   const index=cfg.priorityOrder.indexOf(id);result.priorityMiss[index]+=(t.priorityMiss[0]||0);result.priorityMissDates[index].push(...(t.priorityMissDates[0]||[]));break;
  }
  forecastCache.set(cacheKey,result.priorityMissDates.map((dates,i)=>dates.slice(s.priorityMissDates[i].length)));return result;
 }
 function prune(next,day){
  forecastCache.clear();
  const unique=new Map();
  for(const s of next){const key=[s.c,s.s,s.g,s.extraGold,s.v,s.a,s.k,s.stock.s,s.stock.g,s.stock.v,s.pw,s.pa,s.pp,s.pm,s.stock.pw,s.stock.pa,s.stock.pp,s.monthlyPrepaid,s.tmLastMonth,s.passMet,s.passMiss,s.passGold,s.miss,s.monthMiss,s.goals,s.mr,(s.priorityMiss||[]).join(','),JSON.stringify(s.priorityMissDates||[])].join('|');const previous=unique.get(key);if(!previous||compare(s,previous)<0)unique.set(key,s);}
  next=Array.from(unique.values());
  for(const s of next){s.predicted=outlook(s,day);s.priorityForecast=priorityOutlook(s,day);}
  const ranked=(a,b)=>a.monthMiss-b.monthMiss||priorityDifference(a.priorityForecast||a,b.priorityForecast||b)||priorityDifference(a,b)||(a.miss+a.predicted)-(b.miss+b.predicted)||compare(a,b);
  next.sort(ranked);const seen=new Set(),chosen=[];
  function add(s){const key=[s.c,s.s,s.g,s.extraGold,s.v,s.a,s.k,s.stock.s,s.stock.g,s.stock.v,s.pw,s.pa,s.pp,s.pm,s.stock.pw,s.stock.pa,s.stock.pp,s.monthlyPrepaid,s.tmLastMonth,s.passMet,s.passMiss,s.passGold,s.miss,s.monthMiss,s.goals,s.mr,(s.priorityMiss||[]).join(','),JSON.stringify(s.priorityMissDates||[])].join('|');if(!seen.has(key)){seen.add(key);chosen.push(s);}}
  // Preserve liquid alternatives as well as the best goal score, so the monthly commitment can be met without premature purchases.
  for(const s of next){add(s);if(chosen.length>=width/2)break;}
  // Do not prune away funded Silver-first paths just because a Gold-funded path has more cash.
  next.sort(compare);
  for(const s of next){add(s);if(chosen.length>=width*3/4)break;}
  next.sort((a,b)=>cfg.priorityOrder?(b.c/7+b.g*10+b.v*5000)-(a.c/7+a.g*10+a.v*5000)||ranked(a,b):a.miss-b.miss||b.c-a.c||ranked(a,b));
  for(const s of next){add(s);if(chosen.length>=width)break;}
  return chosen;
 }
 for(let day=begin;day<=monthEnd;day+=DAY){
  const ev=events.find(x=>day>=Math.max(begin,x.start)&&day<=x.deadline)||{start:-1,current:false};
  for(const s of states){s.day=day;for(const header of scheduled.weeklyHeaders||[])if(day===header.start||(day===begin&&day>header.start&&day<=header.end))log(s,{date:iso(day),type:'week',title:header.title,weekPasses:header.passes,detail:header.detail,start:iso(header.start),end:iso(header.end)});daily(s,day,cfg,day===begin,ev);for(const marker of scheduled.markers)if(day===marker.start||(day===begin&&day>marker.start&&day<marker.start+7*DAY))log(s,{date:iso(day),type:'schedule',title:marker.title,detail:marker.detail});}
  for(const p of passes.items.filter(p=>p.early===day&&p.day>day))states=prune(states.flatMap(s=>passOptions(s,p,cfg,true)),day);
  for(const p of passes.items.filter(p=>p.day===day))states=prune(states.flatMap(s=>p.frequency==='30 days'&&s.monthlyPrepaid===p.day?[s]:passOptions(s,p,cfg)),day);
  const due=events.find(x=>x.deadline===day);
  if(due)states=prune(states.flatMap(s=>options(s,due,cfg)),day);
  const today=new Date(day),early=Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,0)-2*DAY;
  if(day>=early&&month(day+DAY)===month(day)){
   const earlyChoices=[];
   for(const s of states){earlyChoices.push(s);if(s.stock.v+s.stock.g>0&&(s.stock.v+s.stock.g)*35000<=s.c){const t=copy(s);buy(t,'voucher',t.stock.v,'Early monthly buyout, with a buffer before reset.');buy(t,'gold',t.stock.g,'Early monthly buyout, with a buffer before reset.');log(t,{date:iso(day),type:'monthly_complete',title:'Monthly buyout complete',detail:'All monthly Gold and vouchers are bought ahead of reset.'});earlyChoices.push(t);}}
   states=prune(earlyChoices,day);
  }
  if(month(day+DAY)!==month(day))states=prune(states.flatMap(monthClose),day);
 }
 states.sort(compare);const best=states[0],rows=[];for(let p=best.log;p;p=p.prev)rows.push(p.row);rows.reverse();
 if(cfg.goldMode==='gold'){const spread=spreadGoldPurchases(rows,cfg);rows.splice(0,rows.length,...spread);}
 return {rows,priorityMiss:best.priorityMiss,priorityMissDates:best.priorityMissDates,priorityOrder:cfg.priorityOrder,passMisses:best.passMiss,passPurchases:best.passMet,passGold:best.passGold,passScheduleNotes:passes.notes,extraGold:best.extraGold,goldAcquisitions:rows.filter(r=>r.type==='acquire_gold').length,optionalGoldUsed:best.optionalGoldUsed,end:balance(best),misses:best.miss+rows.filter(r=>r.type==='warning').length,eventMisses:best.miss-best.passMiss,monthlyPurchasesMissed:best.monthMiss,goals:best.goals,mr:best.mr+best.mobilizationMR,events,stock:best.stock};
}
root.CrystalEngine={plan,date,iso,names,schedule,weekDate,mobilizationBundle,mobilizationRewards,incomeUnits,incomeBetween,passSchedule,priorityGoals,overlordAvailable};
})(typeof self!=='undefined'?self:globalThis);
