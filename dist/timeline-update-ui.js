/* Calendar and inventory sync. Settings change only after inventory confirmation. */
(function(){
'use strict';
const update=TimelineUpdate,byId=id=>document.getElementById(id);
const open=byId('updateToday'),dialog=byId('todayDialog'),checklist=byId('todayChecklist');
const reviewForm=byId('todayConfirmation'),list=byId('todayRows'),toggle=byId('toggleTodayChecks');
const heading=byId('todayDialogTitle'),reviewNote=byId('todayReviewNote');
let draft,resetTimer;

function syncButton(){
 const start=form.elements.asOf.value,today=update.gameDate();
 open.disabled=button.disabled||!forecast||start>today;
 open.title=!forecast?'Build a timeline first':
  start>today?'The timeline starts after the current game date':'Review completed actions and sync your calendar and inventory';
}

function updateCheckCount(){
 const boxes=[...list.querySelectorAll('input[type=checkbox]')],checked=boxes.filter(input=>input.checked).length;
 toggle.hidden=!boxes.length;
 toggle.textContent=checked===boxes.length&&boxes.length?'Clear checks':'Check all';
 byId('todayCheckCount').textContent=boxes.length?checked+' of '+boxes.length+' checked':'No actions to check off.';
}

function showStep(confirming){
 checklist.hidden=confirming;
 reviewForm.hidden=!confirming;
 byId('todayChecklistFooter').hidden=confirming;
 byId('todayConfirmationFooter').hidden=!confirming;
 byId('backToTodayChecklist').hidden=!draft.hasChecklist;
 heading.textContent=confirming?'Confirm Today’s Inventory':'Sync Calendar & Inventory';
 dialog.querySelector('.aboutDialogContent').scrollTop=0;
 heading.focus({preventScroll:true});
}

const selectedActions=()=>new Set([...list.querySelectorAll('input:checked')].map(input=>Number(input.value)));

function renderChecklist(settings,today,selected=new Set()){
 const rows=update.reviewRows(settings,forecast.rows,compactRows(true),today);
 draft={settings,today,rows,hasChecklist:settings.asOf<today||rows.some(row=>row.actionable)};
 list.innerHTML=rows.map(({row,actionable,automatic},index)=>{
  if(automatic)return '';
  const cost=(row.spent||0)+(row.exchanges||0)*5000;
  const date='<time datetime="'+esc(row.date)+'">'+esc(short(row.date))+'</time>';
  const details='<span class="todayRowDetails">'+actionText(row,cost)+'</span>';
  if(!actionable)return '<div class="todayReviewRow todayContextRow">'+date+details+'</div>';
  return '<label class="todayReviewRow check"><input type="checkbox" value="'+index+'"'+(selected.has(index)?' checked':'')+'>'+date+details+'</label>';
 }).join('')||'<p class="hint">Continue to review your inventory and calendar.</p>';
 const last=forecast.rows.at(-1)?.date;
 byId('todayReviewDates').textContent=short(settings.asOf)+' through '+short(today)+(last&&last<today?' · Timeline ends '+short(last):'');
 updateCheckCount();
}

function refreshDraftDate(){
 const today=update.gameDate();
 if(today===draft.today)return false;
 if(today<draft.settings.asOf){dialog.close();return true;}
 renderChecklist(draft.settings,today,selectedActions());
 showStep(false);
 byId('todayCheckCount').textContent='The game date changed. Review the updated checklist before continuing.';
 return true;
}

open.addEventListener('click',()=>{
 syncButton();
 if(open.disabled)return;
 renderChecklist(config(),update.gameDate());
 dialog.showModal();
 if(draft.hasChecklist)showStep(false);
 else reviewInventory();
});
byId('closeToday').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{draft=null;});
list.addEventListener('change',updateCheckCount);
toggle.addEventListener('click',()=>{
 const boxes=[...list.querySelectorAll('input[type=checkbox]')],check=boxes.some(input=>!input.checked);
 for(const box of boxes)box.checked=check;
 updateCheckCount();
});
byId('backToTodayChecklist').addEventListener('click',()=>showStep(false));

function inventoryLabel(field){
 const source=form.elements[field];
 const label=source.closest('.shopItemRow')?.querySelector('.shopItemName > span')||
  source.closest('label').querySelector(':scope > span');
 return label.outerHTML;
}

function numberField(field,labelMarkup,value,labelClass=''){
 const source=form.elements[field],required=source.required?' required':'';
 const max=source.max?' max="'+esc(source.max)+'"':'';
 const placeholder=source.placeholder?' placeholder="'+esc(source.placeholder)+'"':'';
 const styling=labelClass?' class="'+esc(labelClass)+'"':'';
 return '<label'+styling+'>'+labelMarkup+'<input type="number" name="'+esc(field)+'" min="0" step="1" value="'+esc(value)+
  '"'+max+placeholder+required+'></label>';
}

function reviewEventProgress(summary){
 const container=byId('todayEventProgress');
 container.replaceChildren();
 const [item]=summary.eventProgress;
 container.hidden=!item||summary.position.event==='Total Mobilization';
 if(container.hidden)return false;
 const layout=byId('currentEventControls').cloneNode(true);
 layout.removeAttribute('id');
 layout.hidden=false;
 layout.disabled=false;
 const legend=layout.querySelector('legend');
 legend.removeAttribute('id');
 legend.textContent=summary.position.event+' Rewards';
 const wrappers=[...layout.querySelectorAll('[data-current-progress]')];
 const active=wrappers.find(wrapper=>wrapper.dataset.currentProgress===summary.position.event);
 for(const wrapper of wrappers)if(wrapper!==active)wrapper.remove();
 const input=active.querySelector('input');
 input.value=item.value;
 if(item.key==='coinsBought'&&summary.carry.progress?.coinsBought==null)input.dataset.inferredGlitterCoins='';
 const radios=[...layout.querySelectorAll('input[name="currentEventStatus"]')];
 for(const radio of radios)radio.checked=radio.value===summary.currentEventStatus;
 function syncSelection(){
  const partial=radios.some(radio=>radio.checked&&radio.value==='partial');
  active.hidden=false;
  input.disabled=!partial;
 }
 layout.addEventListener('change',syncSelection);
 syncSelection();
 container.append(layout);
 return true;
}

function reviewGoalProgress(summary){
 const {settings,today}=draft,{position,days,carry}=summary;
 const day=CrystalEngine.date(today);
 const active=position.eventStart&&position.eventStart<=today&&today<=position.eventEnd;
 const event=active?{name:position.event,start:CrystalEngine.date(position.eventStart)}:null;
 const scheduled=update.scheduleThrough(settings,today);
 const hasRewards=reviewEventProgress(summary);
 const hasPacks=renderEventPackProgress(settings,event,day,carry,byId('todayEventPackProgress'));
 const hasPasses=renderCurrentPassProgress(settings,scheduled,day,carry,byId('todayCurrentPassProgress'));
 const selectedPasses=update.passIds.filter(id=>update.mallPassSelected(settings,id));
 byId('todayMallProgress').hidden=!selectedPasses.length;
 byId('todayPassFields').innerHTML=selectedPasses.map(id=>{
  const field=update.daysField(id),{label,icon}=mallPassDisplay(id,position.passSeason);
  const markup='<span class="current-progress-item"><img class="packMetaIcon" src="'+esc(icon)+'" alt="" width="20" height="20">'+esc(label)+'</span>';
  return numberField(field,markup,days[field],'current-progress-count');
 }).join('');
 byId('todayProgressEmpty').hidden=!!(hasRewards||hasPacks||hasPasses||selectedPasses.length);
}

function reviewInventory(){
 if(refreshDraftDate())return;
 const selected=selectedActions();
 let summary;
 try{
  summary=update.collectReview(draft.settings,draft.rows,selected,draft.today);
  if(![...form.elements.passSeason.options].some(option=>Number(option.value)===summary.position.passSeason)){
   throw Error('Season '+summary.position.passSeason+' is outside the planner’s season list. Review the current season in Calendar & Income.');
  }
 }catch(error){
  showStep(false);
  byId('todayCheckCount').textContent=error.message;
  return;
 }
 draft.summary=summary;
 const {position,values,remaining,negative,vipBought,glitterBasesBought}=summary;
 const cards=[
  ['Your Inventory',Object.keys(update.inventory).map(field=>numberField(field,inventoryLabel(field),Math.max(0,values[field]))).join('')],
  ['Crystal Shop Inventory',Object.entries(update.shop).map(([field,[,cap]])=>numberField(field,inventoryLabel(field),Math.max(0,Math.min(cap,remaining[field])))).join('')],
 ];
 byId('todayInventoryFields').innerHTML=cards.map(([title,body])=>'<fieldset><legend>'+title+'</legend><div class="todayCountGrid">'+body+'</div></fieldset>').join('');
 const timing=position.seasonTiming.startsWith('week')?'Season '+position.passSeason+' · Week '+position.seasonTiming.slice(4):
  position.seasonTiming.startsWith('pre')?'Pre-Season S'+(position.passSeason+1)+' · Week '+position.seasonTiming.slice(3):
  position.seasonTiming==='post'?'Post-Season S'+position.passSeason+' · Week '+position.phaseWeek:'Season 0';
 byId('todayPositionSummary').textContent=short(draft.today)+' · '+timing+(position.eventStart?' · '+position.event:'');
 reviewGoalProgress(summary);

 const messages=[];
 if(negative.length)messages.push('Some checked actions need resources from unchecked rows. Review '+negative.join(', ')+' before confirming.');
 const newPacks=vipBought.filter(level=>!draft.settings.vipBought.includes(level)).length;
 if(newPacks)messages.push(newPacks+' VIP '+(newPacks===1?'pack will':'packs will')+' be marked as purchased.');
 for(const base of glitterBasesBought)messages.push(update.marketBases[base].name+' will be marked as purchased.');
 reviewNote.textContent=messages.join(' ');
 reviewNote.hidden=!messages.length;
 showStep(true);
}
byId('reviewTodayInventory').addEventListener('click',reviewInventory);

function updateDraftPurchase(input){
 if(!draft?.summary||!input.validity?.valid)return;
 const {carry,position}=draft.summary;
 updateGoalPurchase(input,carry,position.eventStart,draft.today);
 const glitterProgress=reviewForm.elements.glitterCurrentCoinsBought;
 if(glitterProgress?.dataset.inferredGlitterCoins!=null)glitterProgress.value=update.glitterCoinsBought(carry.progress);
}

reviewForm.addEventListener('input',event=>{
 if(event.target.name==='glitterCurrentCoinsBought')delete event.target.dataset.inferredGlitterCoins;
 if(event.target.dataset.eventPackId!=null)updateDraftPurchase(event.target);
});
reviewForm.addEventListener('change',event=>{
 if(event.target.dataset.currentPassKey||event.target.dataset.eventPackId!=null)updateDraftPurchase(event.target);
});

reviewForm.addEventListener('submit',event=>event.preventDefault());
byId('confirmTodayInventory').addEventListener('click',()=>{
 if(!draft?.summary||!reviewForm.reportValidity()||refreshDraftDate())return;
 const {days,budgets,position,vipBought,carry,eventProgress}=draft.summary;
 for(const field of [...Object.keys(update.inventory),...Object.keys(update.shop),...Object.keys(days)]){
  form.elements[field].value=reviewForm.elements[field]?.value??days[field];
 }
 for(const [key,value] of Object.entries(budgets))form.elements[key].value=value;
 for(const field of ['asOf','passSeason','seasonTiming','phaseWeek','event'])form.elements[field].value=position[field];
 const currentEventStatus=reviewForm.elements.currentEventStatus?.value??draft.summary.currentEventStatus;
 form.elements.currentEventStatus.value=currentEventStatus;
 if(currentEventStatus==='complete'&&position.event==='Total Mobilization'&&draft.settings.tmMode==='save')carry.tmLastEvent=position.eventStart;
 for(const level of vipBought)form.elements['vipBought'+level].checked=true;
 for(const item of update.progressFields){
  const input=form.elements[item.field];
  if(input)input.value='';
 }
 for(const item of eventProgress){
  const reviewed=reviewForm.elements[item.field];
  if(!reviewed)continue;
  const value=currentEventStatus==='partial'?reviewed.value:'';
  const recordedCoins=item.key==='coinsBought'&&currentEventStatus!=='partial'?carry.progress?.coinsBought:undefined;
  form.elements[item.field].value=recordedCoins??value;
  if(value!==''){
   carry.progress??={start:position.eventStart};
   carry.progress[item.key]=update.progressValue(item,value);
  }else if(carry.progress&&currentEventStatus!=='complete'&&(currentEventStatus==='partial'||item.key!=='coinsBought')){
   delete carry.progress[item.key];
  }
 }
 form.elements.eventProgressScope.value=eventProgress.length?update.progressScope(position):'';
 form.elements.completedActions.value=JSON.stringify(carry);
 scheduleControls();
 const next=form.elements.nextSeasonDate;
 if(!next.disabled&&[...next.options].some(option=>option.value===position.nextSeasonDate))next.value=position.nextSeasonDate;
 dialog.close();
 changed();
 build();
});

const observer=new MutationObserver(syncButton);
observer.observe(results,{attributes:true,attributeFilter:['hidden']});
observer.observe(button,{attributes:true,attributeFilter:['disabled']});
form.elements.asOf.addEventListener('input',syncButton);

function scheduleResetCheck(){
 clearTimeout(resetTimer);
 syncButton();
 const now=Date.now();
 resetTimer=setTimeout(scheduleResetCheck,update.nextGameReset(now)-now);
}
window.addEventListener('focus',scheduleResetCheck);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleResetCheck();});
scheduleResetCheck();
})();
