'use strict';
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const root = path.resolve(__dirname, '..');
  const raw = fs.readFileSync(path.join(root, 'database.rules.json'), 'utf8')
    .replaceAll('__DAD_UID__', 'uid-dad')
    .replaceAll('__BELLA_UID__', 'uid-bella')
    .replaceAll('__ABBY_UID__', 'uid-abby')
    .replaceAll('__ARIEL_UID__', 'uid-ariel');

  const env = await initializeTestEnvironment({
    projectId: 'demo-4e-test',
    database: { rules: raw }
  });

  try {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.database();
      await db.ref('planners/the-grind-scattabrain-2026').set({ secret: 'dad-only' });
      await db.ref('fourElements/directory').set({
        'uid-dad': { kidId: 'dad', role: 'parent', name: 'Daddy', ageBand: 'adult', color: '#38bdf8', element: 'thunder' },
        'uid-bella': { kidId: 'bella', role: 'kid', name: 'Bella', ageBand: 'teen', color: '#f43f97', element: 'fire' },
        'uid-abby': { kidId: 'abby', role: 'kid', name: 'Abby', ageBand: 'tween', color: '#a855f7', element: 'water' },
        'uid-ariel': { kidId: 'ariel', role: 'kid', name: 'Ariel', ageBand: 'young', color: '#fbbf24', element: 'star' }
      });
      await db.ref('fourElements/parentPrivate').set({ custodyNote: 'private' });
      await db.ref('fourElements/shared/rewardCatalog').set({
        rw_aurora: { id: 'rw_aurora', title: 'Aurora Ring', icon: '💫', kind: 'in_app', costPoints: 20, active: true },
        rw_movie: { id: 'rw_movie', title: 'Movie', icon: '🎬', kind: 'real', costPoints: 60, active: true }
      });
      await db.ref('fourElements/awards/abby/moneyLedger/m1').set({ id: 'm1', kind: 'carryover', cents: 1400, label: 'Init', createdAt: 1 });
      await db.ref('fourElements/requests/bella/rq_old').set({ id: 'rq_old', kidId: 'bella', kind: 'chore', title: 'Dishes', status: 'pending', createdAt: 1, updatedAt: 1 });
    });

    const anon = env.unauthenticatedContext().database();
    const bella = env.authenticatedContext('uid-bella').database();
    const dad = env.authenticatedContext('uid-dad').database();

    await assertFails(anon.ref('fourElements/shared/shopping').once('value'));
    await assertFails(bella.ref('planners/the-grind-scattabrain-2026').once('value'));
    await assertFails(bella.ref('fourElements/parentPrivate').once('value'));
    await assertFails(bella.ref('fourElements/awards/abby/moneyLedger').once('value'));
    await assertFails(bella.ref('fourElements/publicActivity/bella/approvedPoints/p1').set({ id: 'p1', kind: 'bonus', points: 500, label: 'hack', createdAt: 1, approvedBy: 'dad' }));
    await assertFails(bella.ref('fourElements/requests/bella/rq_old').update({ status: 'approved' }));
    await assertFails(bella.ref('fourElements/kids/uid-bella/inAppUnlocks/rw_movie').set({ itemId: 'rw_movie', unlockedAt: 1 }));
    await assertSucceeds(bella.ref('fourElements/kids/uid-bella/inAppUnlocks/rw_aurora').set({ itemId: 'rw_aurora', unlockedAt: 1 }));
    await assertSucceeds(bella.ref('fourElements/shared/shopping/s1').set({ id: 's1', text: 'Milk', got: false, category: 'groceries', addedBy: 'bella', updatedAt: 1 }));

    // Atomic daily check-in (+10 exact) and daily puzzle (+15 exact) using server timestamp
    const nowTs = { '.sv': 'timestamp' };
    await assertSucceeds(bella.ref().update({
      'fourElements/publicActivity/bella/checkIns/2026-12-23': { points: 10, createdAt: nowTs },
      'fourElements/publicActivity/bella/checkInGuard': { lastDate: '2026-12-23', lastAt: nowTs }
    }));
    await assertFails(bella.ref().update({
      'fourElements/publicActivity/bella/checkIns/2026-12-23': { points: 10, createdAt: nowTs },
      'fourElements/publicActivity/bella/checkInGuard': { lastDate: '2026-12-23', lastAt: nowTs }
    }));
    await assertFails(bella.ref().update({
      'fourElements/publicActivity/bella/checkIns/2026-12-24': { points: 999, createdAt: nowTs },
      'fourElements/publicActivity/bella/checkInGuard': { lastDate: '2026-12-24', lastAt: nowTs }
    }));
    await assertSucceeds(bella.ref().update({
      'fourElements/publicActivity/bella/dailyPuzzles/2026-12-23': { points: 15, createdAt: nowTs },
      'fourElements/publicActivity/bella/puzzleGuard': { lastDate: '2026-12-23', lastAt: nowTs }
    }));
    await assertFails(bella.ref().update({
      'fourElements/publicActivity/bella/dailyPuzzles/2026-12-24': { points: 50, createdAt: nowTs },
      'fourElements/publicActivity/bella/puzzleGuard': { lastDate: '2026-12-24', lastAt: nowTs }
    }));

    // Goals: kid creates own, toggles all goal without editing text, cannot delete all goal
    await env.withSecurityRulesDisabled(async ctx => {
      await ctx.database().ref('fourElements/shared/goals/g_all').set({ id: 'g_all', text: 'Pack bags', date: '2026-12-23', ownerKidId: 'all', done: false, doneAt: 0, createdBy: 'dad', updatedAt: 1 });
    });
    await assertSucceeds(bella.ref('fourElements/shared/goals/g_all').update({ done: true, doneAt: 2, updatedAt: 2 }));
    await assertFails(bella.ref('fourElements/shared/goals/g_all').update({ text: 'Hacked' }));
    await assertFails(bella.ref('fourElements/shared/goals/g_all').remove());
    await assertSucceeds(bella.ref('fourElements/shared/goals/g_b1').set({ id: 'g_b1', text: 'Read', date: '2026-12-23', ownerKidId: 'bella', done: false, doneAt: 0, createdBy: 'bella', updatedAt: 1 }));

    await assertSucceeds(dad.ref('planners/the-grind-scattabrain-2026').once('value'));
    await assertSucceeds(dad.ref('fourElements/parentPrivate').once('value'));
    await assertSucceeds(dad.ref('fourElements/requests/bella/rq_old').update({ status: 'approved' }));
    await assertSucceeds(dad.ref('fourElements/publicActivity/bella/approvedPoints/ap1').set({ id: 'ap1', kind: 'chore', points: 25, label: 'Dishes', createdAt: 2, approvedBy: 'dad' }));

    console.log('security-rules-emulator.test.cjs: ALL 21 live Firebase RTDB Emulator checks passed!');
  } finally {
    await env.cleanup();
  }
})().catch(e => { console.error(e); process.exit(1); });
