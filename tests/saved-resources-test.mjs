import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const ctx=vm.createContext({});for(const f of ['shop-data.js','engine.js'])vm.runInContext(fs.readFileSync(new URL('../dist/'+f,import.meta.url),'utf8'),ctx);
const cfg=JSON.parse(fs.readFileSync(new URL('./saved-resources-case.json',import.meta.url),'utf8')),r=ctx.CrystalEngine.plan(cfg);
assert(r.passPurchases>=8);assert.equal(r.paidGold,0);assert.equal(r.monthlyPurchasesMissed,0);
const mobilization=r.rows.filter(x=>x.type==='event'&&x.event==='Total Mobilization');assert.equal(mobilization.length,2);assert(mobilization.every(x=>x.status==='Met'));
for(const row of r.rows)for(const key of ['crystals','gold','silver','vouchers','coins','ammo','premiumPass'])assert(row.balance[key]>=0,key+' at '+row.date);
for(const key of ['crystals','gold','silver','vouchers','coins','ammo'])assert.equal(r.rows.at(-1).balance[key],r.end[key],key+' final balance');
const limits={silver:50,gold:24,voucher:20,weeklyTakeAll:2,advancedPass:4,premiumPass:2,diamonds:80},bought={};for(const row of r.rows.filter(x=>x.type==='shop')){const key=row.date.slice(0,7)+row.item;bought[key]=(bought[key]||0)+row.quantity;assert(bought[key]<=limits[row.item],key+' stock exceeded');}
console.log('Saved-resource regression: Mobilization and passes funded, no paid Gold, stock limits and balances preserved.');
