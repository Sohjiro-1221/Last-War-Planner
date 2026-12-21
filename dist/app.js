'use strict';
const form=document.getElementById('planner'),statusEl=document.getElementById('saveStatus'),validation=document.getElementById('validation'),button=document.getElementById('generate'),results=document.getElementById('results');
const fields=Array.from(form.elements).filter(x=>x.name),cookieName='crystalPlannerV2',fmt=n=>Math.floor(n).toLocaleString('en-US');
function connectTabs(id,onSelect){
 const list=document.getElementById(id);
 const tabs=Array.from(list.querySelectorAll('[role="tab"]'));
 const panels=tabs.map(tab=>document.getElementById(tab.getAttribute('aria-controls')));
 function select(panelId,moveFocus=false){
  const selected=panels.findIndex(panel=>panel.id===panelId);
  if(selected<0)return;
  tabs.forEach((tab,index)=>{
   const active=index===selected;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   panels[index].hidden=!active;
  });
  onSelect?.(panels[selected],tabs[selected+1],tabs[selected-1]);
  if(moveFocus)tabs[selected].focus();
 }
 tabs.forEach((tab,index)=>{
  tab.addEventListener('click',()=>select(panels[index].id));
  tab.addEventListener('keydown',event=>{
   let next;
   switch(event.key){
    case 'ArrowRight': next=(index+1)%tabs.length; break;
    case 'ArrowLeft': next=(index+tabs.length-1)%tabs.length; break;
    case 'Home': next=0; break;
    case 'End': next=tabs.length-1; break;
    default: return;
   }
   event.preventDefault();
   select(panels[next].id,true);
  });
 });
 return select;
}
const selectPlannerTab=connectTabs('planner-tabs'),selectGoalTab=connectTabs('goal-tabs');
const selectEventTab=connectTabs('event-tabs',(panel,nextTab,previousTab)=>{
 const back=document.getElementById('backHotDeal'),next=document.getElementById('nextHotDeal');
 back.dataset.backPanel=previousTab?.getAttribute('aria-controls')||'goal-funding-panel';
 back.textContent='Back: '+(previousTab?.textContent.trim()||'Funding');
 next.dataset.nextPanel=nextTab?.getAttribute('aria-controls')||'goal-mall-panel';
 next.textContent='Next: '+(nextTab?.textContent.trim()||'Mall');
});

function revealPlannerPanel(target){
 const planner=target.closest('.plannerPanel');
 const goal=target.closest('.goalPanel');
 const event=target.closest('.eventPanel');
 if(planner)selectPlannerTab(planner.id);
 if(goal)selectGoalTab(goal.id);
 if(event)selectEventTab(event.id);
}
document.querySelectorAll('[data-back-panel],[data-next-panel]').forEach(control=>control.addEventListener('click',()=>{
 const panel=document.getElementById(control.dataset.nextPanel||control.dataset.backPanel);
 revealPlannerPanel(panel);
 panel.focus({preventScroll:true});
 panel.closest('.plannerPanel').scrollIntoView({block:'start'});
}));
const aboutDialog=document.getElementById('aboutDialog');
document.getElementById('openAbout').addEventListener('click',()=>aboutDialog.showModal());
document.getElementById('closeAbout').addEventListener('click',()=>aboutDialog.close());

let forecast=null,worker=null,buildRevision=0;
const buildButtons=document.querySelectorAll('[data-build-timeline]');
function setBuildButtons(text,disabled=false){
 const idleLabel=forecast?'Rebuild timeline':'Build my timeline';
 for(const control of buildButtons){
  control.textContent=text??control.dataset.buildLabel??idleLabel;
  if(control.disabled!==disabled)control.disabled=disabled;
 }
}
function reportBuildError(message){
 setBuildButtons('Retry build · '+message);
 validation.textContent=message;
}
const timelineStorageKey='last-war-planner.timeline.v1';

function clearSavedTimeline(){
 try{localStorage.removeItem(timelineStorageKey);}catch{}
}

function saveTimeline(settings,plan){
 try{
  localStorage.setItem(timelineStorageKey,JSON.stringify({settings,plan}));
  return true;
 }catch{
  clearSavedTimeline();
  return false;
 }
}

function pendingGlitterBase(row){
 return row.type==='event'&&row.glitterBaseGoal&&!row.glitterBasePurchased;
}

function showTimeline(plan){
 // Restore older timelines with the same saving classification as a fresh build.
 let restoredSavings=0;
 for(const row of plan.rows){
  if(row.status!=='Shortfall'||!pendingGlitterBase(row)||row.glitterMilestoneCoins<row.glitterMilestoneGoal||
    Object.values(row.glitterPackMissing||{}).some(Boolean))continue;
  row.status='Saving';
  if(row.title.startsWith('No packs funded'))row.title='Save for '+row.glitterBaseName;
  restoredSavings++;
 }
 if(restoredSavings){
  plan.misses=Math.max(0,plan.misses-restoredSavings);
  plan.eventMisses=Math.max(0,plan.eventMisses-restoredSavings);
 }
 forecast=plan;
 render();
 setBuildButtons();
 document.getElementById('exportDebug').disabled=false;
}

function restoreTimeline(){
 try{
  const saved=JSON.parse(localStorage.getItem(timelineStorageKey));
  if(!saved)return;
  if(saved.settings!==JSON.stringify(config())||!Array.isArray(saved.plan?.rows)||!saved.plan.end){
   clearSavedTimeline();
   return;
  }
  showTimeline(saved.plan);
  validation.textContent='Saved timeline restored.';
 }catch{
  forecast=null;
  results.hidden=true;
  document.getElementById('timelineEmpty').hidden=false;
  clearSavedTimeline();
 }
}

const today=new Date(),localDate=t=>t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
form.elements.asOf.value=localDate(today);
const bossDamageInput=form.elements.weeklyBossDamage;
const bossDamageFormat=new Intl.NumberFormat('en-US',{useGrouping:false,maximumFractionDigits:2});
function roundBossDamage(value){
 if(typeof value!=='string'||value.trim()===''||!Number.isFinite(Number(value)))return value;
 return bossDamageFormat.format(Number(value));
}
function migratePlannerSettings(settings){
 if(typeof settings.weeklyBossDamage==='string')settings.weeklyBossDamage=roundBossDamage(settings.weeklyBossDamage);
 const hadGlitterBooleans=['mr4','mr5','reward1000'].some(key=>typeof settings[key]==='boolean');
 const oldGlitterGoal=settings.glitterGoal??(settings.mr5?'5':settings.mr4?'4':settings.reward1000?'1000':hadGlitterBooleans?'3':null);
 if(settings.glitterMilestoneGoal==null||String(settings.glitterMilestoneGoal)==='0')settings.glitterMilestoneGoal='1000';
 settings.glitterPurchaseGoal??=oldGlitterGoal==='4'?'mythic4':oldGlitterGoal==='5'||oldGlitterGoal==null?'mythic5':'mythic3';
 const ownedBases=[
  settings.glitterEnchantedFungusOwned===true?'enchantedFungus':null,
  settings.glitterDualPropellerOwned===true?'dualPropeller':null,
 ].filter(Boolean);
 if(ownedBases.length){
  const activity=TimelineUpdate.readActivity(settings.completedActions||'');
  activity.glitterBasesBought=[...new Set([...activity.glitterBasesBought,...ownedBases])];
  settings.completedActions=JSON.stringify(activity);
 }
 let savedOrder;
 try{savedOrder=JSON.parse(settings.priorityOrder||'[]');}catch{}
 const previousMarketOrder=CrystalEngine.defaultPriorityOrder
  .filter(id=>!['glitterBase','tm400','tm600'].includes(id)&&!id.startsWith('glitterMilestone'))
  .map(id=>id==='tm200'?'tm':id);
 const usedPreviousMarketDefault=Array.isArray(savedOrder)&&savedOrder.length===previousMarketOrder.length&&
  previousMarketOrder.every((id,index)=>id===savedOrder[index]);
 if(CrystalEngine.wasDefaultPriorityOrder(savedOrder)||usedPreviousMarketDefault)settings.priorityOrder='[]';
 else if(oldGlitterGoal==='1000'&&Array.isArray(savedOrder)&&savedOrder.includes('glitter1000')){
  settings.priorityOrder=JSON.stringify([...new Set(savedOrder.map(id=>id==='glitter1000'?'glitterMilestone1000':id))]);
 }
 if(settings.bountyFunding==null)settings.bountyFunding=settings.bountyUseSavedGold===true?'gold':'silver';
 settings.glitterFunding??=settings.glitterUseSavedGold===true?'gold':'silver';
 settings.hotDealsFunding??=settings.hotDealsUseGold===true?'either':'voucher';
 settings.seasonPassFunding??=settings.seasonPassUseGold===true?'either':'voucher';
 settings.weaponPassFunding??=settings.weaponPassUseGold===true?'either':'voucher';
 if(settings.tmGoal==null)settings.tmGoal=['600','all'].includes(settings.tmMode)?'600':'400';
 if(settings.tmFunding==null)settings.tmFunding=settings.tmMode==='save'?'save':'gold';
 for(const [index,pack] of ShopData.mobilization.goldPacks.entries()){
  const key='tmPack'+index;
  if(settings[key]==null)settings[key]=String(settings.tmMode==='all'?pack.limit:0);
 }
 const oldCoverage=Number(settings.weeklyDays_takeAll);
 if(settings.pass_takeAll&&settings.weeklyDays_takeAll!=null&&settings.weeklyDays_takeAll!==''&&Number.isInteger(oldCoverage)&&oldCoverage>=0&&oldCoverage<=9999){
  for(const id of TimelineUpdate.weeklyPassIds){
   const key=TimelineUpdate.daysField(id),days=settings[key];
   if(days==null||days===''||Number(days)<oldCoverage)settings[key]=String(oldCoverage);
  }
 }
 if(settings.bountyGoal==null||String(settings.bountyGoal)==='0')settings.bountyGoal='2000';
 const finishedRounds=Number(settings.bullCurrentRounds);
 if(settings.bullCurrentRound==null&&settings.bullCurrentRounds!=null&&settings.bullCurrentRounds!==''&&Number.isInteger(finishedRounds)&&finishedRounds>=0&&finishedRounds<=20){
  settings.bullCurrentRound=String(Math.min(20,finishedRounds+1));
  if(finishedRounds===20&&settings.currentEventStatus==='partial')settings.currentEventStatus='complete';
 }
 if(settings.currentEventStatus!=null)return;
 const saved=TimelineUpdate.readActivity(settings.completedActions||'');
 const [event,start]=String(settings.eventProgressScope||'').split('@');
 const legacy={
  'Glittering Market':{glitterCurrentMythics:'mythics'},
  Bullseye:{bullCurrentProgress:'ammoUsed'},
  'Total Mobilization':{mobCurrentProgress:'couponsSpent',mobCurrentCoupons:'couponsOnHand'}
 };
 const progress=Object.fromEntries(Object.entries(legacy[event]||{}).flatMap(([field,key])=>{
  const raw=settings[field],value=Number(raw);
  return raw!==''&&raw!=null&&Number.isSafeInteger(value)&&value>=0?[[key,value]]:[];
 }));
 if(start&&Object.keys(progress).length){
  saved.progress={...(saved.progress?.start===start?saved.progress:{start}),...progress};
  settings.completedActions=JSON.stringify(saved);
 }
 const hasProgress=[settings.bountyCurrentProgress,settings.glitterCurrentCoinsBought,settings.glitterCurrentProgress].some(value=>Number(value)>0)||
  (saved.progress&&(!start||saved.progress.start===start)&&Object.entries(saved.progress).some(([key,value])=>key!=='freeCoins'&&typeof value==='number'&&value>0));
 settings.currentEventStatus=settings.isFinished===true?'complete':hasProgress?'partial':'none';
}
function state(){return {bountyGoal:'2000',currentEventStatus:'none',...Object.fromEntries(fields.filter(el=>el.type!=='radio'||el.checked).map(el=>[el.name,el.type==='checkbox'?el.checked:el.value]))};}
function config(){
 const raw=state(),c={};
 for(const el of fields)c[el.name]=el.type==='number'||el.name==='weeks'||el.name==='bountyGoal'?Number(raw[el.name]):raw[el.name];
 c.bountyUseSavedGold=c.bountyFunding==='gold';
 c.glitterUseSavedGold=c.glitterFunding==='gold';
 for(const key of Object.keys(raw))if(key==='monthlyDaysLeft'||key.startsWith('weeklyDays_'))c[key]=raw[key]===''?'':Number(raw[key]);if(c.seasonTiming==='pre1'||c.seasonTiming==='pre2'){c.phaseWeek=Number(c.seasonTiming.slice(3));c.seasonTiming='pre';}c.timelineSeason=Number(c.passSeason);if(c.timelineSeason===0&&!['pre','pre1','pre2'].includes(c.seasonTiming))c.seasonTiming='none';c.phase=c.seasonTiming.startsWith('week')?'season':'offseason';c.seasonCurrentWeek=c.phase==='season'?Number(c.seasonTiming.slice(4)):1;if(c.seasonTiming==='post')c.event=['Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'][(Number(c.phaseWeek)-1)%4];try{c.priorityOrder=JSON.parse(c.priorityOrder||'[]');if(Array.isArray(c.priorityOrder))c.priorityOrder=c.priorityOrder.flatMap(id=>id==='bounty'?['bountyII','bountyIII']:id);if(!Array.isArray(c.priorityOrder))c.priorityOrder=[];}catch{c.priorityOrder=[];}c.shopTargets=Object.fromEntries(['s','g','v','pw','pa','pp','d'].map(k=>[k,c['target_'+k]||0]));
 c.glitterMilestoneGoal=Number(c.glitterMilestoneGoal);
 c.glitterPackTargets={};for(const n of [200,500,1000]){c.glitterPackTargets['gold'+n]=c['glitterBuyGold'+n];c['glitterGold'+n]=c.glitterUseSavedGold?({200:5,500:2,1000:2}[n]):c['glitterBuyGold'+n];}c.glitterStoredGoldOnly=false;c.buy6=c.bountyII>0||c.bountyIII>0;
 c.tmGoal=Number(c.tmGoal);
 c.priorityOrder=CrystalEngine.normalizePriorities(c.priorityOrder,c.tmGoal);
 c.tmMode=c.tmFunding;
 c.tmPacks=c.tmGoal/10;
 c.tmPackTargets=ShopData.mobilization.goldPacks.map((_,index)=>c['tmPack'+index]);
 c.monthlyEarly=false;c.glitterSix=c.glitterII===6;c.finished=c.currentEventStatus==='complete'?'yes':'no';for(const key of ['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget','goldDailyLeft','goldWeeklyLeft','goldMonthlyLeft'])c[key]=raw[key]===''?null:Number(raw[key]);c.useGold=true;c.allowExtraGold=c.goldMode==='gold';c.factory=(ShopData.factoryOutputPer3Hours[c.factoryLevel]||0)*56;c.weeklyBoss=ShopData.bossReward(c.weeklyBossDamage,c.timelineSeason);if(ShopData.bossDamageCap(c.timelineSeason+1))c.nextSeasonWeeklyBoss=ShopData.bossReward(c.weeklyBossDamage,c.timelineSeason+1);c.dailyBoss=2500*6;c.vs=6500*6;c.earlyPurchases=true;c.sixDayIncome=true;c.dailyAmmo=true;c.boundedForecast=true;c.flexiblePasses=true;c.singleEW=true;const dayMs=86400000,begin=CrystalEngine.date(c.asOf||localDate(today)),monday=begin-((new Date(begin).getUTCDay()+6)%7)*dayMs;if(c.phase==='season'){c.nextSeasonDate='unknown';c.weeks=13-c.seasonCurrentWeek;}else if(c.seasonTiming==='pre'){c.phaseWeek=Math.min(2,Math.max(1,Number(c.phaseWeek)));c.nextSeasonDate=CrystalEngine.iso(monday+(3-c.phaseWeek)*7*dayMs);c.weeks=15-c.phaseWeek;}else c.weeks=c.nextSeasonDate&&c.nextSeasonDate!=='unknown'?Math.round((CrystalEngine.date(c.nextSeasonDate)-monday)/(7*dayMs))+12:8;c.weaponSeason=c.timelineSeason===0?1:c.timelineSeason+(c.phase==='season'?0:1);c.weeks+=8;c.capSilver=50;c.capGold=24;c.capVoucher=20;c.remainingAmmo=110;c.remainingCoins=360;c.weekly=c.factory+c.dailyBoss+c.weeklyBoss+c.vs;c.vipTargets={};for(const key of ['taylor','shirley'])if(raw['vipTarget_'+key]!=='')c.vipTargets[key]=Number(raw['vipTarget_'+key]);c.vipBought=Array.from({length:14},(_,i)=>i+1).filter(level=>c['vipBought'+level]);
 if(raw.completedActions)c.completedActions=TimelineUpdate.readActivity(raw.completedActions,c.asOf);
 else delete c.completedActions;
 c.glitterBasePurchased=c.completedActions?.glitterBasesBought.includes(c.glitterPurchaseGoal)??false;
 for(const field of currentProgressInputs())if(c.currentEventStatus!=='partial'||raw[field.name]==='')delete c[field.name];
 delete c.eventProgressScope;
 return c;
}
function store(){try{const encoded=encodeURIComponent(JSON.stringify(state())),suffix='; Max-Age=31536000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');const pieces=encoded.match(/.{1,3500}/g)||[''];if(pieces.length>8)throw Error();if(pieces.length===1)document.cookie=cookieName+'='+encoded+suffix;else{for(let i=0;i<pieces.length;i++)document.cookie=cookieName+'_'+i+'='+pieces[i]+suffix;document.cookie=cookieName+'=parts:'+pieces.length+suffix;}const expected=pieces.length===1?encoded:'parts:'+pieces.length;const saved=document.cookie.split('; ').includes(cookieName+'='+expected)&&(pieces.length===1||pieces.every((p,i)=>document.cookie.split('; ').includes(cookieName+'_'+i+'='+p)));statusEl.textContent=saved?'Saved in this browser':'Cookies unavailable · inputs not saved';}catch{statusEl.textContent='Cookies unavailable · inputs not saved';}}
function restore(){try{const raw=document.cookie.split('; ').find(x=>x.startsWith(cookieName+'='));if(!raw)return;let encoded=raw.slice(cookieName.length+1);if(encoded.startsWith('parts:')){const count=Number(encoded.slice(6));if(!Number.isInteger(count)||count<1||count>8)throw Error();encoded=Array.from({length:count},(_,i)=>{const part=document.cookie.split('; ').find(x=>x.startsWith(cookieName+'_'+i+'='));if(!part)throw Error();return part.slice((cookieName+'_'+i+'=').length);}).join('');}const data=JSON.parse(decodeURIComponent(encoded));migratePlannerSettings(data);if(data.glitterII==null)data.glitterII=data.glitterSix===false?'0':'6';if(data.bountyII==null&&typeof data.buy6==='boolean')data.bountyII=data.buy6?'6':'0';if(data.seasonTiming==='pre')data.seasonTiming='pre'+(Number(data.phaseWeek)===2?2:1);for(const type of ['Tank','Air','Missile'])data['weapon'+type+'Premium']=!!(data['weapon'+type+'Premium']||data['weapon'+type+'Advanced']);if(!data.seasonTiming){data.seasonTiming=data.phase==='season'?'week'+(data.seasonCurrentWeek||1):'post';data.phaseWeek=String(Math.max(0,['Total Mobilization','Bounty Hunter','Glittering Market','Bullseye'].indexOf(data.event))+1);}for(const type of ['Tank','Air','Missile'])for(const tier of ['Advanced','Premium'])if(typeof data['weapon'+type+tier]!=='boolean'&&typeof data['pass_weapon'+tier]==='boolean')data['weapon'+type+tier]=data['pass_weapon'+tier];if(!data.factoryLevel&&data.factory){const level=ShopData.factoryOutputPer3Hours.findIndex(n=>n*56===Number(data.factory));if(level>0)data.factoryLevel=String(level);}if(typeof data.buy6!=='boolean'&&(typeof data.buy5==='boolean'||typeof data.extra6==='boolean'))data.buy6=!!(data.buy5||data.extra6);if(data.asOf){form.elements.asOf.value=data.asOf;}if(!data.seasonCurrentWeek&&data.seasonWeek){const elapsed=Math.floor((CrystalEngine.date(form.elements.asOf.value)-CrystalEngine.weekDate(data.seasonWeek))/(7*86400000))+1;if(elapsed>=1&&elapsed<=8)data.seasonCurrentWeek=String(elapsed);}if(!data.nextSeasonDate&&data.nextSeasonKnown==='known'&&data.nextSeasonWeek)data.nextSeasonDate=CrystalEngine.iso(CrystalEngine.weekDate(data.nextSeasonWeek));if(!['free','gold'].includes(data.goldMode))data.goldMode=data.goldMode==='extra'?'gold':'free';for(const el of fields){if(el.name==='nextSeasonDate')continue;if(el.type==='radio'){if(typeof data[el.name]==='string')el.checked=el.value===data[el.name];}else if(el.type==='checkbox'){if(typeof data[el.name]==='boolean')el.checked=data[el.name];}else if(typeof data[el.name]==='string'){const old=el.value;el.value=el.name==='remainingCoins'?String(Math.min(360,Number(data[el.name]))):data[el.name];if(!el.checkValidity()||(!el.value&&!['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget'].includes(el.name)))el.value=old;}}scheduleControls();const seasonDate=form.elements.nextSeasonDate;if(!seasonDate.disabled&&Array.from(seasonDate.options).some(o=>o.value===data.nextSeasonDate))seasonDate.value=data.nextSeasonDate;}catch{statusEl.textContent='Saved inputs could not be read';}}
function changed(event){if(!saveCurrentProgressInput(event))return;
 const setting=event?.target?.name||'';
 const scope=form.elements.eventProgressScope.value;
 if(form.elements.currentEventStatus.value==='complete'&&(
  (/^tm(?:Goal|Funding|Pack[0-4])$/.test(setting)&&scope.startsWith('Total Mobilization@'))||
  (setting.startsWith('glitter')&&!setting.startsWith('glitterCurrent')&&scope.startsWith('Glittering Market@'))
 )){
  form.elements.currentEventStatus.value='partial';
 }
 buildRevision++;clearSavedTimeline();normalizeGoldBudgets(event?.target?.name);if(/^seasonPack[1-4]$/.test(event?.target?.name||"")){const tier=Number(event.target.name.slice(10));for(let i=1;i<=4;i++){if(event.target.checked&&i<tier)form.elements["seasonPack"+i].checked=true;if(!event.target.checked&&i>tier)form.elements["seasonPack"+i].checked=false;}}document.getElementById("exportDebug").disabled=true;syncFundingMode();scheduleControls();updatePassControls();renderPriorities();updateFactoryOutput();updateVipControls();store();if(forecast){results.hidden=true;document.getElementById('timelineEmpty').hidden=false;forecast=null;}if(worker){worker.terminate();worker=null;}setBuildButtons();validation.textContent='';}
document.querySelectorAll('.fundingCard').forEach(card=>card.addEventListener('click',event=>{if(event.target.closest('label,input'))return;const radio=card.querySelector('input[name="goldMode"]');if(!radio.checked){radio.checked=true;changed();}}));
function syncFundingMode(){const gold=form.elements.goldMode.value==='gold';document.getElementById('goldBudgetFields').classList.toggle('inactive',form.elements.goldMode.value!=='gold');for(const key of ['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget','goldDailyLeft','goldWeeklyLeft','goldMonthlyLeft'])form.elements[key].disabled=form.elements.goldMode.value!=='gold';syncBudgetLeft();}
const currentProgressInputs=()=>[...form.querySelectorAll('[data-current-progress] input')];
function syncCurrentGoalProgress(){
 const cfg=config();
 let day,scheduled;
 try{
  day=CrystalEngine.date(cfg.asOf);
  scheduled=CrystalEngine.schedule(cfg);
 }catch{}
 const event=scheduled?.events.find(item=>item.current&&day>=item.start&&day<=item.end);
 const active=event?.name,start=event?CrystalEngine.iso(event.start):'',scope=event?active+'@'+start:'';
 const remembered=form.elements.eventProgressScope;
 const activity=TimelineUpdate.readActivity(form.elements.completedActions.value);
 if(scheduled&&remembered.value!==scope){
  if(remembered.value){
   for(const input of currentProgressInputs())input.value='';
   form.elements.currentEventStatus.value='none';
   if(event&&activity.progress?.start===start){
    activity.progress=null;
    form.elements.completedActions.value=JSON.stringify(activity);
   }
  }
  remembered.value=scope;
 }

 const controls=document.getElementById('currentEventControls');
 const hasRewards=!!event&&active!=='Total Mobilization';
 controls.hidden=controls.disabled=!hasRewards;
 document.getElementById('currentEventProgressTitle').textContent=hasRewards?active+' Rewards':'Current Event Rewards';
 for(const wrapper of form.querySelectorAll('[data-current-progress]')){
  const matching=hasRewards&&wrapper.dataset.currentProgress===active;
  wrapper.hidden=!matching;
  for(const input of wrapper.querySelectorAll('input'))input.disabled=!matching||form.elements.currentEventStatus.value!=='partial';
 }

 const hasPacks=renderEventPackProgress(cfg,event,day,activity,document.getElementById('currentEventPackProgress'));
 const hasPasses=renderCurrentPassProgress(cfg,scheduled,day,activity,document.getElementById('currentPassProgress'));
 const hasMall=syncCurrentMallProgress(cfg);
 document.getElementById('currentProgressEmpty').hidden=!!(hasRewards||hasPacks||hasPasses||hasMall);
}

function renderEventPackProgress(cfg,event,day,activity,section){
 let packs=CrystalEngine.eventProgressPacks[event?.name]||[];
 const start=event?CrystalEngine.iso(event.start):null;
 const progress=activity.progress?.start===start?activity.progress:null;
 if(event?.name==='Total Mobilization'){
  const bundle=CrystalEngine.mobilizationBundle(cfg.tmPacks,[],cfg.tmPackTargets);
  packs=packs.filter(pack=>bundle?.counts[pack.id]||progress?.mobilizationPacks?.[pack.id]);
 }
 const packFields=section.querySelector('.current-progress-fields');
 section.hidden=!packs.length;
 const packScope=packs.map(pack=>pack.id).join(',');
 if(packFields.dataset.eventScope!==packScope){
  packFields.dataset.eventScope=packScope;
  packFields.innerHTML=packs.map(pack=>{
   const limit=TimelineUpdate.eventPackLimit(pack);
   return '<label class="current-progress-count"><span class="current-progress-item">'+progressIcon(pack.icon)+esc(pack.label)+'</span>'+
    '<span class="current-progress-quantity"><input type="number" min="0" max="'+limit+
    '" inputmode="numeric" step="1" value="0" data-event-pack-id="'+pack.id+'"><small aria-hidden="true"> / '+limit+'</small></span></label>';
  }).join('');
 }
 if(event){
  const date=CrystalEngine.iso(day);
  for(const input of packFields.querySelectorAll('input')){
   if(input!==document.activeElement)input.value=TimelineUpdate.eventPackValue(progress,input.dataset.eventPackId,date);
  }
 }
 return !!packs.length;
}

function progressIcon(icon){
 return icon?'<img class="packMetaIcon" src="assets/'+icon+'.png" alt="" width="24" height="24"> ':'';
}

function renderCurrentPassProgress(cfg,scheduled,day,activity,container){
 const selections={...cfg,completedActions:null,pass_monthly:false,pass_takeAll:false,
  pass_core:false,pass_parts:false,pass_components:false,pass_exp:false,pass_coin:false};
 const items=scheduled?CrystalEngine.passSchedule(selections,scheduled).items:[];
 const active=items.filter(pass=>pass.start<=day&&day<=pass.end&&['Event','Season','Release','Season Resource'].includes(pass.frequency));
 container.hidden=!active.length;
 const signature=JSON.stringify(active.map(pass=>[pass.id,pass.name,pass.start,pass.end]));
 if(container.dataset.passScope!==signature){
  container.dataset.passScope=signature;
  const groups=[
   ['Hot Deals Battle Passes',active.filter(pass=>pass.frequency==='Event')],
   ['Season Store Purchases',active.filter(pass=>pass.frequency!=='Event')]
  ];
  const currentWeek=scheduled?.weeklyHeaders?.find(week=>week.start<=day&&day<=week.end);
  const season=currentWeek?.position.passSeason??cfg.timelineSeason;
  container.innerHTML=groups.filter(([,passes])=>passes.length).map(([title,passes])=>
   '<fieldset class="current-progress-group"><legend>'+title+'</legend><p class="hint">Check each purchase you have already made.</p><div class="current-progress-fields">'+
   passes.map(pass=>{
    const icon=pass.frequency==='Season Resource'?ShopData.seasons[season]?.icon:
     pass.id.startsWith('hero')?'heroChoice':pass.id.startsWith('overlord')?'bondBadge':
     pass.id.startsWith('drone')?'droneChipChoiceUR':pass.voucher;
    return '<label class="check current-progress-pass"><input type="checkbox" data-current-pass-key="'+
     pass.id+'@'+CrystalEngine.iso(pass.start)+'" data-current-pass-end="'+CrystalEngine.iso(pass.end)+'">'+
     '<span class="current-progress-item">'+progressIcon(icon)+esc(pass.name)+'</span></label>';
   }).join('')+'</div></fieldset>'
  ).join('');
 }
 for(const input of container.querySelectorAll('[data-current-pass-key]')){
  input.checked=Boolean(activity.passes[input.dataset.currentPassKey]);
 }
 return Boolean(active.length);
}

function syncCurrentMallProgress(cfg){
 const section=document.getElementById('currentMallProgress');
 let hasMall=false;
 for(const wrapper of section.querySelectorAll('[data-mall-progress]')){
  const id=wrapper.dataset.mallProgress,selected=TimelineUpdate.mallPassSelected(cfg,id);
  wrapper.hidden=!selected;
  wrapper.querySelector('input').disabled=!selected;
  if(!selected)continue;
  hasMall=true;
  const {label,icon}=mallPassDisplay(id,cfg.timelineSeason);
  wrapper.querySelector('[data-mall-progress-label]').textContent=label;
  wrapper.querySelector('[data-mall-progress-icon]').src=icon;
 }
 section.hidden=!hasMall;
 return hasMall;
}

function saveCurrentProgressInput(event){
 const input=event?.target,hasPack=input?.dataset?.eventPackId!=null,hasGlitterTally=input?.name==='glitterCurrentCoinsBought';
 if(!hasPack&&!hasGlitterTally&&!input?.dataset?.currentPassKey)return true;
 if(hasGlitterTally&&!input.validity.valid)return false;
 if(hasPack&&event.type==='input'&&!input.validity.valid)return false;
 if(hasPack&&event.type==='change')input.value=goalPackQuantity(input);
 const field=form.elements.completedActions,activity=TimelineUpdate.readActivity(field.value);
 const [eventName,start]=form.elements.eventProgressScope.value.split('@');
 if(hasGlitterTally){
  if(eventName!=='Glittering Market'||!start)return false;
  const progress=activity.progress?.start===start?activity.progress:null;
  if(input.value===''){
   if(progress)delete progress.coinsBought;
  }else activity.progress={...(progress||{start}),coinsBought:input.valueAsNumber};
 }else if(!updateGoalPurchase(input,activity,start,form.elements.asOf.value))return false;
 field.value=JSON.stringify(activity);
 return true;
}

function goalPackQuantity(input){
 return Math.min(Number(input.max),Math.max(0,Math.floor(Number(input.value)||0)));
}

function updateGoalPurchase(input,activity,start,day){
 const {eventPackId:packId,currentPassKey:passKey}=input.dataset;
 if(passKey){
  const match=/^seasonPack([1-4])@(.+)$/.exec(passKey);
  const fields=match?Array.from(input.form.querySelectorAll('[data-current-pass-key]')).filter(peer=>{
   const tier=/^seasonPack([1-4])@(.+)$/.exec(peer.dataset.currentPassKey);
   return tier&&tier[2]===match[2]&&(input.checked?tier[1]<=match[1]:tier[1]>=match[1]);
  }):[input];
  for(const peer of fields){
   peer.checked=input.checked;
   if(input.checked)activity.passes[peer.dataset.currentPassKey]=peer.dataset.currentPassEnd;
   else delete activity.passes[peer.dataset.currentPassKey];
  }
 }else if(packId!=null&&start){
  const progress=activity.progress?.start===start?activity.progress:{start};
  TimelineUpdate.setEventPackValue(progress,packId,day,goalPackQuantity(input));
  activity.progress=progress;
 }else return false;
 return true;
}

function scheduleControls(){
 normalizeWeeklyPassSelection();
 const c=config(),zero=c.timelineSeason===0,inSeason=c.phase==='season',pre=c.seasonTiming==='pre',select=form.elements.nextSeasonDate;
 document.getElementById('seasonTimingControls').hidden=false;const timing=form.elements.seasonTiming;for(const opt of timing.options){opt.hidden=zero?!['none','pre1','pre2'].includes(opt.value):opt.value==='none';opt.disabled=opt.hidden;}if(zero&&!['none','pre1','pre2'].includes(timing.value))timing.value='none';if(!zero&&timing.value==='none'){timing.value='week1';scheduleControls();return;}document.getElementById('phaseWeekControl').hidden=zero||inSeason||pre;form.elements.phaseWeek.required=!zero&&!inSeason&&!pre;
 document.getElementById('offseasonControls').hidden=zero||!pre;
 const nextSeason=c.timelineSeason+1;for(const week of [1,2])form.elements.seasonTiming.querySelector('option[value="pre'+week+'"]').textContent='Pre-Season S'+nextSeason+' · Week '+week;
 document.getElementById('phaseWeekLabel').textContent=pre?'Pre-Season S'+nextSeason+' week':'Post-Season week';

 if(!c.asOf){syncCurrentGoalProgress();return;}
 const begin=CrystalEngine.date(c.asOf),monday=begin-((new Date(begin).getUTCDay()+6)%7)*86400000,week=7*86400000;
 form.elements.phaseWeek.max=pre?'2':'999';if(pre&&Number(form.elements.phaseWeek.value)>2)form.elements.phaseWeek.value='2';
 const selected=select.value;select.disabled=inSeason||pre;
 document.getElementById('seasonDateLabel').textContent=inSeason?'Season started':pre?'Season starts':'Next season starts';
 if(inSeason||pre){const value=CrystalEngine.iso(inSeason?monday-(c.seasonCurrentWeek-1)*week:CrystalEngine.date(c.nextSeasonDate));select.innerHTML='<option value="'+value+'">'+short(value)+'</option>';select.value=value;}
 else {const earliest=zero?monday+2*week:Math.max(monday+3*week,monday-(Number(c.phaseWeek||1)-1)*week+6*week);select.innerHTML='<option value="unknown">Unknown</option>'+Array.from({length:26},(_,i)=>{const value=CrystalEngine.iso(earliest+i*week);return '<option value="'+value+'">'+short(value)+'</option>';}).join('');select.value=Array.from(select.options).some(o=>o.value===selected)?selected:'unknown';}
 document.getElementById('scheduleHint').textContent=zero?'Season 0 event dates are not modeled.':pre?'Two pre-season weeks, followed by the eight-week season and three off-season cycles.':inSeason?'Forecast covers the rest of this season and three four-week off-season cycles.':select.value==='unknown'?'Forecast covers the next sixteen weeks.':'The final two weeks before the next season are pre-season. Forecast ends after that season and three off-season cycles.';

 syncCurrentGoalProgress();
}
function check(){
 // Reveal invalid inputs before asking the browser to focus and explain them.
 const invalid=Array.from(form.elements).find(control=>control.willValidate&&!control.validity.valid);
 if(invalid){
  revealPlannerPanel(invalid);
  reportBuildError('Check the highlighted setting.');
  invalid.reportValidity();
  return false;
 }
 const c=config();try{const scheduled=CrystalEngine.schedule(c);CrystalEngine.passSchedule(c,scheduled);if(c.shopSilver>c.capSilver||c.shopGold>c.capGold||c.shopVouchers>c.capVoucher)throw Error('Remaining shop purchases cannot exceed the monthly shop limits.');}catch(e){reportBuildError(e.message);return false;}return true;}
function build(){if(!check())return;const revision=++buildRevision,settings=config(),signature=JSON.stringify(settings);document.getElementById("exportDebug").disabled=true;store();setBuildButtons('Building timeline…',true);validation.textContent='Building timeline.';
 const finish=r=>{
  if(revision!==buildRevision)return;
  worker=null;
  showTimeline(r);
  const saved=saveTimeline(signature,r);
  validation.textContent=saved?'Timeline built.':'Timeline built. Browser storage could not save it for refresh.';
  if(!saved)setBuildButtons('Rebuild timeline · Plan could not be saved');
  selectPlannerTab('planner-timeline-panel');
  const heading=document.getElementById('planHeading');
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:'start'});
 };
 const fail=e=>{
  if(revision!==buildRevision)return;
  worker=null;
  reportBuildError(e);
 };
 if(location.protocol==='file:'){setTimeout(()=>{try{if(revision===buildRevision)finish(CrystalEngine.plan(settings));}catch(e){fail(e.message);}},30);return;}
 const buildWorker=new Worker('worker.js');
 worker=buildWorker;
 buildWorker.onmessage=e=>{
  if(revision!==buildRevision)return;
  if(e.data.progress){
   setBuildButtons('Planning '+short(e.data.progress.date)+' · '+e.data.progress.percent+'%',true);
   return;
  }
  buildWorker.terminate();
  if(e.data.error)fail(e.data.error);
  else finish(e.data.result);
 };
 buildWorker.onerror=()=>{
  buildWorker.terminate();
  fail('the calculation worker could not start. Please reload and try again.');
 };
 buildWorker.postMessage(settings);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function vipMark(text,key){
 const icon=ShopData.vipSurvivors[key]?.shardIcon;
 return '<span class="resourceMark vip">'+(icon?'<img class="resourceIcon" src="'+icon+'" alt="" width="20" height="20">':'')+esc(text)+'</span>';
}
function resourceText(text){return esc(String(text).replace(/Gear Blueprints? \(UR\)/g,match=>match.includes('Blueprints')?'Legendary Blueprints':'Legendary Blueprint').replace(/\bMR(?: blueprints?)?\b/gi,'Mythic Blueprints')).replace(/Premium Battle Pass vouchers?(?: I)?/gi,'Premium Battle Pass Voucher I').replace(/Advanced Battle Pass vouchers?(?: I)?/gi,'Advanced Battle Pass Voucher I').replace(/(VIP \d+ Exclusive Pack|(?:[\d,]+\s+(?:more\s+)?)?(?:Adventurer Taylor|Agent Shirley)(?: Shards)?)|(?:[\d,]+\s*(?:×\s*)?)?(?:Daily (?:Premium|Luxury) Bounty Bullet Pack|Glitter Coin Value Pack I{2,3}|(?:Premium|Luxury|Supreme) Glitter Coin Pack|Bounty Bullet Value Pack I{2,3}|Bounty Voucher Pack V|Decoration Chests?|Loot Special Ammo Pack II|Preparation (?:Value|Premium|Rare|Deluxe|Super) Packs?|Luxury Choice Chests?|Legendary Blueprints?|Armament Core(?! Weekly))|Bounty Hunter|Glittering Market|Bullseye|Total Mobilization|Season Pass|(?:4th|5th) Mythic Blueprints|Luxury Choice Chests?|Valor Badges?|Legendary Blueprints?|Armament Core(?! Weekly)|[A-Za-z]+ Exclusive Weapon Pass|Glitter Coin Value Pack I{2,3}|(?:Premium|Luxury|Supreme) Glitter Coin Pack|Loot Special Ammo Pack II|Preparation (?:Value|Premium|Rare|Deluxe|Super) Pack|(?:Hero Growth|Overlord Training|Drone Training)(?: Advanced| Premium)?(?: Battle Pass)?|(?:Advanced|Luxury) Season Pass|Season (?:Advanced|Luxury)(?: Pass)?|(?:Super Monthly|Weekly Take All|(?:Armament Core|Drone Parts|Drone Components|EXP|Coin|Diamond|Food|Iron) Weekly)(?: Pass)?|[\d,]+(?:\.\d+)?\s+(?:Weekly Take All|Advanced Battle Pass|Premium Battle Pass|Monthly Pass|Mobilization Pack|Bounty|Pack)?\s*(?:Vouchers?|vouchers?)(?: I)?|[\d,]+(?:\.\d+)?\s+(?:(?:more|additional)\s+)?(?:Amethyst Crystals?|[Cc]rystals?|Mythic Blueprints?|MR(?: blueprints?)?|(?:Mobilization )?[Cc]oupons|[Aa]mmo|Bounty Bullets?|Gold(?: Bricks)?|Silver(?: Bricks)?|Diamonds|(?:Glitter )?[Cc]oins)|Bounty Bullet Value Pack I{2,3}/g,(value,vip,offset,source)=>{if(vip){
 const key=value.endsWith(' Shards')?(value.includes('Adventurer Taylor')?'taylor':'shirley'):null;
 return vipMark(value,key);
}if(/^\s+(?:Shop\s+)?(?:exchange|purchase)/i.test(source.slice(offset+value.length)))return value;const lower=value.toLowerCase(),kind=/total mobilization/.test(lower)?'mob':/glittering market/.test(lower)?'coins':/bullseye/.test(lower)?'ammo':/decoration chest/.test(lower)?'decorationChestUR':/luxury choice chest/.test(lower)?'luxuryChest':/valor badges?/.test(lower)?'valorBadge':/legendary blueprints?/.test(lower)?'urBlueprint':/armament core/.test(lower)&&!lower.includes('weekly')?'coreReward':/hero growth/.test(lower)?'bounty':/overlord training|glitter coin/.test(lower)?'coins':/drone training|loot special/.test(lower)?'ammo':/preparation /.test(lower)?'mob':/^season |season pass|exclusive weapon pass/.test(lower)?'season':/super monthly|weekly/.test(lower)&&!lower.includes('voucher')?'pass':lower.includes('diamonds')?'diamonds':lower.includes('crystal')?'crystal':(lower.includes('mr')||lower.includes('mythic'))?'mr':lower.includes('bounty')?'bounty':lower.includes('coupon')?'coupons':lower.includes('ammo')?'ammo':lower.includes('gold')?'gold':lower.includes('silver')?'silver':lower.includes('coin')?'coins':/weekly|advanced|premium|monthly/.test(lower)?'pass':'mob';const battleReward=/hero growth/.test(lower)?'hero':/overlord training/.test(lower)?'gorilla':/drone training/.test(lower)?'drone':null;const weeklyReward=!lower.includes('voucher')?lower.includes('armament core')?'armamentCore':lower.includes('drone parts')?'droneParts':lower.includes('drone components')?'droneComponents':lower.includes('exp weekly')?'heroExp':lower.includes('coin weekly')?'coinChest':lower.includes('diamond weekly')?'diamonds':lower.includes('food weekly')?'foodChest':lower.includes('iron weekly')?'ironChest':null:null;const icon=(kind==='season'?(lower.includes('advanced')?'advancedPass':'premiumPass'):null)||(kind==='coreReward'?'armamentCore':null)||(lower.includes('bounty voucher')?'bountyVoucher':null)||battleReward||weeklyReward||(kind==='pass'?(lower.includes('weekly')?'weeklyTakeAll':lower.includes('advanced')?'advancedPass':lower.includes('premium')?'premiumPass':lower.includes('monthly')?'monthlyPass':null):kind==='mob'?'voucher':kind);const sources={bountyVoucher:'assets/bountyVoucher.png',decorationChestUR:'assets/decorationChestUR.png',season:'assets/premiumPass.png',luxuryChest:'assets/luxuryChest.png',valorBadge:'assets/valorBadge.png',urBlueprint:'assets/legendaryBlueprint.png',hero:'assets/heroChoice.png',gorilla:'assets/bondBadge.png',drone:'assets/droneChipChoiceUR.png',diamonds:'assets/diamonds.png',droneParts:'assets/droneParts.png',heroExp:'assets/heroExp.png',coinChest:'assets/coinChest.png',foodChest:'assets/foodChest.png',ironChest:'assets/ironChest.png',droneComponents:'assets/droneComponent4.png',armamentCore:'assets/armamentCore.png',monthlyPass:'assets/monthlyPass.png',crystal:'assets/crystal.png',gold:'assets/gold.png',silver:'assets/silver.png',ammo:'assets/ammo.png',coins:'assets/glitterCoin.png',voucher:'assets/mobilizationVoucher.png',weeklyTakeAll:'assets/weeklyTakeAll.png',advancedPass:'assets/advancedPass.png',premiumPass:'assets/premiumPass.png',mr:'assets/mythicBlueprint.png',bounty:'assets/bountyBullet.png',coupons:'assets/mobilizationCoupon.png'};value=value.replace(/\s*×\s*/g,' ');return '<span class="resourceMark '+kind+'">'+(icon&&sources[icon]?'<img class="resourceIcon" src="'+sources[icon]+'" alt="" width="20" height="20" loading="lazy">':'')+value.replace(/\b[a-z]/g,c=>c.toUpperCase())+'</span>';});}
const short=s=>new Date(s+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const weekAccent=row=>ShopData.seasons[row?.seasonNumber]?.color||'#bba0de';
const weekPhase=row=>row?.isSeason?'active':row?.title.startsWith('Pre-Season')?'pre':'post';
function render(){document.getElementById('timelineEmpty').hidden=true;results.hidden=false;const current=config();const last=CrystalEngine.iso(CrystalEngine.schedule(current).lastDay);document.getElementById('planHeading').textContent=current.weeks+' weeks · '+short(current.asOf)+' – '+short(last);const eventRows=forecast.rows.filter(r=>r.type==='event'||r.type==='event_purchase'||r.type==='pass'||r.type==='vip_goal'),missed=eventRows.filter(r=>r.status==='Shortfall').length,skipped=eventRows.filter(r=>r.status==='Skipped').length;
 document.getElementById('metrics').innerHTML=[['Ending crystals',fmt(forecast.end.crystals),'Across '+config().weeks+' weeks'],['Projected Mythic Blueprints',fmt(forecast.mr),'Bullseye + Glittering + Mobilization'],['Selected goals met',fmt(forecast.goals+(forecast.passPurchases||0)),'Event, pass and VIP goals'],['Goal shortfalls',fmt(missed+forecast.rows.filter(r=>r.type==='warning').length),missed+' event, pass or VIP gaps · '+skipped+' planned skips']].map(([a,b,c])=>'<div class="metric"><span>'+a+'</span><strong>'+b+'</strong><small>'+c+'</small></div>').join('');
 const first=eventRows.find(r=>r.status==='Shortfall');
 const outlook=document.getElementById('outlook');
 outlook.classList.toggle('outlookShortfall',Boolean(first)||forecast.rows.some(r=>r.type==='warning'));
 outlook.textContent=first?'First unmet goal: '+first.title+' on '+short(first.date)+'. The planned result falls below a selected target. Expand its row for the funding details.':forecast.rows.some(r=>r.type==='warning')?'One or more monthly shop targets remain incomplete. Review the reset warnings below.':'Baseline event goals and completed monthly buyouts fit this forecast. '+(skipped?skipped+' Bounty event(s) skipped to support other goals. ':'')+'Keep the projected balances as your saving guide; actual income timing still matters.';
 const pts=[{date:config().asOf,balance:{crystals:config().amethyst}},...forecast.rows];const max=Math.max(1,...pts.map(p=>p.balance.crystals)),minTime=CrystalEngine.date(pts[0].date),maxTime=Math.max(minTime+1,CrystalEngine.date(pts.at(-1).date));
 const points=pts.map(p=>[(CrystalEngine.date(p.date)-minTime)/(maxTime-minTime)*900+50,130-p.balance.crystals/max*110]);const d=points.map((p,i)=>(i?'L':'M')+p.join(',')).join(' ');
 document.getElementById('chart').innerHTML='<svg viewBox="0 0 1000 170" preserveAspectRatio="none" role="img" aria-label="Projected crystal balance over time. Exact balances are listed in the timeline."><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ae90ff" stop-opacity=".23"/><stop offset="1" stop-color="#ae90ff" stop-opacity="0"/></linearGradient></defs><path d="M50 20H950M50 75H950M50 130H950" stroke="#30374a" stroke-dasharray="3 6" fill="none"/><path d="'+d+' L950,130 L50,130 Z" fill="url(#fill)"/><path d="'+d+'" fill="none" stroke="#b59cf6" stroke-width="2.5" vector-effect="non-scaling-stroke"/><g fill="#a0aabd" font-size="13"><text x="0" y="24">'+fmt(max)+'</text><text x="15" y="134">0</text><text x="50" y="160">'+short(pts[0].date)+'</text><text x="950" y="160" text-anchor="end">'+short(pts.at(-1).date)+'</text></g></svg>';
 renderRows();
 if(forecast.savedGoldReason)document.getElementById('outlook').textContent+=' '+forecast.savedGoldReason;
 const acquisitions=forecast.rows.filter(r=>(r.type==='acquire_gold'||r.type==='cash_purchase'));
 const goldSpent=forecast.rows.filter(r=>['event','pass','vip_pack'].includes(r.type)).reduce((sum,r)=>sum+(r.gold||0),0);
 const bountyTotals=forecast.bountyRewards??forecast.rows.reduce((total,row)=>{
  total.decoration+=row.bountyRewards?.decoration||0;
  total.luxury+=row.bountyRewards?.luxury||0;
  return total;
 },{decoration:0,luxury:0});
 const bountySummary=bountyTotals.decoration||bountyTotals.luxury?[
  ['Decoration Chests',fmt(bountyTotals.decoration||0),'Bounty Hunter milestones'],
  ['Luxury Choice Chests',fmt(bountyTotals.luxury||0),'Bounty Hunter milestones']
 ]:[];
 document.getElementById('planSummary').innerHTML='<h3>End-of-plan summary</h3><div class="grid four metrics">'+[['Paid Gold Equivalent',fmt(forecast.paidGold||0),'Whole cash purchases and Gold packs; bonus excluded'],['Bonus Gold',fmt(forecast.bonusGold||0),'Added to inventory from Gold packs'],['Acquisition dates',fmt(acquisitions.length),acquisitions.length?'First: '+short(acquisitions[0].date):'No extra Gold needed'],['Gold spent',fmt(goldSpent),'Events, passes and VIP packs'],['Ending Gold',fmt(forecast.end.gold),'After all planned actions'],['Passes funded',fmt(forecast.passPurchases||0),'Gold or matching vouchers'],['Pass shortfalls',fmt(forecast.passMisses||0),'Selected passes not funded'],['Gold spent on passes',fmt(forecast.passGold||0),'Excludes voucher redemptions'],['Pass vouchers remaining',fmt((forecast.end.weeklyTakeAll||0)+(forecast.end.advancedPass||0)+(forecast.end.premiumPass||0)+(forecast.end.monthlyPass||0)),'Take All '+fmt(forecast.end.weeklyTakeAll||0)+' · Advanced '+fmt(forecast.end.advancedPass||0)+' · Premium '+fmt(forecast.end.premiumPass||0)+' · Monthly '+fmt(forecast.end.monthlyPass||0)],...bountySummary,...energyRewardItems(forecast.energyLootRewards).map(([label,value])=>[label,fmt(value),'Energy Loot Quest'])].map(([label,value,note])=>'<div class="metric"><span>'+label+'</span><strong>'+value+'</strong><small>'+note+'</small></div>').join('')+'</div>';
}
function energyRewardItems(rewards){
 return [['Hero Choice Chests',rewards?.hero,'heroChoice'],['Skill Choice Chests',rewards?.skill,'skillChoice'],['Legendary Blueprints',rewards?.legendary,'legendaryBlueprint']]
  .filter(([,amount])=>amount>0);
}

function bountyRewards(rewards){
 const {decoration=0,luxury=0}=rewards||{};
 return [[decoration,'Decoration Chest'],[luxury,'Luxury Choice Chest']]
  .filter(([count])=>count>0).map(([count,name])=>fmt(count)+' '+name+(count===1?'':'s'));
}

function glitterItem(text,icon){
 return '<span class="resourceMark coins"><img class="resourceIcon" src="assets/'+icon+'.png" alt="" width="20" height="20">'+esc(text)+'</span>';
}

function isGoldPurchase(row){
 if(row.type==='shop')return row.item==='gold';
 return row.type==='acquire_gold'||(['event','event_purchase','pass','vip_pack'].includes(row.type)&&row.gold>0);
}

function isCrystalPurchase(row){
 if(row.type==='shop')return row.item!=='gold';
 if(row.type!=='event'&&row.type!=='event_purchase'&&row.type!=='pass')return false;
 if(row.silver>0||row.vouchers>0||row.passVoucher)return true;
 // An event can spend its currency on a different day from the pack purchase.
 return !row.gold&&!row.paymentPlan?.some(payment=>payment.method==='cash')&&
  Boolean(row.coinsSpent||row.ammoUsed||row.bountyBulletsShot||row.couponsSpent||row.glitterMilestoneRewards?.length);
}

function compactRows(review=false,purchaseMatch,showType){
 const out=[],survivorShards=new Map();
 const shopLabels={diamonds:[100,'Diamonds'],gold:[500,'Gold'],silver:[5000,'Silver'],voucher:[1,'Mobilization Pack vouchers'],weeklyTakeAll:[1,'Weekly Take All vouchers'],advancedPass:[1,'Advanced Battle Pass vouchers'],premiumPass:[1,'Premium Battle Pass vouchers']};
 function shopItems(totals){
  return Object.entries(totals).map(([item,quantity])=>{
   const [units,label]=shopLabels[item]||[1,'vouchers'];
   return fmt(quantity*units)+' '+label;
  });
 }
 for(const original of forecast.rows){
  if(original.type==='shop'&&((purchaseMatch&&!purchaseMatch(original))||(showType&&!showType(original))))continue;
  if(original.type==='event'&&original.savingGoalPreviouslyMet&&original.status==='Met'&&!original.coinsBought)continue;
  if(original.type==='event_end'||original.type==='event_start'||(original.type==='schedule'&&/^Season [Ss]tarts/.test(original.title)))continue;
  const r={...original,items:[],purchaseKinds:original.item?[original.item]:[]};if(review)r.reviewRows=[original];if(r.extraGold)r.items.push('Acquire '+fmt(r.extraGold)+' Gold');
  if(r.type==='warning'&&showType){
   r.detail=visibleMonthlyShopWarning(r,showType);
   if(r.detail===null)continue;
  }
  if(r.item){r.shopTotals={[r.item]:r.quantity};r.items.push(...shopItems(r.shopTotals));}
  const prev=out.at(-1);
  if(r.type==='vip_pack'&&r.vipShards){
   const key=r.vipSurvivor;
   const before=survivorShards.get(key)??CrystalEngine.vipProgress(config(),key).shards;
   const after=before+r.vipShards;
   survivorShards.set(key,after);
   const stars=CrystalEngine.vipStars(after);
   if(stars>CrystalEngine.vipStars(before))r.vipUpgradeStars=stars;
  }
  if(r.type==='vip_goal'&&r.status==='Met'&&survivorShards.has(r.vipSurvivor))continue;
  if(r.type==='shop'&&prev?.type==='shop'&&r.date===prev.date){
   prev.shopTotals??={};
   for(const [item,quantity] of Object.entries(r.shopTotals||{}))prev.shopTotals[item]=(prev.shopTotals[item]||0)+quantity;
   prev.items=shopItems(prev.shopTotals);prev.purchaseKinds=Object.keys(prev.shopTotals);
   prev.spent=(prev.spent||0)+(r.spent||0);prev.exchanges=(prev.exchanges||0)+(r.exchanges||0);
   prev.balance=r.balance;prev.detail+=' '+r.detail;prev.title='Buy event resources';if(review)prev.reviewRows.push(original);continue;
  }
  if(r.type==='monthly_complete'||r.type==='month_end'){
   if(prev?.type==='shop'&&prev.date===r.date){prev.title='Monthly buyout';prev.status='Complete';prev.detail+=' '+r.detail;prev.balance=r.balance;}
   continue;
  }
  if(r.type==='warning'&&prev?.type==='shop'&&prev.date===r.date){
   prev.title='Monthly buyout';prev.status='Shortfall';prev.detail+=' '+r.detail;prev.shortfallReason=r.detail;
   continue;
  }
  if(r.type==='bounty_income'){
   r.items.push('Collect '+fmt(r.bountyFreeBullets||0)+' Bounty Bullets from free and Diamond packs',
    'Collect '+fmt(r.bountyBlitzBullets||0)+' Bounty Bullets and '+fmt(r.bountyBlitzSilver||0)+' Silver from Bounty Blitz');
  }
  if(r.type==='event'&&r.event==='Bounty Hunter'){
   if(r.bountyBulletsShot)r.items.push('Shoot '+fmt(r.bountyBulletsShot)+' Bounty Bullets');
   if(r.bountyVoucherCount)r.items.push('Receive '+fmt(r.bountyVoucherCount)+' Bounty Vouchers');
   r.items.push(...bountyRewards(r.bountyRewards).map(reward=>'Earn '+reward));
   if(r.bountySaving)r.items.push('Save '+fmt(r.bountySaving.bullets)+' Bounty Bullets for '+short(r.bountySaving.date));
  }
  if(r.type==='event'||r.type==='pass'){
    if(r.passVoucher)r.items.push('Use '+(r.passVoucherCount||1)+' '+r.passVoucher);
    if(r.weeklyCoverageUntil)r.items.push('Adds 7 days to each Weekly Pass');
    else if(r.coverageUntil)r.items.push('Until '+short(r.coverageUntil));
   if(r.vouchers)r.items.push('Use '+fmt(r.vouchers)+' vouchers');if(r.gold)r.items.push('Use '+fmt(r.gold)+' Gold');if(r.silver)r.items.push('Use '+fmt(r.silver)+' Silver');if(r.ammoUsed)r.items.push('Use '+r.ammoUsed+' ammo');if(r.coinsSpent)r.items.push('Spend '+fmt(r.coinsSpent)+' coins');if(r.mr||r.requestedMR)r.items.push('Earn '+r.mr+(r.requestedMR?' / '+r.requestedMR:'')+' MR');
   if(r.glitterBasePurchased)r.items.push('Buy '+ShopData.glitter.purchases[r.glitterBasePurchased].name);
   if(r.glitterMilestoneRewards?.length)r.items.push(...r.glitterMilestoneRewards.map(reward=>'Claim '+fmt(reward.amount)+' '+reward.name));
  }
  const unfundedPass=r.status==='Shortfall'&&(r.type==='pass'||r.passId);
  if(!unfundedPass&&['pass','event','event_purchase','vip_pack'].includes(r.type)&&
    prev?.type==='shop'&&prev.date===r.date&&!prev.status&&(!purchaseMatch||purchaseMatch(r))&&(!showType||showType(r))){
   out.pop();
   r.pathItems=prev.items;
   r.spent=(r.spent||0)+(prev.spent||0);
   r.exchanges=(r.exchanges||0)+(prev.exchanges||0);
   r.detail=prev.detail+' '+r.detail;
   if(review)r.reviewRows.unshift(...prev.reviewRows);
  }
  if(r.type==='event'&&r.event==='Bounty Hunter'&&r.silver&&!r.bountyPacks&&!r.bountyVoucherPacks)r.title='Buy '+fmt(r.silver/5000)+' × Bounty Bullet Value Pack II';
  if(['event','event_purchase'].includes(r.type)&&r.event==='Bullseye'&&r.silver)r.title='Buy '+fmt(r.silver/5000)+' × Loot Special Ammo Pack II';
  if(r.type==='event'&&prev?.type==='event_purchase'&&prev.event===r.event&&prev.date===r.date){
   out.pop();if(review)r.reviewRows.unshift(...prev.reviewRows);Object.assign(r,{title:prev.title,silver:prev.silver,gold:prev.gold,glitterPacks:prev.glitterPacks,pathItems:prev.pathItems,spent:prev.spent,exchanges:prev.exchanges});
  }
  if(r.type==='event'&&r.event==='Glittering Market'&&r.status==='Shortfall'){
   const missing=[],totalMythics=(r.mr||0)+(r.existingMythics||0),totalSpend=(r.coinsSpent||0)+(r.existingCoinSpend||0);
    const saving=pendingGlitterBase(r);
   if(r.glitterMilestoneGoal>r.glitterMilestoneCoins)missing.push(fmt(r.glitterMilestoneGoal)+' Coins purchased');
   if(r.requestedMR&&totalMythics<3)missing.push('3 Mythic Blueprints');
   if(r.reward1000Goal&&totalSpend<1000)missing.push('1,000 Coins spent');
   if(r.requestedMR>=4&&totalMythics<4)missing.push('4th Mythic Blueprint');
   if(r.requestedMR>=5&&totalMythics<5)missing.push('5th Mythic Blueprint');
   if(r.coinBuyGoal&&(r.coinsAcquired||0)<r.coinBuyGoal)missing.push('Coin buying goal');
    const missingCoins=saving?0:r.coinBuyGoal?Math.max(0,r.coinBuyGoal-(r.coinsAcquired||0)):r.missingCoins;
    const gap={...r,reviewRows:undefined,type:'goal_shortfall',title:(missing.join(' · ')||'Selected pack or spending goals')+' shortfall',glitterBaseGoal:undefined,missingCoins};
    if(saving||r.coinsSpent||r.silver||r.gold||r.coinsAcquired||r.coinSaveGoal||r.glitterMilestoneRewards?.length)out.push({...r,status:saving?'Saving':'Met',requestedMR:undefined});
   out.push(gap);continue;
  }
  out.push(r);
 }
 return out;
}
function purchaseClass(r){if(r.type==='week'||(r.type==='schedule'&&r.title.startsWith('Season starts')))return ' seasonStart';return (r.type==='acquire_gold'||r.type==='cash_purchase')&&r.status!=='Shortfall'?' purchase-extra':'';}
const bountyPacks=[
 ['valueII','Bounty Bullet Value Pack II',5000,'Silver'],['valueIII','Bounty Bullet Value Pack III',10000,'Silver'],
 ['goldPremium','Daily Premium Bounty Bullet Pack',2000,'Gold'],['goldLuxury','Daily Luxury Bounty Bullet Pack',5000,'Gold'],
 ['voucherV','Bounty Voucher Pack V',5000,'Silver']
];
function bountyActionSteps(row,showGold,showCrystal){
 const lines=[];
 for(const [key,name,cost,currency] of bountyPacks){
   if(currency==='Gold'?!showGold:!showCrystal)continue;
  const count=(key==='voucherV'?row.bountyVoucherPacks:row.bountyPacks?.[key])||0;
  if(!count)continue;
  const cashCount=currency==='Gold'?(row.paymentPlan||[]).filter(payment=>payment.name===name&&payment.method==='cash').length:0;
  if(count>cashCount)lines.push('<strong>'+resourceText('Buy '+fmt(count-cashCount)+' '+name)+'</strong> using '+resourceText(fmt((count-cashCount)*cost)+' '+currency));
  if(cashCount)lines.push('<strong>'+resourceText('Buy '+fmt(cashCount)+' '+name)+'</strong> using real money');
 }
 if(row.bountyVoucherCount&&showCrystal)lines.push('Receive '+resourceText(fmt(row.bountyVoucherCount)+' Bounty Vouchers'));
 if(row.bountyBulletsShot&&showCrystal){
  const progress=row.bountyBulletTotal>row.bountyBulletsShot?' ('+fmt(row.bountyBulletTotal)+' total this event)':'';
  lines.push('Shoot '+resourceText(fmt(row.bountyBulletsShot)+' Bounty Bullets')+progress);
 }
 const rewards=showCrystal?bountyRewards(row.bountyRewards):[];
 for(const reward of rewards)lines.push('Earn '+resourceText(reward));
 if(row.bountySaving&&showCrystal){
  const {bullets,date,shortfall,missedThisEvent}=row.bountySaving;
  if(missedThisEvent)lines.push('Need '+resourceText(fmt(missedThisEvent)+' more Bounty Bullets')+' for this event’s 3,000-shot milestone');
  lines.push('Save '+resourceText(fmt(bullets)+' Bounty Bullets')+' for the 3,000-shot milestone on '+esc(short(date)));
  if(shortfall)lines.push('Need '+resourceText(fmt(shortfall)+' more Bounty Bullets')+' for the next event');
 }else if(!row.bountySaving&&row.status==='Shortfall'&&row.bountyGoal>row.bountyBulletTotal){
  lines.push('Need '+resourceText(fmt(row.bountyGoal-row.bountyBulletTotal)+' more Bounty Bullets')+' to reach '+fmt(row.bountyGoal));
 }
 const missing=bountyPacks.filter(([key])=>row.bountyMissingPacks?.[key]).map(([key,name])=>fmt(row.bountyMissingPacks[key])+' '+name);
 if(missing.length)lines.push('Unfunded · '+missing.map(resourceText).join(' and '));
 if(!lines.length)lines.push('<strong>'+resourceText(row.title)+'</strong>');
 return lines;
}
function actionText(r,cost,funding){
 const showGold=funding!=='crystal',showCrystal=funding!=='gold';
 if(r.type==='energy_loot'){
  const rewards=energyRewardItems(r.energyReward);
  return '<span class="actionEvent">Total Mobilization · Energy Loot Quest</span><span class="actionStep">Claim rewards at '+
   resourceText(fmt(r.energyMilestone)+' Gold')+' equivalent paid</span>'+rewards.map(([name,amount,icon])=>
    '<span class="actionStep"><span class="resourceMark luxuryChest">'+(icon?'<img class="resourceIcon" src="assets/'+icon+'.png" alt="" width="20" height="20">':'')+
    fmt(amount)+' '+name+'</span></span>').join('');
 }
 if(r.type==='bounty_income')return '<span class="actionEvent">Hot Deals · Bounty Hunter</span>'+r.items.map(item=>'<span class="actionStep">'+resourceText(item)+'</span>').join('');
 if(r.type==='goal_shortfall'){
  const parts=[];
  if(r.glitterMilestoneGoal>r.glitterMilestoneCoins){
   parts.push(resourceText('Buy '+fmt(r.glitterMilestoneGoal-r.glitterMilestoneCoins)+' more Coins to reach the '+fmt(r.glitterMilestoneGoal)+'-Coin milestone'));
  }
  if(r.missingSpend)parts.push(resourceText('Spend '+fmt(r.missingSpend)+' more Coins to reach 1,000'));
  if(r.missingCoins){
   const purpose=r.requestedMR?' for the Mythic Blueprint goal':'';
   parts.push(resourceText('Need '+fmt(r.missingCoins)+' more Coins')+purpose);
  }
  if(r.glitterMilestoneCoins!=null){
   const missing=CrystalEngine.eventProgressPacks['Glittering Market'].filter(pack=>r.glitterPackMissing?.[pack.id]);
   if(missing.length)parts.push('Unfunded pack targets · '+missing.map(pack=>resourceText(fmt(r.glitterPackMissing[pack.id])+' '+pack.label)).join(' · '));
  }else if(r.missingCoins>0&&r.glitterPacks){
   let remaining=r.missingCoins;
   const ii=Math.min(Math.max(0,6-(r.glitterPacks.valueII||0)-(r.existingGlitterPacks?.valueII||0)),Math.ceil(remaining/80));
   remaining=Math.max(0,remaining-ii*80);
   const iii=Math.min(Math.max(0,15-(r.glitterPacks.valueIII||0)-(r.existingGlitterPacks?.valueIII||0)),Math.ceil(remaining/100));
   if(ii)parts.push(resourceText('Unfunded: '+ii+' Glitter Coin Value Pack II using '+fmt(ii*5000)+' Silver'));
   if(iii)parts.push(resourceText('Unfunded: '+iii+' Glitter Coin Value Pack III using '+fmt(iii*10000)+' Silver'));
   if(remaining>iii*100)parts.push(resourceText('Silver coin-pack limits cannot cover the remaining '+fmt(remaining-iii*100)+' Coins'));
  }else if(r.extraSilver>0)parts.push(resourceText(fmt(r.extraSilver)+' additional Silver for coin packs'));
  return '<span class="actionEvent">Hot Deals · Glittering Market</span><span class="actionStep"><strong>'+resourceText(r.title)+
   '</strong></span>'+parts.map(content=>'<span class="actionStep">'+content+'</span>').join('');
 }

 if(r.type==='acquire_gold'&&r.fundingGoal)return '<span class="actionEvent">Gold Store · Real Money</span><span class="actionStep"><strong>'+resourceText(r.title)+'</strong> · '+resourceText('Receive '+fmt(r.extraGold)+' Gold; Save for '+r.fundingGoal)+'. ('+esc(short(r.neededBy))+')</span>';
 if((r.type==='acquire_gold'||r.type==='cash_purchase'))return '<span class="actionEvent">'+(r.type==='cash_purchase'?'Direct Purchase · Real Money':'Gold Store · Real Money')+'</span><span class="actionStep"><strong>'+resourceText(r.title)+'</strong></span><span class="actionStep">'+resourceText(r.detail)+'</span>';
 if(r.type==='week')return '<strong>'+resourceText(r.title).replace(/^(.*?)( — )/,(_,label,dash)=>'<span style="color:'+ (ShopData.seasons[r.seasonNumber]?.color||'#c9adff')+'">'+label+'</span>'+dash)+'</strong>'+(r.weekPasses?.length?'<strong class="weekPasses">'+r.weekPasses.map(resourceText).join(' · ')+'</strong>':'');
 if(r.type==='pass'&&['monthly','takeAll','core','parts','components','exp','coin'].includes(r.passId)&&!r.title.endsWith('Pass'))r={...r,title:r.title+' Pass'};
 if(r.type==='pass'&&r.passId==='seasonAdvanced')r={...r,title:r.title.replace('Season Advanced','Advanced Season Pass')};if(r.type==='pass'&&r.passId==='seasonLuxury')r={...r,title:r.title.replace('Season Luxury','Luxury Season Pass')};
 const using=[];
 if(showCrystal&&r.passVoucher)using.push((r.passVoucherCount||1)+' '+r.passVoucher);
 if(showGold&&r.gold)using.push(fmt(r.gold)+' Gold');
 if(showCrystal&&r.vouchers)using.push(fmt(r.vouchers)+' Mobilization Pack vouchers');
 if(showCrystal&&r.silver)using.push(fmt(r.silver)+' Silver');
 if(r.type==='pass'&&/drone/i.test(r.passId||''))r={...r,title:r.title.replace(/Drone Training (Advanced|Premium)(?! Battle Pass)/,'Drone Training $1 Battle Pass')};
 let heading=['event','event_purchase'].includes(r.type)?'Hot Deals · '+r.event:r.type.startsWith('vip_')?'VIP · Survivor Packs':'';
 if(r.type==='pass'){const name=r.title.replace(/^(Buy |Renew |Unfunded — )/,'');heading=['monthly','takeAll','core','parts','components','exp','coin'].includes(r.passId)?'Mall · '+(r.passId==='monthly'?'Super Monthly Pass':'Weekly Pass'):(['seasonAdvanced','seasonLuxury','seasonBattle'].includes(r.passId)||r.passId?.startsWith('seasonPack'))?'Season Store · Season Pass':/drone/i.test(r.passId||'')?'Hot Deals · Drone Training Battle Pass':'Hot Deals · '+name;}
 const lines=[];
 if(r.type==='shop'){lines.push(resourceText('Buy '+r.items.join(' + ')+(cost?' using '+fmt(cost)+' Crystals':'')));if(r.title==='Monthly buyout')heading='Crystal Shop · Monthly buyout';}
 else {
 const passUntil=r.weeklyCoverageUntil?' <span class="passUntil">(+7 days per pass)</span>':r.coverageUntil?' <span class="passUntil">(to '+esc(short(r.coverageUntil))+')</span>':'';
 if(cost){const items=r.pathItems?.length?r.pathItems.join(' + '):r.passVoucher?(r.passVoucherCount||1)+' '+r.passVoucher:'';lines.push(resourceText((items?'Buy '+items+' using ':'Pay ')+fmt(cost)+' Crystals'));}
 if(r.event==='Bounty Hunter'&&(r.bountyPacks||r.bountyVoucherPacks||r.bountyBulletTotal!=null||r.bountyMissingPacks))lines.push(...bountyActionSteps(r,showGold,showCrystal));
 else if(r.paymentPlan?.some(p=>p.method==='cash')){
  if(showGold)for(const p of r.paymentPlan)if(p.method!=='cash'||!funding){
   lines.push(resourceText((p.method==='cash'?'Purchased ':'Buy ')+p.name)+(p.method==='cash'?' · Paid Directly With Real Money':' using '+resourceText(fmt(p.cost)+' Gold')));
  }
  if(showCrystal&&r.vouchers)lines.push(resourceText('Use '+r.vouchers+' Mobilization Pack Vouchers'));
  if(showCrystal&&r.glitterPacks){
   for(const [key,name,price] of [['valueII','Glitter Coin Value Pack II',5000],['valueIII','Glitter Coin Value Pack III',10000]]){
    if(r.glitterPacks[key])lines.push(resourceText('Buy '+r.glitterPacks[key]+' '+name)+' using '+resourceText(fmt(r.glitterPacks[key]*price)+' Silver'));
   }
  }else if(showCrystal&&r.silver)lines.push(resourceText('Use '+fmt(r.silver)+' Silver'));
  if(passUntil)lines.push(passUntil);
 }else if(r.event==='Total Mobilization'&&r.mobilizationPacks){
  let gold=r.gold||0,vouchers=r.vouchers||0;
  const names=['Preparation Value Pack','Preparation Premium Pack','Preparation Rare Pack','Preparation Deluxe Pack','Preparation Super Pack'];
  const prices=[500,1000,2000,5000,10000];
  for(let i=0;i<names.length;i++){
   let goldCount=0,voucherCount=0;
   const price=prices[i],units=price/500;
   for(let n=0;n<(r.mobilizationPacks[i]||0);n++){
    if(gold>=price){gold-=price;goldCount++;}
    else if(vouchers>=units){vouchers-=units;voucherCount++;}
    else{
     const usedGold=gold,usedV=units-usedGold/500;
     gold=0;vouchers-=usedV;
     const payment=[];
     if(showGold)payment.push(resourceText(fmt(usedGold)+' Gold'));
     if(showCrystal)payment.push(resourceText(fmt(usedV)+' Mobilization Pack Vouchers'));
     lines.push('<strong>'+resourceText('Buy 1 '+names[i])+'</strong> Using '+payment.join(' + ')+(funding?' (partial payment)':''));
    }
   }
   if(showGold&&goldCount)lines.push('<strong>'+resourceText('Buy '+goldCount+' '+names[i])+'</strong> Using '+resourceText(fmt(goldCount*price)+' Gold'));
   if(showCrystal&&voucherCount)lines.push('<strong>'+resourceText('Buy '+voucherCount+' '+names[i])+'</strong> Using '+resourceText(fmt(voucherCount*units)+' Mobilization Pack Vouchers'));
  }
 }else if(r.event==='Glittering Market'&&r.glitterPacks){
  const packs=[['valueII','Glitter Coin Value Pack II',5000,'Silver'],['valueIII','Glitter Coin Value Pack III',10000,'Silver'],
   ['gold200','Premium Glitter Coin Pack',2000,'Gold'],['gold500','Luxury Glitter Coin Pack',5000,'Gold'],['gold1000','Supreme Glitter Coin Pack',10000,'Gold']];
  for(const [key,name,price,currency] of packs){
   const count=r.glitterPacks[key];
   if(count&&(currency==='Gold'?showGold:showCrystal)){
    lines.push('<strong>'+resourceText('Buy '+count+' × '+name)+'</strong> using '+resourceText(fmt(count*price)+' '+currency));
   }
  }
 }else if(!r.title.startsWith('Use saved resources'))lines.push('<strong>'+resourceText(r.title)+'</strong>'+(using.length?(r.event==='Total Mobilization'?'<span class="mobilizationPayment">Using '+using.map(resourceText).join(' + ')+'</span>':' using '+using.map(resourceText).join(' + ')):'')+passUntil);
 }
 const reward=(r.mr||r.requestedMR)?(r.event==='Glittering Market'?'Buy ':'Earn ')+fmt(r.mr||0)+' MR blueprints':'';
 const base=ShopData.glitter.purchases[r.glitterBasePurchased];
 if(r.ammoUsed)lines.push(resourceText('Use '+fmt(r.ammoUsed)+' ammo'+(reward?' · '+reward:'')));
 else if(base)lines.push('Buy '+glitterItem(base.name,base.icon)+' using '+resourceText(fmt(base.coins)+' Coins'));
 else if(r.coinsSpent)lines.push(resourceText(r.event==='Glittering Market'&&r.mr?'Buy '+fmt(r.mr)+' MR blueprints using '+fmt(r.mr*300)+' coins'+'':'Spend '+fmt(r.coinsSpent)+' coins'+(reward?' · '+reward:'')));else if(reward)lines.push(resourceText(reward));
 if(r.glitterMilestoneRewards?.length){
  lines.push('Milestone rewards · '+resourceText(fmt(r.glitterMilestoneCoins)+' Coins')+' purchased this event');
  lines.push('Claim '+r.glitterMilestoneRewards.map(({name,amount,icon})=>glitterItem(fmt(amount)+' '+name,icon)).join(' · '));
 }
 if(r.type==='event'&&r.glitterBaseGoal&&!base){
  const target=ShopData.glitter.purchases[r.glitterBaseGoal];
  lines.push('Save for '+glitterItem(target.name,target.icon)+' · '+resourceText(fmt(r.balance.coins)+' Coins')+' of '+fmt(target.coins));
 }
 if(r.type==='event'&&r.glitterMilestoneCoins!=null&&!lines.length)lines.push('Selected Market goals already reached');
 if(r.event==='Bullseye'&&r.status==='Met'&&!r.ammoUsed&&(r.roundsFinished>=20||r.ammoTotal>0))lines.push('Estimated Ammo goal already reached');
 if(r.event==='Total Mobilization'){
  if(r.mobilizationPurchaseProgress){
   const {bought,target}=r.mobilizationPurchaseProgress;
   if(r.couponsSpent)lines.push(resourceText('Spend '+fmt(r.couponsSpent)+' Coupons')+' · '+fmt(r.couponsTotal)+' total this event');
   else if(r.mobilizationMilestoneMet)lines.push('Selected Coupon milestone already reached');
   if(r.status==='Shortfall'){
    if(bought<target)lines.push(resourceText('Need '+fmt(target-bought)+' more Mobilization Coupons')+' from packs to reach '+fmt(target));
    const missing=CrystalEngine.eventProgressPacks['Total Mobilization'].filter(pack=>r.mobilizationMissingPacks?.[pack.id])
     .map(pack=>resourceText(fmt(r.mobilizationMissingPacks[pack.id])+' '+pack.label));
    if(missing.length)lines.push('Unfunded · '+missing.join(' and '));
   }
  }else if(r.couponsTarget){
   if(r.couponsSpent)lines.push(resourceText('Spend '+fmt(r.couponsSpent)+' Coupons')+' · '+fmt(r.couponsTotal)+' total this event');
   else if(r.status==='Met')lines.push('Selected Coupon milestone already reached');
   else lines.push(resourceText(fmt(r.couponsTotal)+' Coupons')+' spent · '+fmt(r.couponsTarget)+' target');
  }else if(r.couponsSpent>=600)lines.push(resourceText('Spend '+fmt(r.couponsSpent)+' Coupons')+' · 600-Coupon milestone reached, including redeemed bonus Coupons');
 }

 if(r.vipShards){
  const survivor=ShopData.vipSurvivors[r.vipSurvivor];
  let upgrade='';
  if(r.vipUpgradeStars===0)upgrade=' · Unlock '+vipMark(survivor.name);
  else if(r.vipUpgradeStars>0)upgrade=' · Upgrade to '+r.vipUpgradeStars+(r.vipUpgradeStars===1?' star':' stars');
  lines.push('Receive '+vipMark(fmt(r.vipShards)+' '+survivor.name+' Shards',r.vipSurvivor)+upgrade);
 }
 if(r.coinSaveGoal)lines.push(r.balance.coins>=r.coinSaveGoal?'Saving goal reached · '+resourceText(fmt(r.balance.coins)+' Coins')+' in inventory':'Saving goal · '+resourceText(fmt(r.balance.coins)+' Coins')+' saved / '+resourceText(fmt(r.coinSaveGoal)+' Coins')+' target');
 if(r.coinBuyGoal)lines.push(resourceText(fmt(r.coinsAcquired||0)+' Coins acquired')+' · Target '+fmt(r.coinBuyGoal)+' · saved for later spending');if(r.customCoinGoal&&r.coinsSpent>Math.max((r.mr||0)*300+(r.fillerCoins||0),0))lines.push(resourceText('Spend '+fmt(r.coinsSpent-(r.mr||0)*300-(r.fillerCoins||0))+' Coins on other Market items')+' · Custom spending goal');if(r.customCoinGoal)lines.push(resourceText(fmt(r.coinsSpent||0)+' / '+fmt(r.customCoinGoal)+' Coins spent'));if(r.fillerItem)lines.push(resourceText('Buy '+r.fillerItem+' using '+fmt(r.fillerCoins)+' Coins'));if(r.reward1000Goal&&r.coinsSpent>=1000&&r.mr===3)lines.push(resourceText('1,000-Coin spending goal met — '+fmt(r.coinsSpent)+' Coins spent'));
 return (heading?'<span class="actionEvent">'+esc(heading.replace(/\bMR\b/g,'Mythic Blueprints'))+'</span>':'')+lines.map(line=>'<span class="actionStep">'+line+'</span>').join('');
}

const timelineResources=[
 ['Crystals','crystals','crystal'],['Silver','silver','silver'],['Gold','gold','gold'],
 ['Voucher','vouchers','mobilizationVoucher'],['Ammo','ammo','ammo'],['Glitter Coins','coins','glitterCoin'],
 ['Bounty Bullets','bountyBullets','bountyBullet']
];
const shopFilterItems=[
 ['gold','Gold Bricks','gold','gold'],
 ['silver','Silver Bricks','silver','silver'],
 ['voucher','Mobilization Pack Vouchers','mobilizationVoucher','mob'],
 ['weeklyTakeAll','Weekly Take All Vouchers','weeklyTakeAll','pass'],
 ['advancedPass','Advanced Battle Pass Vouchers','advancedPass','pass'],
 ['premiumPass','Premium Battle Pass Vouchers','premiumPass','pass'],
 ['diamonds','Diamonds','diamonds','bounty'],
];
const shopRowType=item=>'shop'+item[0].toUpperCase()+item.slice(1);
function visibleMonthlyShopWarning(row,showType){
 const enabled=item=>showType({type:'shop',item});
 const missing=shopFilterItems.flatMap(([item,label])=>{
  let quantity=row.missingShopItems?.[item];
  if(!row.missingShopItems){
   // Older saved timelines only include the purchase counts in the warning text.
   const name=item==='gold'?'Gold(?: Bricks)?':item==='voucher'?'(?:Mobilization Pack Vouchers?|Pack Voucher)':label.replace(/Vouchers$/,'Vouchers?');
   quantity=Number(new RegExp('\\b(\\d+) '+name+'\\b').exec(row.detail)?.[1]);
  }
  return quantity>0?[{item,label,quantity}]:[];
 });
 if(!missing.length)return shopFilterItems.some(([item])=>enabled(item))?row.detail:null;
 const visible=missing.filter(({item})=>enabled(item));
 if(!visible.length)return null;
 if(visible.length===missing.length)return row.detail;
 return visible.map(({label,quantity})=>fmt(quantity)+' '+label+' purchases').join(', ')+' still needed.';
}
const timelineTypeGroups=[
 ['Events',[
  ['Bounty Hunter','Bounty Hunter','bountyBullet','bounty'],
  ['Glittering Market','Glittering Market','glitterCoin','coins'],
  ['Bullseye','Bullseye','ammo','ammo'],
  ['Total Mobilization','Total Mobilization','mobilizationCoupon','mob'],
  ['Energy Loot Quest','Energy Loot Quest','heroChoice','mob'],
 ]],
 ['Passes and packs',[
  ['heroPass','Hero Growth Passes','heroChoice','bounty'],
  ['overlordPass','Overlord Training Passes','bondBadge','coins'],
  ['dronePass','Drone Training Passes','droneChipChoiceUR','ammo'],
  ['weeklyPass','Weekly Passes','weeklyTakeAll','pass'],
  ['monthlyPass','Super Monthly Pass','monthlyPass','pass'],
  ['seasonPass','Season Passes','premiumPass'],
  ['weaponPass','Exclusive Weapon Passes','exclusiveWeaponShard'],
  ['seasonPack','Season Resource Packs','mithril'],
  ['vipPacks','VIP Survivor Packs','shirleyShard','vip'],
 ]],
 ['Crystal Shop',[
  ...shopFilterItems.map(([item,...details])=>[shopRowType(item),...details]),
  ['shopReset','Shop Resets','crystal'],
 ]],
 ['Real-money purchases',[
  ['goldTopUp','Gold Store Packs','gold','gold'],
  ['directPurchase','Direct Purchases','gold','gold'],
 ]],
];
const eventPassRowTypes={'Bounty Hunter':'heroPass','Glittering Market':'overlordPass',Bullseye:'dronePass'};
const passRowTypesByFrequency={'30 days':'monthlyPass',Weekly:'weeklyPass',Season:'seasonPass',Release:'weaponPass'};
const passRowTypes=new Map(ShopData.passes.map(pass=>[
 pass.id,pass.frequency==='Event'?eventPassRowTypes[pass.event]:passRowTypesByFrequency[pass.frequency],
]));
const otherRowTypes={
 ammo_income:'Bullseye',vip_pack:'vipPacks',vip_goal:'vipPacks',
 acquire_gold:'goldTopUp',cash_purchase:'directPurchase',reset:'shopReset',
};
function timelineRowType(row){
 if(row.event)return row.event;
 if(row.type==='shop'&&row.item)return shopRowType(row.item);
 if(row.type==='pass')return row.passId?.startsWith('seasonPack')?'seasonPack':passRowTypes.get(row.passId);
 return otherRowTypes[row.type];
}
const timelineFilters=document.getElementById('timelineFilters');
document.getElementById('timelineTypeFilters').innerHTML=timelineTypeGroups.map(([title,types])=>
 '<fieldset class="timelineFilterGroup"><legend>'+esc(title)+'</legend><div class="timelineFilterChoices">'+
 types.map(([key,label,icon,tone='crystal'])=>
  '<label class="timelineFilterChoice" data-filter-tone="'+tone+'"><input type="checkbox" data-row-type="'+esc(key)+'" checked>'+
  '<img src="assets/'+icon+'.png" alt="" width="18" height="18"><span>'+esc(label)+'</span></label>'
 ).join('')+'</div></fieldset>'
).join('');
const timelineTypeInputs=Array.from(timelineFilters.querySelectorAll('[data-row-type]'));
function timelineView(){
 const checked=id=>document.getElementById(id).checked;
 return {
  shortfallsOnly:checked('filterShortfalls'),
  showShortfallReasons:checked('filterShortfallReasons'),
  extraGoldOnly:checked('filterExtraGold'),
  goldPurchasesOnly:checked('filterGoldPurchases'),
  crystalPurchasesOnly:checked('filterCrystalPurchases'),
  showCollections:checked('filterCollections'),
  showWeeklyHeaders:checked('filterWeeklyHeaders'),
  hiddenRowTypes:timelineTypeInputs.filter(input=>!input.checked).map(input=>input.dataset.rowType),
 };
}
function renderRows(){
 if(!forecast)return;
 const headings=[['Date'],['Action / Items'],...timelineResources];
 const extraMode=config().goldMode==='gold';
 document.getElementById('extraGoldFilter').hidden=!extraMode;
 if(!extraMode)document.getElementById('filterExtraGold').checked=false;
 const {showCollections,showWeeklyHeaders,shortfallsOnly,showShortfallReasons,extraGoldOnly,goldPurchasesOnly,crystalPurchasesOnly,hiddenRowTypes}=timelineView();
 const filterCount=[shortfallsOnly,extraGoldOnly,goldPurchasesOnly,crystalPurchasesOnly].filter(Boolean).length;
 document.getElementById('combinedFilterHint').hidden=filterCount<2;
 const hidden=new Set(hiddenRowTypes);
 const filtered=filterCount||hidden.size||!showWeeklyHeaders;
 const filterStatus=document.getElementById('timelineFilterStatus');
 filterStatus.hidden=!filtered;
 filterStatus.textContent=hidden.size?hidden.size+(hidden.size===1?' type hidden':' types hidden'):'Filters active';
 const funding=goldPurchasesOnly===crystalPurchasesOnly?'':goldPurchasesOnly?'gold':'crystal';
 const purchaseMatch=funding==='gold'?isGoldPurchase:funding==='crystal'?isCrystalPurchase:
  goldPurchasesOnly?r=>isGoldPurchase(r)||isCrystalPurchase(r):undefined;
 const isShortfall=r=>r.status==='Shortfall'||r.type==='warning'||r.type==='goal_shortfall';
 const matchesOtherFilter=r=>(shortfallsOnly&&isShortfall(r))||
  (extraGoldOnly&&(r.type==='acquire_gold'||r.type==='cash_purchase'));
 const showType=r=>!hidden.has(timelineRowType(r));
 const rows=compactRows(false,purchaseMatch,showType).filter(r=>{
  if(!showType(r))return false;
  if(r.type==='week')return showWeeklyHeaders;
  if(['income','coin_income','ammo_income','bounty_income'].includes(r.type))return showCollections&&!filterCount;
  return !filterCount||matchesOtherFilter(r)||(goldPurchasesOnly&&isGoldPurchase(r))||(crystalPurchasesOnly&&isCrystalPurchase(r));
 });
 const matches=rows.filter(r=>r.type!=='week').length;
 document.getElementById('timelineFilterCount').textContent=filtered?(matches?'Showing '+fmt(matches)+(matches===1?' matching row.':' matching rows.'):'No actions match these filters.'):'';
 document.getElementById('timeline').innerHTML='<table class="planTable"><caption>Purchase paths include Amethyst Crystal costs. Resource columns show balances after the action. Click a row to show or hide its note.</caption><thead><tr>'+headings.map(([label,,icon])=>'<th scope="col"'+(icon?' class="balanceHeading"':'')+' title="'+label+'">'+(icon?'<img class="balanceHeaderIcon" src="assets/'+icon+'.png" alt="'+label+'" width="28" height="28">':label)+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>{
 const b=r.balance,cost=(r.spent||0)+(r.exchanges||0)*5000;
 const actionFunding=matchesOtherFilter(r)?'':funding;
  const reason=showShortfallReasons&&isShortfall(r)?r.shortfallReason||r.detail:'';
 return '<tr '+(r.type==='week'?'style="--week-accent:'+weekAccent(r)+'" data-season-week="'+weekPhase(r)+'" ':'')+'class="actionRow '+r.type+purchaseClass(r)+(r.status==='Shortfall'||r.type==='warning'?' shortfallRow':'')+'" tabindex="0" aria-expanded="false" aria-controls="plan-detail-'+i+'" aria-label="'+esc(r.title)+' — toggle note"><td class="dateCell"><time datetime="'+esc(r.date)+'" title="'+esc(r.date)+'">'+esc(short(r.date))+'</time>'+'</td><th scope="row" class="actionItems">'+actionText(r,cost,actionFunding)+(reason?'<span class="shortfallReason"><strong>Why</strong> · '+resourceText(reason)+'</span>':'')+'</th>'+timelineResources.map(([,key])=>'<td class="num">'+fmt(b[key]??0)+'</td>').join('')+'</tr><tr class="detailRow" id="plan-detail-'+i+'" hidden><td colspan="'+headings.length+'">'+ '<dl class="mobileBalances">'+timelineResources.map(([label,key,icon])=>'<div><dt><img src="assets/'+icon+'.png" alt="" width="22" height="22" title="'+label+'"><span class="balanceLabel">'+label+'</span></dt><dd>'+fmt(b[key]??0)+'</dd></div>').join('')+'</dl><strong>'+(r.vipSurvivor?resourceText(r.title):esc(r.title))+'</strong> · '+resourceText(r.detail)+(r.goldPerMythic&&r.additionalMythics?'<br>'+resourceText(fmt(r.goldPerMythic)+' Gold per additional Mythic Blueprint')+' · '+r.additionalMythics+' additional':'')+(r.type==='pass'?'<span class="eventDates">Pass vouchers remaining: Take All '+fmt(b.weeklyTakeAll||0)+' · Advanced '+fmt(b.advancedPass||0)+' · Premium '+fmt(b.premiumPass||0)+' · Monthly '+fmt(b.monthlyPass||0)+'</span>':'')+(r.start?'<span class="eventDates">Event: '+esc(short(r.start))+' – '+esc(short(r.end))+'</span>':'')+'</td></tr>';
 }).join('')+'</tbody></table>';
}
timelineFilters.addEventListener('change',renderRows);
function setTimelineTypes(checked){
 for(const input of timelineTypeInputs)input.checked=checked;
 renderRows();
}
document.getElementById('selectAllTimelineTypes').addEventListener('click',()=>setTimelineTypes(true));
document.getElementById('clearAllTimelineTypes').addEventListener('click',()=>setTimelineTypes(false));
document.getElementById('resetTimelineFilters').addEventListener('click',()=>{
 for(const input of timelineFilters.querySelectorAll('input[type="checkbox"]'))input.checked=input.defaultChecked;
 renderRows();
});
function toggleRowNote(row){if(!row)return;const note=document.getElementById(row.getAttribute('aria-controls'));if(!note)return;const expanded=row.getAttribute('aria-expanded')==='true';row.setAttribute('aria-expanded',String(!expanded));note.hidden=expanded;}
document.getElementById('timeline').addEventListener('click',e=>toggleRowNote(e.target.closest('.actionRow')));
document.getElementById('timeline').addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const row=e.target.closest('.actionRow');if(!row)return;e.preventDefault();toggleRowNote(row);});
form.addEventListener('input',changed);form.addEventListener('change',changed);
form.addEventListener('submit',event=>event.preventDefault());
for(const control of buildButtons)control.addEventListener('click',()=>{
 if(!button.disabled)build();
});

document.getElementById('fullStock').addEventListener('click',()=>{form.elements.shopSilver.value=50;form.elements.shopGold.value=24;form.elements.shopVouchers.value=20;form.elements.shopWeeklyTakeAll.value=2;form.elements.shopAdvancedPass.value=4;form.elements.shopPremiumPass.value=2;form.elements.shopDiamonds.value=80;changed();});
document.getElementById('export').addEventListener('click',()=>{if(!forecast)return;const headers=['Date','Event start','Event end','Type','Action','Status','Details','Crystals','Silver','Gold','Pack vouchers','Ammo','Glitter coins','Bounty bullets','Crystal cost','Projected income','Extra Gold acquired','Weekly Take All vouchers','Advanced Pass vouchers','Premium Pass vouchers','Monthly Pass vouchers','Pass Gold spent'];const lines=compactRows().map(r=>[r.date,r.start||'',r.end||'',r.type,r.title,r.status||'',r.items.join(' · ')+'; '+r.detail,r.balance.crystals,r.balance.silver,r.balance.gold,r.balance.vouchers,r.balance.ammo,r.balance.coins,r.balance.bountyBullets??0,(r.spent||0)+(r.exchanges||0)*5000,r.income||0,r.extraGold||0,r.balance.weeklyTakeAll||0,r.balance.advancedPass||0,r.balance.premiumPass||0,r.balance.monthlyPass||0,r.type==='pass'?(r.gold||0):0]);const csv=[headers,...lines].map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'})),a=document.createElement('a');a.href=url;a.download='last-war-crystal-plan.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
document.getElementById('reset').addEventListener('click',()=>{if(!confirm('Reset all saved planner inputs?'))return;document.cookie=cookieName+'=; Max-Age=0; Path=/; SameSite=Lax';for(let i=0;i<8;i++)document.cookie=cookieName+'_'+i+'=; Max-Age=0; Path=/; SameSite=Lax';form.reset();form.elements.asOf.value=localDate(today);changed();results.hidden=true;});
restore();for(let i=4;i>=2;i--)if(form.elements['seasonPack'+i].checked)for(let j=1;j<i;j++)form.elements['seasonPack'+j].checked=true;normalizeGoldBudgets();syncFundingMode();scheduleControls();updatePassControls();renderPriorities();updateFactoryOutput();updateVipControls();store();

const seasonMenu=form.elements.nextSeasonDate;
function closeSeasonMenu(){seasonMenu.removeAttribute('size');}
seasonMenu.addEventListener('mousedown',e=>{if(!seasonMenu.hasAttribute('size')){e.preventDefault();seasonMenu.setAttribute('size','10');seasonMenu.focus();}});
seasonMenu.addEventListener('click',e=>{if(e.target.tagName==='OPTION')closeSeasonMenu();});
seasonMenu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeSeasonMenu();}else if(e.key==='Enter'||e.key===' '){e.preventDefault();seasonMenu.hasAttribute('size')?closeSeasonMenu():seasonMenu.setAttribute('size','10');}else if(e.key==='ArrowDown'&&!seasonMenu.hasAttribute('size')){e.preventDefault();seasonMenu.setAttribute('size','10');}});
seasonMenu.addEventListener('blur',closeSeasonMenu);

function updateFactoryOutput(){
 bossDamageInput.disabled=form.elements.passSeason.value==='0';
 if(bossDamageInput.disabled)bossDamageInput.value='';
 const c=config();
 document.getElementById('bossRewardOutput').textContent=fmt(c.weeklyBoss);
 document.getElementById('incomeTotal').textContent=fmt(c.weekly);
 document.getElementById('factoryOutput').textContent=fmt(c.factory);
 const cap=ShopData.bossDamageCap(c.timelineSeason),note=document.getElementById('bossCapNote');
 note.hidden=!cap||c.weeklyBossDamage<=cap;
 if(!note.hidden)note.textContent='Season '+c.timelineSeason+' boss rewards cap at '+cap+'G.';
}
for(const type of ['input','change']){
 form.elements.factoryLevel.addEventListener(type,changed);
 bossDamageInput.addEventListener(type,event=>{
  if(bossDamageInput.validity.stepMismatch||/\.\d{3}/.test(bossDamageInput.value)){
   bossDamageInput.value=roundBossDamage(bossDamageInput.value);
  }
  changed(event);
 });
}

function updateVipControls(){
 const cfg=config();
 for(const card of document.querySelectorAll('.vipSurvivorCard')){
  const key=card.dataset.vipSurvivor,survivor=ShopData.vipSurvivors[key];
  const {shards,stars,needed}=CrystalEngine.vipProgress(cfg,key);
  const level=stars<0?'Locked':'Enough for '+stars+'★';
  const target=Object.hasOwn(cfg.vipTargets,key)?needed?' · '+fmt(needed)+' more needed':' · Target covered':'';
  const goldIcon='<img class="packMetaIcon" src="assets/gold.png" alt="Gold" width="18" height="18">';
  const shardIcon='<img class="packMetaIcon" src="'+survivor.shardIcon+'" width="18" height="18"';
  card.querySelector('.vipShardTarget').innerHTML=shardIcon+' alt=""> '+fmt(shards)+' Shards · '+esc(level+target);
  for(const [tier,gold,count] of survivor.packs){
   card.querySelector('[data-vip-level="'+tier+'"] small').innerHTML=goldIcon+' '+fmt(gold)+' · '+shardIcon+' alt="Shards"> '+fmt(count);
  }
 }
}

function mallPassDisplay(id,season){
 const pass=ShopData.passes.find(item=>item.id===id);
 const alternatives={parts:['diamonds','droneParts'],components:['foodChest','droneComponent4'],core:['ironChest','armamentCore']}[id];
 const previous=season<pass.fromSeason;
 const icon=alternatives?'assets/'+alternatives[previous?0:1]+'.png':
  form.elements['pass_'+id].closest('label').querySelector('.passRewardIcon').getAttribute('src');
 return {label:previous?pass.previous:pass.name,icon};
}

function normalizeWeeklyPassSelection(){
 const takeAll=form.elements.pass_takeAll;
 const individual=TimelineUpdate.weeklyPassIds.map(id=>form.elements['pass_'+id]);
 if(takeAll.checked||individual.filter(input=>input.checked).length>=4){
  takeAll.checked=true;
  for(const input of individual)input.checked=false;
 }
 for(const input of individual)input.disabled=takeAll.checked;
}

function updatePassControls(){
 const sc=config();const seasonInfo=ShopData.seasons[sc.weaponSeason];document.getElementById('seasonStoreTitle').textContent='Season Store · Season '+sc.weaponSeason+(seasonInfo?' — '+seasonInfo.name:'');document.getElementById('seasonResourceTitle').innerHTML=seasonInfo?'<img class="packMetaIcon" src="assets/'+seasonInfo.icon+'.png" alt="" width="28" height="28"> '+esc(seasonInfo.pack):'Season Resource Packs';document.querySelector('.seasonStore').style.setProperty('--season-accent',seasonInfo?.color||'#bba0de');document.getElementById('seasonResourcePacks').disabled=!seasonInfo;
 let overlordAllowed=false;
 try{overlordAllowed=CrystalEngine.overlordAvailable(sc,CrystalEngine.schedule(sc).lastDay);}catch{}
 for(const tier of ['Advanced','Premium'])form.elements['pass_overlord'+tier].disabled=!overlordAllowed;document.getElementById('overlordAvailability').hidden=overlordAllowed;

 const season=sc.weaponSeason;
 const hasWeapons=season>=1&&season<=5;
 const weaponContainer=document.getElementById('weaponChoices');
 weaponContainer.querySelector('legend').textContent='Exclusive Weapon Passes · Season '+season+(hasWeapons?'':' · No Passes Available');
 weaponContainer.disabled=!hasWeapons;
 for(const input of form.elements.weaponPassFunding)input.disabled=!hasWeapons;
 const order=season===4?['Air','Missile','Tank']:season===5?['Missile','Tank','Air']:['Tank','Air','Missile'];
 for(const [index,type] of order.entries()){
  const legend=document.getElementById('weaponLabel'+type);
  legend.textContent=hasWeapons?'Week '+[1,3,6][index]+' · '+(ShopData.weaponHeroes?.[season]?.[type]||type)+' · '+type:type;
  weaponContainer.append(legend.closest('fieldset'));
  form.elements['weapon'+type+'Premium'].disabled=!hasWeapons;
 }
 for(const id of ['parts','components','core']){
  const {label,icon}=mallPassDisplay(id,sc.timelineSeason);
  document.getElementById('label_'+id).textContent=label;
  document.getElementById('weeklyIcon_'+id).src=icon;
 }
}

function priorityIcon(id,cfg){
 const weeklyPass=ShopData.passes.find(pass=>pass.frequency==='Weekly'&&'pass_'+pass.id===id);
 const mallIcon=weeklyPass?mallPassDisplay(weeklyPass.id,cfg.timelineSeason).icon:null;
 const shardIcon=id.startsWith('vip_')?ShopData.vipSurvivors[id.split('_')[1]]?.shardIcon:null;
 const marketIcon=id==='glitterBase'?ShopData.glitter.purchases[cfg.glitterPurchaseGoal]?.icon:null;
 const mobilizationIcon=['tm','tm200','tm400','tm600','tmPackTargets'].includes(id)?'mobilizationVoucher':null;
 const weaponIcon=id.startsWith('weapon')?'exclusiveWeaponShard':null;
 const key=mobilizationIcon||weaponIcon||(id==='bull'?'ammo':id==='bountyVoucherPacks'?'bountyVoucher':id.startsWith('bounty')?'bountyBullet':id.startsWith('glitter')?'glitterCoin':id==='shopMonthly'?'crystal':id==='seasonPacks'?(ShopData.seasons[cfg.weaponSeason]?.icon||'premiumPass'):id.includes('hero')?'heroChoice':id.includes('overlord')?'bondBadge':id.includes('drone')?'droneChipChoiceUR':id.includes('Advanced')?'advancedPass':id.includes('Premium')||id.includes('Luxury')?'premiumPass':id==='pass_monthly'?'monthlyPass':'weeklyTakeAll');
 return '<img class="priorityIcon" src="'+(mallIcon||shardIcon||'assets/'+(marketIcon||key)+'.png')+'" alt="" width="22" height="22">';
}
function renderPriorities(){
 const c=config(),goals=CrystalEngine.priorityGoals(c),byId=new Map(goals.map(g=>[g.id,g]));
 const stored=c.priorityOrder.length?c.priorityOrder:CrystalEngine.defaultPriorityOrder;
 const all=[...new Set([...stored.filter(id=>typeof id==='string'),...goals.map(g=>g.id)])];
 form.elements.priorityOrder.value=JSON.stringify(all);
 const active=all.filter(id=>byId.has(id));
 document.getElementById('priorityList').innerHTML=active.map((id,index)=>'<li draggable="true" data-priority="'+esc(id)+'"><span class="priorityGrip" aria-hidden="true">⠿</span><span class="priorityNumber">'+(index+1)+'</span><span class="priorityName">'+priorityIcon(id,c)+' '+esc(byId.get(id).label.replace(/\bMR\b/g,'Mythic Blueprints'))+'</span><button type="button" data-move="-1" aria-label="Move '+esc(byId.get(id).label)+' up"'+(index===0?' disabled':'')+'>↑</button><button type="button" data-move="1" aria-label="Move '+esc(byId.get(id).label)+' down"'+(index===active.length-1?' disabled':'')+'>↓</button></li>').join('');
}
function reorderPriority(id,target,after=false){
 const c=config(),available=new Set(CrystalEngine.priorityGoals(c).map(g=>g.id));
 const all=c.priorityOrder,active=all.filter(key=>available.has(key));
 if(id===target||!active.includes(id)||!active.includes(target))return;
 active.splice(active.indexOf(id),1);
 active.splice(active.indexOf(target)+(after?1:0),0,id);
 let index=0;
 form.elements.priorityOrder.value=JSON.stringify(all.map(key=>available.has(key)?active[index++]:key));
 changed();document.getElementById('priorityStatus').textContent='Priority order saved. Rebuild the timeline to apply it.';
}
const priorityList=document.getElementById('priorityList');let draggedPriority=null;
priorityList.addEventListener('dragstart',e=>{if(touchPriorityDrag){e.preventDefault();return;}const row=e.target.closest('[data-priority]');if(!row)return;draggedPriority=row.dataset.priority;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',draggedPriority);row.classList.add('dragging');});
priorityList.addEventListener('dragover',e=>{if(!draggedPriority)return;e.preventDefault();e.dataTransfer.dropEffect='move';});
priorityList.addEventListener('drop',e=>{e.preventDefault();const row=e.target.closest('[data-priority]');if(!row||!draggedPriority)return;const rect=row.getBoundingClientRect();reorderPriority(draggedPriority,row.dataset.priority,e.clientY>rect.top+rect.height/2);draggedPriority=null;});
priorityList.addEventListener('dragend',()=>{draggedPriority=null;for(const row of priorityList.querySelectorAll('.dragging'))row.classList.remove('dragging');});

// Use the grip for touch dragging so swipes on the rest of a row still scroll.
let touchPriorityDrag=null;
function updateTouchPriorityTarget(drag){
 const row=document.elementFromPoint(drag.x,drag.y)?.closest('[data-priority]');
 drag.target?.classList.remove('priorityDropBefore','priorityDropAfter');
 drag.target=row!==drag.row&&row&&priorityList.contains(row)?row:null;
 if(!drag.target)return;
 const rect=drag.target.getBoundingClientRect();
 drag.after=drag.y>rect.top+rect.height/2;
 drag.target.classList.add(drag.after?'priorityDropAfter':'priorityDropBefore');
}
function scrollTouchPriority(){
 const drag=touchPriorityDrag;
 if(!drag?.active)return;
 const edge=64;
 const speed=drag.y<edge?-Math.min(18,(edge-drag.y)/3)
   :drag.y>window.innerHeight-edge?Math.min(18,(drag.y-window.innerHeight+edge)/3):0;
 if(speed){window.scrollBy(0,speed);updateTouchPriorityTarget(drag);}
 drag.frame=requestAnimationFrame(scrollTouchPriority);
}
priorityList.addEventListener('pointerdown',event=>{
 const grip=event.target.closest('.priorityGrip');
 if(event.pointerType!=='touch'||!event.isPrimary||!grip||touchPriorityDrag)return;
 const row=grip.closest('[data-priority]');
 if(!row)return;
 grip.setPointerCapture(event.pointerId);
 touchPriorityDrag={row,pointerId:event.pointerId,startY:event.clientY,x:event.clientX,y:event.clientY};
});
priorityList.addEventListener('pointermove',event=>{
 const drag=touchPriorityDrag;
 if(drag?.pointerId!==event.pointerId)return;
 drag.x=event.clientX;
 drag.y=event.clientY;
 if(!drag.active){
  if(Math.abs(drag.y-drag.startY)<6)return;
  drag.active=true;
  drag.row.classList.add('dragging');
  drag.frame=requestAnimationFrame(scrollTouchPriority);
 }
 updateTouchPriorityTarget(drag);
});
function finishTouchPriority(event){
 const drag=touchPriorityDrag;
 if(drag?.pointerId!==event.pointerId)return;
 if(event.type==='pointerup'&&drag.active){
  drag.x=event.clientX;
  drag.y=event.clientY;
  updateTouchPriorityTarget(drag);
 }
 touchPriorityDrag=null;
 cancelAnimationFrame(drag.frame);
 drag.row.classList.remove('dragging');
 drag.target?.classList.remove('priorityDropBefore','priorityDropAfter');
 if(event.type==='pointerup'&&drag.target)reorderPriority(drag.row.dataset.priority,drag.target.dataset.priority,drag.after);
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])priorityList.addEventListener(type,finishTouchPriority);
priorityList.addEventListener('click',e=>{const button=e.target.closest('button[data-move]');if(!button)return;const row=button.closest('[data-priority]'),active=Array.from(priorityList.querySelectorAll('[data-priority]')),i=active.indexOf(row),delta=Number(button.dataset.move);if(active[i+delta]){const id=row.dataset.priority;reorderPriority(id,active[i+delta].dataset.priority,delta>0);priorityList.querySelector('[data-priority="'+id+'"] button[data-move="'+delta+'"]').focus();}});

// -1 is a transient spinner step, immediately converted to the blank/not-owned state.
for(const input of form.querySelectorAll('input[name="monthlyDaysLeft"], input[name^="weeklyDays_"]')){
 input.min='-1';
 input.addEventListener('keydown',event=>{if(event.key==='ArrowDown'&&input.value==='0'){event.preventDefault();input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}});
 input.addEventListener('input',()=>{if(input.value!==''&&Number(input.value)<0)input.value='';});
}

document.getElementById('exportDebug').addEventListener('click',()=>{
 if(!forecast||worker||button.disabled)return;
 const report={
  format:'last-war-crystal-planner-debug',schemaVersion:1,appVersion:document.getElementById('plannerVersion').textContent.trim(),
  exportedAt:new Date().toISOString(),
  settings:state(),calculationConfig:config(),
  view:timelineView(),
  forecast,
  timeline:compactRows()
 };
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='last-war-crystal-planner-debug-'+localDate(new Date())+'.json';
 document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

function normalizeGoldBudgets(changedName){
 const names=['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget'],active=names.filter(n=>form.elements[n].value!=='');
 const index=names.indexOf(changedName);
 if(index>=0&&form.elements[changedName].value!==''){
  const value=Number(form.elements[changedName].value);
  for(const n of active){const i=names.indexOf(n);if(i>index&&Number(form.elements[n].value)<value)form.elements[n].value=value;if(i<index&&Number(form.elements[n].value)>value)form.elements[n].value=value;}
 }else{let previous=0;for(const n of active){const el=form.elements[n];if(Number(el.value)<previous)el.value=previous;previous=Number(el.value);}}
}
for(const name of ['goldDailyBudget','goldWeeklyBudget','goldMonthlyBudget']){
 const input=form.elements[name];let previousValue=input.value;
 input.addEventListener('focus',()=>{previousValue=input.value;});
 input.addEventListener('input',event=>{if(previousValue==='500'&&input.value==='0'&&!event.inputType)input.value='';if(previousValue===''&&input.value==='0'&&!event.inputType)input.value='500';previousValue=input.value;});
 input.addEventListener('keydown',event=>{if(event.key==='ArrowDown'&&Number(input.value)<=500){event.preventDefault();input.value='';previousValue='';changed({target:input});return;}if(event.key==='ArrowUp'&&input.value===''){event.preventDefault();input.value='500';changed({target:input});}});
 input.addEventListener('change',()=>{if(input.value!==''){input.value=String(Math.max(0,Math.ceil(Number(input.value)/500)*500));changed({target:input});}});
}

const cancelBuild=document.createElement('button');cancelBuild.type='button';cancelBuild.className='secondary';cancelBuild.textContent='Cancel';cancelBuild.hidden=true;button.after(cancelBuild);new MutationObserver(()=>{cancelBuild.hidden=!button.disabled;}).observe(button,{attributes:true,attributeFilter:['disabled']});cancelBuild.addEventListener('click',()=>{buildRevision++;if(worker)worker.terminate();worker=null;setBuildButtons();validation.textContent='Calculation cancelled.';});

function syncBudgetLeft(){for(const kind of ['Daily','Weekly','Monthly']){const limit=form.elements['gold'+kind+'Budget'],left=form.elements['gold'+kind+'Left'];left.disabled=limit.value===''||form.elements.goldMode.value!=='gold';if(limit.value===''){left.value='';left.removeAttribute('max');}else{left.max=limit.value;if(left.value!=='')left.value=String(Math.max(0,Math.min(Number(left.value),Number(limit.value))));}}}
document.getElementById('exportSettings').addEventListener('click',()=>{const data={format:'last-war-planner-settings',version:1,settings:state()},blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='last-war-planner-settings-'+localDate(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);document.getElementById('settingsTransferStatus').textContent='Settings and priorities exported.';});
document.getElementById('importSettings').addEventListener('click',()=>document.getElementById('settingsFile').click());
document.getElementById('settingsFile').addEventListener('change',async event=>{
 const input=event.target,file=input.files[0],notice=document.getElementById('settingsTransferStatus');
 if(!file)return;
 try{
  // A timeline export contains both the forecast and the formatted timeline.
  if(file.size>8*1024*1024)throw Error('Choose a planner JSON file smaller than 8 MB.');
  const data=JSON.parse(await file.text());
  const settingsExport=data?.format==='last-war-planner-settings'&&data.version===1;
  const timelineExport=data?.format==='last-war-crystal-planner-debug'&&data.schemaVersion===1;
  const values=data?.settings;
  if((!settingsExport&&!timelineExport)||!values||typeof values!=='object'||Array.isArray(values)){
   throw Error('Choose a file from Export Settings or Export Timeline.');
  }
  migratePlannerSettings(values);
  const newDefaults={bountyBullets:'0',vipTimeWithMobilization:true,weeklyUseCrystalVoucher:false,eventProgressScope:'',...Object.fromEntries(currentProgressInputs().map(input=>[input.name,'']))};
  for(const [name,value] of Object.entries(newDefaults))if(!Object.hasOwn(values,name))values[name]=value;
  for(const el of fields){
   if(el.name==='completedActions'&&!Object.hasOwn(values,el.name))values[el.name]='';
   if(!Object.hasOwn(values,el.name))throw Error('The settings file is missing '+el.name+'.');
   const value=values[el.name];
   if(el.type==='checkbox'){
    if(typeof value!=='boolean')throw Error('Invalid checkbox value.');
    continue;
   }
   if(typeof value!=='string')throw Error('Invalid setting: '+el.name);
   if(el.type==='radio'){
    if(!fields.some(x=>x.name===el.name&&x.value===value))throw Error('Invalid choice: '+el.name);
    continue;
   }
   if(el.name==='priorityOrder'){
    const ids=JSON.parse(value);
    if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'||!/^[a-zA-Z0-9_]+$/.test(x))||new Set(ids).size!==ids.length)throw Error('Invalid priority order.');
    continue;
   }
   if(el.tagName==='SELECT'){
    if(el.name==='nextSeasonDate'){
     if(value!=='unknown'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Invalid season date.');
    }else if(!Array.from(el.options).some(x=>x.value===value))throw Error('Invalid selection: '+el.name);
    continue;
   }
   const check=el.cloneNode();
   check.disabled=false;
   if(el.name.endsWith('Left'))check.max='10000000';
   if(el.name==='phaseWeek')check.max=['pre1','pre2'].includes(values.seasonTiming)?'2':'999';
   check.value=value;
   if(check.value!==value||!check.checkValidity())throw Error('Invalid value: '+el.name);
  }
  for(const el of fields){
   const value=values[el.name];
   if(el.name==='nextSeasonDate')continue;
   if(el.type==='checkbox')el.checked=value;
   else if(el.type==='radio')el.checked=el.value===value;
   else el.value=value;
  }
  scheduleControls();
  const dateSelect=form.elements.nextSeasonDate;
  if(Array.from(dateSelect.options).some(o=>o.value===values.nextSeasonDate))dateSelect.value=values.nextSeasonDate;
  changed();
  notice.textContent='Settings and priorities loaded. Build the timeline to apply them.';
 }catch(error){
  notice.textContent='Could not import settings: '+error.message;
 }finally{
  input.value='';
 }
});

document.getElementById('resetPriorities')?.addEventListener('click',()=>{form.elements.priorityOrder.value='[]';changed();document.getElementById('priorityStatus').textContent='Default priority order restored.';});

restoreTimeline();

if(location.protocol==='file:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname)){
 const label=document.getElementById('plannerVersion');
 const releaseVersion=label.textContent.trim().split('-')[0];
 label.textContent=releaseVersion+'-local';
}

function enablePlannerAnalytics(){
 if(location.protocol!=='https:'||location.hostname!=='www.lastwarplanner.com')return;

 const counter=document.createElement('script');
 counter.src='https://gc.zgo.at/count.js';
 counter.async=true;
 counter.dataset.goatcounter='https://lastwarplanner.goatcounter.com/count';
 counter.dataset.goatcounterSettings=JSON.stringify({path:'/'});

 let clickedBeforeLoad=false;
 const event={path:'build-timeline',title:'Build timeline',event:true,referrer:''};
 for(const control of buildButtons)control.addEventListener('click',()=>{
  if(typeof window.goatcounter?.count==='function')window.goatcounter.count(event);
  else clickedBeforeLoad=true;
 });
 counter.addEventListener('load',()=>{
  if(clickedBeforeLoad)window.goatcounter?.count?.(event);
 });
 document.head.append(counter);
}

enablePlannerAnalytics();
