'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rulesJsonPath = path.join(root, 'database.rules.json');
const rawRules = fs.readFileSync(rulesJsonPath, 'utf8');
const parsedRules = JSON.parse(rawRules); // Fails if comments or invalid JSON exist

const Cfg = require(path.join(root, 'js/config.js'));
const Rules = require(path.join(root, 'js/rules-model.js'));

const UID = Cfg.DEMO_UIDS;
const NOW = Date.parse('2026-12-23T21:00:00Z');
const TODAY = Cfg.localYmd(0, NOW);
const YEST = Cfg.localYmd(-1, NOW);

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

// 1. Structural assertions on database.rules.json itself
check('database.rules.json is strict JSON with default-deny root', () => {
  assert.equal(parsedRules.rules['.read'], false);
  assert.equal(parsedRules.rules['.write'], false);
});

check('database.rules.json locks /s2g and parentPrivate to __DAD_UID__ only', () => {
  const s2g = parsedRules.rules.planners['the-grind-scattabrain-2026'];
  assert.equal(s2g['.read'], "auth != null && auth.uid == '__DAD_UID__'");
  assert.equal(s2g['.write'], "auth != null && auth.uid == '__DAD_UID__'");
  const priv = parsedRules.rules.fourElements.parentPrivate;
  assert.equal(priv['.read'], "auth != null && auth.uid == '__DAD_UID__'");
  assert.equal(priv['.write'], "auth != null && auth.uid == '__DAD_UID__'");
});

check('database.rules.json contains only placeholders, no real emails or hard-coded UIDs', () => {
  assert.doesNotMatch(rawRules, /@gmail\.com|@yahoo\.com|@icloud\.com/i);
  assert.match(rawRules, /__DAD_UID__/);
  assert.match(rawRules, /__BELLA_UID__/);
  assert.match(rawRules, /__ABBY_UID__/);
  assert.match(rawRules, /__ARIEL_UID__/);
});

check('database.rules.json contains no invalid newRoot reference', () => {
  assert.doesNotMatch(rawRules, /\bnewRoot\b/);
});

check('approvedPoints and moneyLedger are Dad-only write and moneyLedger denies sibling read', () => {
  const ap = parsedRules.rules.fourElements.publicActivity['$kidId'].approvedPoints['$entryId'];
  assert.equal(ap['.write'], "auth != null && auth.uid == '__DAD_UID__'");
  const ml = parsedRules.rules.fourElements.awards['$kidId'].moneyLedger;
  assert.equal(ml['.write'], "auth != null && auth.uid == '__DAD_UID__'");
  assert.match(ml['.read'], /directory\/' \+ auth\.uid \+ '\/kidId'\)\.val\(\) == \$kidId/);
});

check('inAppUnlocks requires rewardCatalog kind == in_app and active == true', () => {
  const ul = parsedRules.rules.fourElements.kids['$kidUid'].inAppUnlocks['$itemId'];
  assert.match(ul['.write'], /rewardCatalog\/' \+ \$itemId \+ '\/kind'\)\.val\(\) == 'in_app'/);
  assert.match(ul['.write'], /rewardCatalog\/' \+ \$itemId \+ '\/active'\)\.val\(\) == true/);
});

// 2. Behavioral checks against RulesModel across anon, outsider, bella, abby, ariel, dad
const db = Cfg.createSampleState(NOW);
const writeOpts = extra => Object.assign({ now: NOW, uidMap: UID }, extra);

check('unauthenticated user is denied everywhere', () => {
  assert.equal(Rules.canRead(db, 'fourElements/shared/shopping', null, UID).allowed, false);
  assert.equal(Rules.canRead(db, 'fourElements/parentPrivate', null, UID).allowed, false);
  assert.equal(Rules.canRead(db, 'planners/the-grind-scattabrain-2026', null, UID).allowed, false);
  assert.equal(Rules.canWrite(db, 'fourElements/shared/shopping/x', null, null, writeOpts()).allowed, false);
});

check('outsider Google account is denied everywhere', () => {
  assert.equal(Rules.canRead(db, 'fourElements/directory', 'random-stranger-uid', UID).allowed, false);
  assert.equal(Rules.canRead(db, 'fourElements/shared/shopping', 'random-stranger-uid', UID).allowed, false);
});

for (const kid of ['bella', 'abby', 'ariel']) {
  const kidUid = UID[kid];
  const other = kid === 'bella' ? 'abby' : 'bella';
  const otherUid = UID[other];

  check(`${kid} DENIED reading/writing parentPrivate`, () => {
    assert.equal(Rules.canRead(db, 'fourElements/parentPrivate', kidUid, UID).allowed, false);
    assert.equal(Rules.canRead(db, 'fourElements/parentPrivate/custodyNote', kidUid, UID).allowed, false);
    assert.equal(Rules.canWrite(db, 'fourElements/parentPrivate/custodyNote', 'hack', kidUid, writeOpts()).allowed, false);
  });

  check(`${kid} DENIED reading/writing /s2g planner node`, () => {
    assert.equal(Rules.canRead(db, 'planners/the-grind-scattabrain-2026', kidUid, UID).allowed, false);
    assert.equal(Rules.canWrite(db, 'planners/the-grind-scattabrain-2026/tasks', [], kidUid, writeOpts()).allowed, false);
  });

  check(`${kid} DENIED reading sibling moneyLedger and requests`, () => {
    assert.equal(Rules.canRead(db, `fourElements/awards/${other}/moneyLedger`, kidUid, UID).allowed, false);
    assert.equal(Rules.canRead(db, `fourElements/requests/${other}`, kidUid, UID).allowed, false);
    assert.equal(Rules.canRead(db, `fourElements/kids/${otherUid}/prefs`, kidUid, UID).allowed, false);
    assert.equal(Rules.canRead(db, `fourElements/awards/${kid}/moneyLedger`, kidUid, UID).allowed, true);
  });

  check(`${kid} DENIED writing approvedPoints, moneyLedger, catalogs, teamGoal, calendar, directory`, () => {
    assert.equal(Rules.canWrite(db, `fourElements/publicActivity/${kid}/approvedPoints/fake`, { id: 'fake', kind: 'bonus', points: 999, label: 'x', createdAt: NOW, approvedBy: 'dad' }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, `fourElements/awards/${kid}/moneyLedger/fake`, { id: 'fake', kind: 'gift', cents: 99999, label: 'x', createdAt: NOW }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, 'fourElements/shared/choreCatalog/fake', { id: 'fake' }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, 'fourElements/shared/rewardCatalog/fake', { id: 'fake' }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, 'fourElements/shared/teamGoal', { targetPoints: 1 }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, 'fourElements/shared/calendar/ev1', { id: 'ev1' }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, `fourElements/directory/${kidUid}`, { kidId: 'dad', role: 'parent' }, kidUid, writeOpts()).allowed, false);
  });

  check(`${kid} DENIED self-approving request or editing another kid request`, () => {
    const req = { id: 'rq1', kidId: kid, kind: 'chore', catalogId: 'ch_dish', title: 'Dishes', note: '', suggestedPoints: 25, costPoints: 0, cents: 200, status: 'approved', declineReason: '', createdAt: NOW, updatedAt: NOW };
    assert.equal(Rules.canWrite(db, `fourElements/requests/${kid}/rq1`, req, kidUid, writeOpts()).allowed, false);
    const pendingReq = Object.assign({}, req, { status: 'pending' });
    assert.equal(Rules.canWrite(db, `fourElements/requests/${kid}/rq1`, pendingReq, kidUid, writeOpts()).allowed, true);
    assert.equal(Rules.canWrite(db, `fourElements/requests/${other}/rq2`, Object.assign({}, pendingReq, { id: 'rq2', kidId: other }), kidUid, writeOpts()).allowed, false);
  });

  check(`${kid} DENIED unlocking real reward directly; ALLOWED active in_app reward`, () => {
    assert.equal(Rules.canWrite(db, `fourElements/kids/${kidUid}/inAppUnlocks/rw_movie`, { itemId: 'rw_movie', unlockedAt: NOW }, kidUid, writeOpts()).allowed, false);
    assert.equal(Rules.canWrite(db, `fourElements/kids/${kidUid}/inAppUnlocks/rw_aurora`, { itemId: 'rw_aurora', unlockedAt: NOW }, kidUid, writeOpts()).allowed, true);
  });
}

check('Bella can create valid shopping item and toggle all goal without changing text', () => {
  const shopItem = { id: 'sh_new', text: 'Blueberries', got: false, category: 'groceries', addedBy: 'bella', updatedAt: NOW };
  assert.equal(Rules.canWrite(db, 'fourElements/shared/shopping/sh_new', shopItem, UID.bella, writeOpts()).allowed, true);

  const g = db.fourElements.shared.goals.g_backpack;
  assert.equal(Rules.canWrite(db, 'fourElements/shared/goals/g_backpack', Object.assign({}, g, { done: true, doneAt: NOW, updatedAt: NOW }), UID.bella, writeOpts()).allowed, true);
  assert.equal(Rules.canWrite(db, 'fourElements/shared/goals/g_backpack', Object.assign({}, g, { text: 'Changed!' }), UID.bella, writeOpts()).allowed, false);
  assert.equal(Rules.canWrite(db, 'fourElements/shared/goals/g_backpack', null, UID.bella, writeOpts()).allowed, false);
  assert.equal(Rules.canWrite(db, 'fourElements/shared/goals/g_sketch', Object.assign({}, db.fourElements.shared.goals.g_sketch, { done: false }), UID.bella, writeOpts()).allowed, false);
});

check('Daily check-in & puzzle block inflated points, missing guard, double claim, and <12h cooldown', () => {
  const ciPath = `fourElements/publicActivity/bella/checkIns/${TODAY}`;
  const gPath = 'fourElements/publicActivity/bella/checkInGuard';
  const goodCompanion = {
    [ciPath]: { points: 10, createdAt: NOW },
    [gPath]: { lastDate: TODAY, lastAt: NOW }
  };
  assert.equal(Rules.canWrite(db, ciPath, { points: 10, createdAt: NOW }, UID.bella, writeOpts({ companion: goodCompanion })).allowed, true);
  assert.equal(Rules.canWrite(db, gPath, { lastDate: TODAY, lastAt: NOW }, UID.bella, writeOpts({ companion: goodCompanion })).allowed, true);

  // Inflated points
  const badPts = { [ciPath]: { points: 999, createdAt: NOW }, [gPath]: { lastDate: TODAY, lastAt: NOW } };
  assert.equal(Rules.canWrite(db, ciPath, { points: 999, createdAt: NOW }, UID.bella, writeOpts({ companion: badPts })).allowed, false);

  // Missing guard
  assert.equal(Rules.canWrite(db, ciPath, { points: 10, createdAt: NOW }, UID.bella, writeOpts({ companion: {} })).allowed, false);

  // Duplicate yesterday
  assert.equal(Rules.canWrite(db, `fourElements/publicActivity/bella/checkIns/${YEST}`, { points: 10, createdAt: NOW }, UID.bella, writeOpts({ companion: goodCompanion })).allowed, false);

  // Cooldown (<12h after yesterday's guard timestamp)
  const soonOpts = writeOpts({ now: db.fourElements.publicActivity.bella.checkInGuard.lastAt + 3600000, companion: goodCompanion });
  assert.equal(Rules.canWrite(db, ciPath, { points: 10, createdAt: soonOpts.now }, UID.bella, soonOpts).allowed, false);

  // Daily puzzle
  const pzPath = `fourElements/publicActivity/bella/dailyPuzzles/${TODAY}`;
  const pgPath = 'fourElements/publicActivity/bella/puzzleGuard';
  const pzCompanion = { [pzPath]: { points: 15, createdAt: NOW }, [pgPath]: { lastDate: TODAY, lastAt: NOW } };
  assert.equal(Rules.canWrite(db, pzPath, { points: 15, createdAt: NOW }, UID.bella, writeOpts({ companion: pzCompanion })).allowed, true);
  assert.equal(Rules.canWrite(db, pzPath, { points: 50, createdAt: NOW }, UID.bella, writeOpts({ companion: { [pzPath]: { points: 50, createdAt: NOW }, [pgPath]: { lastDate: TODAY, lastAt: NOW } } })).allowed, false);
});

check('Pending request cannot be flipped to approved by owning kid, and Dad CAN approve/read parentPrivate/s2g', () => {
  const existing = db.fourElements.requests.abby.req_sample_abby;
  assert.equal(Rules.canWrite(db, 'fourElements/requests/abby/req_sample_abby', Object.assign({}, existing, { status: 'approved' }), UID.abby, writeOpts()).allowed, false);
  // Can undo pending request
  assert.equal(Rules.canWrite(db, 'fourElements/requests/abby/req_sample_abby', null, UID.abby, writeOpts()).allowed, true);
  // Dad allowed everywhere authorized
  assert.equal(Rules.canRead(db, 'fourElements/parentPrivate', UID.dad, UID).allowed, true);
  assert.equal(Rules.canRead(db, 'planners/the-grind-scattabrain-2026', UID.dad, UID).allowed, true);
  assert.equal(Rules.canWrite(db, 'fourElements/requests/abby/req_sample_abby', Object.assign({}, existing, { status: 'approved' }), UID.dad, writeOpts()).allowed, true);
  assert.equal(Rules.canWrite(db, 'fourElements/publicActivity/abby/approvedPoints/pt_new', { id: 'pt_new', kind: 'grade', points: 35, label: 'Quiz', createdAt: NOW, approvedBy: 'dad' }, UID.dad, writeOpts()).allowed, true);
});

console.log(`security-rules.test.cjs: ${passed} passed, 0 failed`);
