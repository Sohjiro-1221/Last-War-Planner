import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({});
for (const file of ['shop-data.js', 'engine.js']) {
  const source = fs.readFileSync(new URL('./dist/' + file, import.meta.url), 'utf8');
  vm.runInContext(source, context);
}
const planner = context.CrystalEngine;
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
console.log('Eight-week trade-offs follow priority order. Later deadlines cannot undo earlier spending.');
