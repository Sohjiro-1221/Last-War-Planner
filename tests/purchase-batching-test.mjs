import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../dist/shop-data.js', import.meta.url), 'utf8'), context);
const engine = fs.readFileSync(new URL('../dist/engine.js', import.meta.url), 'utf8');
vm.runInContext(engine.replace('root.CrystalEngine={', 'root.batchShopGold=batchShopGold;root.CrystalEngine={'), context);

function gold(date, quantity, crystals, ownedGold, advanceMonthly = false) {
 return {type: 'shop', item: 'gold', date, quantity, spent: quantity * 5000,
  advanceMonthly, detail: 'Crystal Shop exchange.', balance: {crystals, gold: ownedGold}};
}

function action(date, crystals, ownedGold) {
 return {type: 'pass', date, balance: {crystals, gold: ownedGold}};
}

let rows = [gold('2026-12-01', 1, 5000, 500), gold('2026-12-02', 1, 0, 1000, true)];
context.batchShopGold(rows);
assert.deepEqual(rows.map(row => [row.date, row.quantity, row.spent, row.balance]), [
 ['2026-12-01', 2, 10000, {crystals: 0, gold: 1000}],
]);

rows = [gold('2026-12-01', 1, 5000, 500, true), action('2026-12-01', 5000, 500), gold('2026-12-02', 1, 0, 1000)];
context.batchShopGold(rows);
assert.deepEqual(rows.map(row => [row.date, row.quantity, row.balance]), [
 ['2026-12-01', undefined, {crystals: 10000, gold: 0}],
 ['2026-12-02', 2, {crystals: 0, gold: 1000}],
]);

rows = [gold('2026-12-01', 1, 0, 500, true), action('2026-12-01', 0, 0), gold('2026-12-02', 1, 0, 500, true)];
context.batchShopGold(rows);
assert.equal(rows.length, 3, 'Gold needed before the next exchange must remain on its own day.');

rows = [gold('2026-12-02', 1, 5000, 500), action('2026-12-02', 5000, 0), gold('2026-12-02', 1, 0, 500)];
context.batchShopGold(rows);
assert.deepEqual(rows.map(row => row.balance), [{crystals: 0, gold: 1000}, {crystals: 0, gold: 500}]);

rows = [gold('2026-12-31', 1, 5000, 500, true), gold('2027-01-01', 1, 0, 1000, true)];
context.batchShopGold(rows);
assert.equal(rows.length, 2, 'Batches must respect the Crystal Shop reset.');

const app = fs.readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
const sameDayShop = [
 {...gold('2026-12-02', 1, 10000, 0), item: 'voucher'},
 gold('2026-12-02', 1, 5000, 500),
 gold('2026-12-02', 1, 0, 1000),
];
const compactRows = (rows, match = 'undefined') => vm.runInNewContext(
 app.slice(app.indexOf('function isGoldPurchase'), app.indexOf('function purchaseClass'))+
 `;const matches = ${match};compactRows(false, matches).filter(row => !matches || matches(row))`,
 {forecast: {rows}, fmt: number => number.toLocaleString('en-US'), CrystalEngine: context.CrystalEngine,
  config: () => ({vipBought: [1]})},
);
const compact = compactRows(sameDayShop);
assert.equal(compact.length, 1);
assert.deepEqual(Array.from(compact[0].items), ['1 Mobilization Pack vouchers', '1,000 Gold']);
assert.equal(compact[0].spent, 15000);
const fundedPass = {type: 'pass', date: '2026-12-02', title: 'Buy pass', passVoucher: 'Advanced Battle Pass Voucher I'};
const crystalRows = compactRows([...sameDayShop, fundedPass], 'isCrystalPurchase');
assert.equal(crystalRows.length, 1);
assert.deepEqual(Array.from(crystalRows[0].pathItems), ['1 Mobilization Pack vouchers']);
assert.equal(crystalRows[0].spent, 5000);
const goldRows = compactRows([...sameDayShop, fundedPass], 'isGoldPurchase');
assert.equal(goldRows.length, 1);
assert.equal(goldRows[0].type, 'shop', 'A Gold exchange does not turn a voucher-funded pass into a Gold purchase.');
assert.deepEqual(Array.from(goldRows[0].items), ['1,000 Gold']);
assert.equal(goldRows[0].spent, 10000);
const sunday = compactRows([
 {type: 'income', date: '2026-12-06', source: 'Weekly Alliance Celebration', income: 4000, balance: {crystals: 4000}},
 {type: 'income', date: '2026-12-06', source: 'Factory Production', income: 100, balance: {crystals: 4100}},
 {type: 'income', date: '2026-12-07', source: 'Weekly Boss Damage', income: 9000, balance: {crystals: 13100}},
 {type: 'income', date: '2026-12-07', source: 'VS Chests + Daily Attack Chest + Factory Production', income: 9100, balance: {crystals: 22200}},
]);
assert.equal(sunday.length, 3);
assert.equal(sunday[0].title, 'Collect 4,100 Crystals — Weekly Alliance Celebration + Factory Production');
assert.equal(sunday[0].balance.crystals, 4100);
assert.equal(sunday[1].source, 'Weekly Boss Damage');

const vipPack = (date, vipSurvivor, vipShards) => ({type: 'vip_pack', date, vipSurvivor, vipShards});
const upgrades = compactRows([
 vipPack('2026-12-02', 'taylor', 25),
 vipPack('2026-12-02', 'shirley', 10),
 vipPack('2026-12-03', 'taylor', 50),
 vipPack('2026-12-04', 'taylor', 50),
 {type: 'vip_goal', date: '2026-12-04', vipSurvivor: 'taylor', status: 'Met'},
 {type: 'vip_goal', date: '2026-12-07', vipSurvivor: 'shirley', status: 'Shortfall'},
]);
assert.deepEqual(Array.from(upgrades.slice(0, 4), row => row.vipUpgradeStars), [1, 0, 2, undefined]);
assert.deepEqual(Array.from(upgrades.filter(row => row.type === 'vip_goal'), row => row.status), ['Shortfall']);
console.log('Gold exchange batching respects demand, Crystal balances and monthly stock resets.');
