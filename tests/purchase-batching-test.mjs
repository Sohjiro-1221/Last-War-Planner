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
const compact = vm.runInNewContext(
 app.slice(app.indexOf('function compactRows'), app.indexOf('function purchaseClass'))+';compactRows()',
 {forecast: {rows: sameDayShop}, fmt: number => number.toLocaleString('en-US')},
);
assert.equal(compact.length, 1);
assert.deepEqual(Array.from(compact[0].items), ['1 Mobilization Pack vouchers', '1,000 Gold']);
assert.equal(compact[0].spent, 15000);
console.log('Gold exchange batching respects demand, Crystal balances and monthly stock resets.');
