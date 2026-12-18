import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({});
for (const file of ['shop-data.js', 'engine.js']) {
  const source = fs.readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
  vm.runInContext(source, context);
}
const planner = context.CrystalEngine;
const vipOrder = ['taylor', 'shirley'].flatMap(survivor =>
  Array.from({ length: 6 }, (_, star) => 'vip_' + survivor + '_' + star)
);
assert.deepEqual(Array.from(planner.defaultPriorityOrder), [
  'shopMonthly', 'tm200', 'tm400', 'tm600', 'tmPackTargets', 'bull', 'glitterSix', 'glitterBase', 'glitter3', 'bountyII', 'glitter1000', 'glitterMilestone400', 'glitterMilestone1000',
  'bountyIII', 'bounty1000', 'bounty1400', 'bounty2000',
  'pass_seasonLuxury', 'weaponTankPremium', 'weaponAirPremium', 'weaponMissilePremium', 'pass_seasonAdvanced', 'seasonPacks',
  'pass_core', 'pass_components', 'pass_parts', 'glitterIII', 'glitterPack_gold200', 'glitterPack_gold500', 'glitterPack_gold1000',
  'glitter4', 'glitter5', 'glitterMilestone2500', 'glitterMilestone4000', 'glitterSave', 'glitterBuy', 'bountyGoldPremium', 'bountyGoldLuxury', 'bounty3000',
  'pass_dronePremium', 'pass_droneAdvanced', 'pass_overlordPremium', 'pass_overlordAdvanced', 'pass_heroPremium', 'pass_heroAdvanced',
  'pass_monthly', 'pass_takeAll', 'pass_coin', 'pass_exp', ...vipOrder,
]);
const previousDefaultOrder = [
  'shopMonthly', 'tm', 'tmPackTargets', 'bull', 'glitterSix', 'glitter3', 'bountyII',
  'pass_seasonLuxury', 'weaponTankPremium', 'weaponAirPremium', 'weaponMissilePremium', 'pass_seasonAdvanced', 'seasonPacks',
  'glitter1000', 'pass_core', 'pass_components', 'pass_parts', 'glitterIII', 'bountyIII',
  'bounty1000', 'bounty1400', 'bounty2000', 'bounty3000', 'bountyVoucherPacks', 'glitter4', 'glitter5', 'glitterSave', 'glitterBuy',
  'pass_monthly', 'pass_takeAll', 'pass_coin', 'pass_exp', 'pass_dronePremium', 'pass_droneAdvanced',
  'pass_overlordPremium', 'pass_overlordAdvanced', 'pass_heroPremium', 'pass_heroAdvanced',
  'glitterPack_gold200', 'glitterPack_gold500', 'glitterPack_gold1000', 'bountyGoldPremium', 'bountyGoldLuxury', ...vipOrder,
];
assert.equal(planner.wasDefaultPriorityOrder(previousDefaultOrder), true);
assert.equal(planner.wasDefaultPriorityOrder(previousDefaultOrder.slice(0, -1)), false);
assert.equal(planner.wasDefaultPriorityOrder(previousDefaultOrder.toSpliced(0, 2, 'tm', 'shopMonthly')), false);
assert.equal(planner.wasDefaultPriorityOrder(planner.defaultPriorityOrder), false);
const previousMobilizationOrder = Array.from(planner.defaultPriorityOrder).toSpliced(1, 3, 'tm');
assert.equal(planner.wasDefaultPriorityOrder(previousMobilizationOrder), true);
const previousMarketOrder = previousMobilizationOrder.filter(id => id !== 'glitterBase');
previousMarketOrder.splice(previousMarketOrder.indexOf('glitterSave'), 0, 'glitterBase');
assert.equal(planner.wasDefaultPriorityOrder(previousMarketOrder), true);
assert.equal(planner.wasDefaultPriorityOrder(previousMarketOrder.toSpliced(0, 2, 'tm', 'shopMonthly')), false);
assert.deepEqual(Array.from(planner.normalizePriorities(['bull', 'tm', 'glitter3'], 600)), ['bull', 'tm200', 'tm400', 'tm600', 'glitter3']);
assert.deepEqual(Array.from(planner.normalizePriorities(['tm400', 'bull', 'tm'], 600)), ['tm400', 'bull', 'tm200', 'tm600']);

const settings = {
  asOf: '2026-11-30',
  phase: 'offseason',
  event: 'Bounty Hunter',
  passSeason: 5,
  timelineSeason: 5,
  finished: 'no',
  boundedForecast: true,
  earlyPurchases: true,
  amethyst: 5000,
  silver: 0,
  gold: 0,
  vouchers: 0,
  coins: 10000,
  ammo: 1000,
  shopSilver: 1,
  shopGold: 1,
  shopVouchers: 0,
  capSilver: 1,
  capGold: 1,
  capVoucher: 0,
  shopTargets: {},
  weekly: 0,
  bountyII: 1,
  bountyIII: 0,
  bullseyeValue: 100,
  glitterSix: false,
  remainingCoins: 0,
  remainingAmmo: 0,
  tmPacks: 40,
  useGold: false,
  allowExtraGold: false,
  seasonPack1: true,
  priorityOrder: ['seasonPacks', 'bountyII'],
};

function plan({ nextSeasonDate, weeks, priorityOrder = settings.priorityOrder, amethyst = settings.amethyst }) {
  const result = planner.plan({ ...settings, nextSeasonDate, weeks, priorityOrder, amethyst });
  const bounties = result.rows.filter(row => row.type === 'event' && row.event === 'Bounty Hunter');
  const bounty = bounties[0];
  const seasonPack = result.rows.find(row => row.passId === 'seasonPack1');
  assert.equal(bounty?.date, '2026-12-06');
  assert.equal(seasonPack?.date, nextSeasonDate);
  assert.equal(result.paidGold, 0, 'Crystal Shop and event funding must remain free-to-play');
  for (const [index, row] of result.rows.entries()) {
    if (index > 0) assert(row.date >= result.rows[index - 1].date, 'Rows must appear in date order');
    for (const resource of ['crystals', 'gold', 'silver']) {
      assert(row.balance[resource] >= 0, 'Unexpected negative ' + resource + ' balance on ' + row.date);
    }
  }
  for (const resource of ['crystals', 'gold', 'silver']) {
    assert.equal(result.rows.at(-1).balance[resource], result.end[resource], 'Final ' + resource + ' balance');
  }
  return { bounty, bounties, seasonPack };
}

const near = plan({ nextSeasonDate: '2027-01-25', weeks: 10 });
assert.equal(near.bounty.status, 'Shortfall', 'Leave crystals for the higher priority within eight weeks');
assert.equal(near.seasonPack.status, 'Met');

const reversed = plan({ nextSeasonDate: '2027-01-25', weeks: 10, priorityOrder: ['bountyII', 'seasonPacks'] });
assert.equal(reversed.bounty.status, 'Met', 'Reordering priorities changes the decision within eight weeks');
assert.equal(reversed.seasonPack.status, 'Shortfall');

const far = plan({ nextSeasonDate: '2027-02-01', weeks: 18 });
assert.equal(far.bounty.status, 'Met', 'A higher priority 57 days later must not unwind the earlier Bounty purchase');
assert.equal(far.seasonPack.status, 'Shortfall');
const shortForecast = planner.plan({ ...settings, nextSeasonDate: '2027-02-01', weeks: 8 });
const sameBounty = shortForecast.rows.find(row => row.type === 'event' && row.event === 'Bounty Hunter');
assert.equal(sameBounty?.status, far.bounty.status, 'Appending rotations preserves the earlier decision');

const rolling = plan({ nextSeasonDate: '2027-02-01', weeks: 18, amethyst: 10000 });
assert.equal(rolling.bounty.status, 'Met');
const januaryBounty = rolling.bounties.find(row => row.date === '2027-01-03');
assert.equal(januaryBounty?.status, 'Shortfall', 'The later Bounty has its own eight-week window');
assert.equal(rolling.seasonPack.status, 'Met');

const boundary = planner.plan({
  ...settings,
  seasonPack1: false,
  pass_exp: true,
  weeklyDays_exp: 61,
  nextSeasonDate: 'unknown',
  weeks: 10,
  priorityOrder: ['pass_exp', 'bountyII'],
});
const firstBounty = boundary.rows.find(row => row.type === 'event' && row.event === 'Bounty Hunter');
const firstPass = boundary.rows.find(row => row.passId === 'exp');
assert.equal(firstPass?.date, '2027-01-31');
assert.equal(firstBounty?.status, 'Shortfall', 'Exactly eight weeks later is still protected');
assert.equal(firstPass.status, 'Met');
// Two Mobilizations straddle a stock reset. Several cheaper, recurring
// decisions must not crowd out the second event when it enters their window.
const monthBoundary = planner.plan({
  asOf: '2026-12-05',
  phase: 'season',
  seasonCurrentWeek: 1,
  timelineSeason: 6,
  passSeason: 6,
  weeks: 9,
  finished: 'no',
  boundedForecast: true,
  earlyPurchases: true,
  sixDayIncome: true,
  dailyAmmo: true,
  flexiblePasses: true,
  amethyst: 22000,
  silver: 30000,
  gold: 13000,
  vouchers: 0,
  ammo: 120,
  coins: 40,
  shopGold: 0,
  shopSilver: 50,
  shopVouchers: 20,
  shopAdvancedPass: 4,
  shopPremiumPass: 2,
  shopTargets: { g: 24, v: 20 },
  capGold: 24,
  capSilver: 50,
  capVoucher: 20,
  factory: 8232,
  weeklyBoss: 13000,
  weekly: 75232,
  goldMode: 'free',
  glitterSaveGoal: 4000,
  glitterII: 6,
  bountyII: 6,
  bullseyeValue: 135,
  tmMode: 'gold',
  tmPacks: 40,
  pass_core: true,
  weeklyDays_core: '',
  pass_dronePremium: true,
  priorityOrder: ['shopMonthly', 'tm', 'bull', 'glitterSix', 'bountyII', 'pass_core', 'pass_dronePremium', 'glitterSave'],
});
const mobilizations = monthBoundary.rows.filter(row => row.type === 'event' && row.event === 'Total Mobilization');
assert.equal(mobilizations.length, 2);
for (const row of mobilizations) {
  assert.equal(row.status, 'Met', 'Fund Total Mobilization on ' + row.date);
  assert.equal(row.vouchers, 20);
  assert.equal(row.gold, 10000);
}
assert.equal(monthBoundary.monthlyPurchasesMissed, 0);
assert.equal(monthBoundary.paidGold, 0);
assert.equal(monthBoundary.optionalGoldUsed, 0, 'Save stored Gold for the higher priority');
const drones = monthBoundary.rows.filter(row => row.passId === 'dronePremium');
assert.equal(drones.length, 2);
assert(drones.every(row => row.status === 'Met' && row.passVoucherCount === 1));
assert(monthBoundary.rows.every(row =>
  ['crystals', 'gold', 'silver', 'vouchers', 'coins', 'ammo'].every(key => row.balance[key] >= 0)
));
console.log('Eight-week priorities, month rollover and Gold reservations passed.');
