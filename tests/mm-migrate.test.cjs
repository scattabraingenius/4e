'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');

const { convertMmExportTo4e, STRIPPED_KEYS } = require(path.resolve(__dirname, '../js/mm-migrate.js'));

const sampleMmBundle = {
  version: '1.21-beta',
  people: [
    { id: 'p1', name: 'Dad', color: '#16BBD4' },
    { id: 'p2', name: 'Bella', color: '#F06595' },
    { id: 'p3', name: 'Abby', color: '#9B87F5' },
    { id: 'p4', name: 'Ariel', color: '#F2A81D' }
  ],
  shop: [
    { id: 'sh1', item: 'Milk', got: false, updated: 1000 },
    { id: 'sh2', item: 'Strawberries', got: true, category: 'groceries', updated: 2000 }
  ],
  goals: [
    { id: 'g1', text: 'Pack bags', done: false, people: [], updated: 3000 },
    { id: 'g2', text: 'Practice piano', done: true, people: ['p3'], updated: 4000 }
  ],
  dayPlan: { dayEndTime: '20:30', updated: 5000 },
  fundsSettings: {
    jobs: [
      { id: 'j1', label: 'Empty dishwasher', cents: 200, active: true },
      { id: 'j2', label: 'Walk dog', cents: 150, points: 25, active: true }
    ]
  },
  fundsLedger: [
    { id: 'f1', personId: 'p2', amount: 1500, status: 'approved' },
    { id: 'f2', personId: 'p2', amount: 300, status: 'approved' },
    { id: 'f2', personId: 'p2', amount: 300, status: 'approved' }, // duplicate ID must not double-count
    { id: 'f3', personId: 'p2', amount: 500, status: 'pending' },  // must be ignored
    { id: 'f4', personId: 'p3', amount: 1000, status: 'approved' },
    { id: 'f5', personId: 'p3', amount: -250, status: 'approved' },
    { id: 'f6', personId: 'p4', amount: 400, status: 'declined' }, // must be ignored
    { id: 'f7', personId: 'p1', amount: 9000, status: 'approved' } // Dad ignored from kid carryover
  ],
  // Parent-private / legacy keys that MUST be stripped:
  custodyDays: { '2026-12-23': 'dad' },
  clothingPurchases: [{ id: 'c1', total: 4500 }],
  clothingWalletLedger: [{ id: 'cw1', amount: 2000 }],
  clothingSettlements: [{ id: 'cs1', owed: 1200 }],
  notes: [{ id: 'n1', text: 'Private parent note' }],
  beforeYouLeave: [{ id: 'b1', item: 'Keys' }],
  importantDates: [{ id: 'd1', title: 'Court date' }]
};

const NOW = 1766523600000;
const first = convertMmExportTo4e(sampleMmBundle, { now: NOW, date: '2026-12-23' });
const second = convertMmExportTo4e(sampleMmBundle, { now: NOW, date: '2026-12-23' });

// 1. Idempotent across repeated runs
assert.deepEqual(first, second, 'Running converter twice must produce identical keys and values');

// 2. Shopping & goals converted deterministically
assert.equal(first.summary.shoppingCount, 2);
assert.equal(first.fourElements.shared.shopping.mm_shop_sh1.text, 'Milk');
assert.equal(first.fourElements.shared.shopping.mm_shop_sh2.got, true);
assert.equal(first.summary.goalsCount, 2);
assert.equal(first.fourElements.shared.goals.mm_goal_g1.ownerKidId, 'all');
assert.equal(first.fourElements.shared.goals.mm_goal_g2.ownerKidId, 'abby');
assert.equal(first.fourElements.shared.goals.mm_goal_g2.done, true);

// 3. Day settings & chores
assert.equal(first.fourElements.shared.daySettings.dayEndTime, '20:30');
assert.equal(first.summary.choresCount, 2);
assert.equal(first.fourElements.shared.choreCatalog.mm_chore_j1.points, 20);
assert.equal(first.fourElements.shared.choreCatalog.mm_chore_j2.points, 25);

// 4. Approved balance sums only approved unique kid entries
assert.deepEqual(first.summary.moneyBalancesCents, { bella: 1800, abby: 750, ariel: 0 });
assert.equal(first.fourElements.awardsCarryover.bella.mm_carryover_bella.cents, 1800);
assert.equal(first.fourElements.awardsCarryover.abby.mm_carryover_abby.cents, 750);
assert.equal(first.fourElements.awardsCarryover.ariel, undefined);

// 5. All custody & parent finance keys stripped from output
const outStr = JSON.stringify(first.fourElements);
for (const k of ['custodyDays', 'clothingPurchases', 'clothingSettlements', 'Private parent note', 'Court date']) {
  assert.equal(outStr.includes(k), false, `Output must not contain stripped parent data: ${k}`);
}
assert.ok(first.summary.strippedKeys.includes('custodyDays'));
assert.ok(first.summary.strippedKeys.includes('clothingSettlements'));
assert.ok(STRIPPED_KEYS.includes('notes'));

console.log('mm-migrate.test.cjs: 5 passed, 0 failed');
