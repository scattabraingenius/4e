/* Pure authorization model mirroring database.rules.json.
   Enforced in demo mode AND tested directly against security requirements.
   Never replaces real Firebase server-side rules — mirrors them faithfully. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourERulesModel = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const TWELVE_HOURS_MS = 43200000;
  const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

  function getAt(obj, parts) {
    let cur = obj;
    for (const p of parts) {
      if (cur == null || typeof cur !== 'object') return undefined;
      cur = cur[p];
    }
    return cur;
  }

  function splitPath(path) {
    return String(path || '').split('/').filter(Boolean);
  }

  function makeAuth(db, uid, uidMap) {
    if (!uid) return { uid: null, role: 'anon', kidId: null, isDad: false, isHousehold: false, isKid: false };
    const map = uidMap || {
      dad: 'demo-uid-dad',
      bella: 'demo-uid-bella',
      abby: 'demo-uid-abby',
      ariel: 'demo-uid-ariel'
    };
    const isDad = uid === map.dad;
    const isKid = uid === map.bella || uid === map.abby || uid === map.ariel;
    const isHousehold = isDad || isKid;
    const dir = getAt(db, ['fourElements', 'directory', uid]);
    const kidId = dir ? dir.kidId : null;
    return { uid, role: isDad ? 'parent' : (isKid ? 'kid' : 'outsider'), kidId, isDad, isHousehold, isKid };
  }

  function deny(reason) {
    return { allowed: false, code: 'PERMISSION_DENIED', reason };
  }

  function allow() {
    return { allowed: true };
  }

  function canRead(db, path, uid, uidMap) {
    const a = makeAuth(db, uid, uidMap);
    if (!a.uid) return deny('Not signed in');
    const parts = splitPath(path);
    if (!parts.length) return deny('Root read denied');

    if (parts[0] === 'planners') {
      if (parts[1] === 'the-grind-scattabrain-2026') {
        return a.isDad ? allow() : deny('S2G is Dad-only');
      }
      if (parts[1] === 'ccafc-home') {
        return a.isHousehold ? allow() : deny('MM pilot is household-only');
      }
      return deny('Planner path denied');
    }

    if (parts[0] !== 'fourElements') return deny('Default deny');

    const seg1 = parts[1];
    if (seg1 === 'parentPrivate') return a.isDad ? allow() : deny('parentPrivate is Dad-only');
    if (seg1 === 'directory') return a.isHousehold ? allow() : deny('Household only');
    if (seg1 === 'shared') return a.isHousehold ? allow() : deny('Household only');
    if (seg1 === 'publicActivity') return a.isHousehold ? allow() : deny('Household only');

    if (seg1 === 'awards') {
      const targetKid = parts[2];
      const sub = parts[3];
      if (sub === 'moneyLedger' && (a.isDad || (a.isKid && a.kidId === targetKid))) return allow();
      return deny('Only Dad or owning kid may read moneyLedger');
    }

    if (seg1 === 'requests') {
      const targetKid = parts[2];
      if (targetKid && (a.isDad || (a.isKid && a.kidId === targetKid))) return allow();
      return deny('Only Dad or owning kid may read requests');
    }

    if (seg1 === 'kids') {
      const targetUid = parts[2];
      const sub = parts[3];
      if ((sub === 'inAppUnlocks' || sub === 'prefs') && (a.isDad || (a.isKid && a.uid === targetUid))) return allow();
      return deny('Only Dad or owning kid may read kid node');
    }

    return deny('Default deny');
  }

  function validShopping(id, v) {
    if (v === null || v === undefined) return true;
    const allowed = ['id', 'text', 'got', 'category', 'addedBy', 'updatedAt'];
    if (typeof v !== 'object' || Object.keys(v).some(k => !allowed.includes(k))) return false;
    return v.id === id &&
      typeof v.text === 'string' && v.text.length >= 1 && v.text.length <= 120 &&
      typeof v.got === 'boolean' &&
      /^(groceries|home|kids|other)$/.test(v.category) &&
      /^(dad|bella|abby|ariel)$/.test(v.addedBy) &&
      typeof v.updatedAt === 'number';
  }

  function validGoal(id, v) {
    if (v === null || v === undefined) return true;
    const allowed = ['id', 'text', 'date', 'ownerKidId', 'done', 'doneAt', 'createdBy', 'updatedAt'];
    if (typeof v !== 'object' || Object.keys(v).some(k => !allowed.includes(k))) return false;
    return v.id === id &&
      typeof v.text === 'string' && v.text.length >= 1 && v.text.length <= 160 &&
      YMD_RE.test(v.date) &&
      /^(all|dad|bella|abby|ariel)$/.test(v.ownerKidId) &&
      typeof v.done === 'boolean' &&
      typeof v.doneAt === 'number' && v.doneAt >= 0 &&
      /^(dad|bella|abby|ariel)$/.test(v.createdBy) &&
      typeof v.updatedAt === 'number';
  }

  function validRequest(kidId, reqId, v) {
    if (v === null || v === undefined) return true;
    const allowed = ['id', 'kidId', 'kind', 'catalogId', 'title', 'note', 'suggestedPoints', 'costPoints', 'cents', 'status', 'declineReason', 'createdAt', 'updatedAt'];
    if (typeof v !== 'object' || Object.keys(v).some(k => !allowed.includes(k))) return false;
    return v.id === reqId &&
      v.kidId === kidId &&
      /^(bella|abby|ariel)$/.test(v.kidId) &&
      /^(chore|grade|helping|real_reward)$/.test(v.kind) &&
      typeof v.title === 'string' && v.title.length >= 1 && v.title.length <= 120 &&
      /^(pending|approved|declined)$/.test(v.status) &&
      typeof v.createdAt === 'number' &&
      typeof v.updatedAt === 'number';
  }

  function canWrite(db, path, newValue, uid, opts) {
    const options = opts || {};
    const now = Number.isFinite(options.now) ? options.now : Date.now();
    const a = makeAuth(db, uid, options.uidMap);
    const companion = options.companion || {}; // for atomic paired updates (e.g. checkIn + checkInGuard)
    if (!a.uid) return deny('Not signed in');
    const parts = splitPath(path);
    if (!parts.length) return deny('Root write denied');

    if (parts[0] === 'planners') {
      if (parts[1] === 'the-grind-scattabrain-2026') {
        return a.isDad ? allow() : deny('S2G is Dad-only');
      }
      if (parts[1] === 'ccafc-home') {
        return a.isHousehold ? allow() : deny('MM pilot is household-only');
      }
      return deny('Planner path denied');
    }

    if (parts[0] !== 'fourElements') return deny('Default deny');

    const seg1 = parts[1];
    if (seg1 === 'parentPrivate') return a.isDad ? allow() : deny('parentPrivate is Dad-only');
    if (seg1 === 'directory') return a.isDad ? allow() : deny('directory is Dad-only');

    if (seg1 === 'shared') {
      const col = parts[2];
      if (col === 'shopping' && parts[3]) {
        if (!a.isHousehold) return deny('Household only');
        return validShopping(parts[3], newValue) ? allow() : deny('Invalid shopping item');
      }
      if (col === 'goals' && parts[3]) {
        if (!validGoal(parts[3], newValue)) return deny('Invalid goal');
        if (a.isDad) return allow();
        if (!a.isKid) return deny('Unauthorized');
        const oldVal = getAt(db, parts);
        if (!oldVal && newValue && newValue.ownerKidId === a.kidId) return allow();
        if (oldVal && newValue && oldVal.ownerKidId === a.kidId && newValue.ownerKidId === a.kidId) return allow();
        if (oldVal && !newValue && oldVal.ownerKidId === a.kidId) return allow();
        if (oldVal && newValue && oldVal.ownerKidId === 'all' && newValue.ownerKidId === 'all' &&
            newValue.id === oldVal.id && newValue.text === oldVal.text &&
            newValue.date === oldVal.date && newValue.createdBy === oldVal.createdBy) {
          return allow();
        }
        return deny('Kids can edit only own goals or toggle done on all goals');
      }
      if (col === 'daySettings' || col === 'calendar' || col === 'choreCatalog' || col === 'rewardCatalog' || col === 'teamGoal') {
        return a.isDad ? allow() : deny(col + ' is Dad-only');
      }
      return deny('Shared path denied');
    }

    if (seg1 === 'publicActivity') {
      const kidId = parts[2];
      const kind = parts[3];
      if (kind === 'approvedPoints') return a.isDad ? allow() : deny('approvedPoints is Dad-only');

      if (kind === 'checkIns' && parts[4]) {
        if (a.isDad) return allow();
        const dateKey = parts[4];
        if (!a.isKid || a.kidId !== kidId) return deny('Cannot check in for another user');
        const oldEntry = getAt(db, parts);
        const oldGuard = getAt(db, ['fourElements', 'publicActivity', kidId, 'checkInGuard']);
        const nextGuard = companion[`fourElements/publicActivity/${kidId}/checkInGuard`];
        if (oldEntry) return deny('Already checked in for this date');
        if (!YMD_RE.test(dateKey)) return deny('Invalid date key');
        if (!newValue || newValue.points !== 10 || newValue.createdAt !== now) return deny('Check-in must award exact 10 pts at server now');
        if (Object.keys(newValue).some(k => k !== 'points' && k !== 'createdAt')) return deny('Unexpected check-in field');
        if (!nextGuard || nextGuard.lastDate !== dateKey || nextGuard.lastAt !== now) return deny('Must pair atomically with checkInGuard');
        if (oldGuard && (!(dateKey > oldGuard.lastDate) || (now - oldGuard.lastAt < TWELVE_HOURS_MS))) {
          return deny('Check-in cooldown active or date not strictly increasing');
        }
        return allow();
      }

      if (kind === 'dailyPuzzles' && parts[4]) {
        if (a.isDad) return allow();
        const dateKey = parts[4];
        if (!a.isKid || a.kidId !== kidId) return deny('Cannot claim puzzle for another user');
        const oldEntry = getAt(db, parts);
        const oldGuard = getAt(db, ['fourElements', 'publicActivity', kidId, 'puzzleGuard']);
        const nextGuard = companion[`fourElements/publicActivity/${kidId}/puzzleGuard`];
        if (oldEntry) return deny('Puzzle bonus already claimed for this date');
        if (!YMD_RE.test(dateKey)) return deny('Invalid date key');
        if (!newValue || newValue.points !== 15 || newValue.createdAt !== now) return deny('Puzzle must award exact 15 pts at server now');
        if (Object.keys(newValue).some(k => k !== 'points' && k !== 'createdAt')) return deny('Unexpected puzzle field');
        if (!nextGuard || nextGuard.lastDate !== dateKey || nextGuard.lastAt !== now) return deny('Must pair atomically with puzzleGuard');
        if (oldGuard && (!(dateKey > oldGuard.lastDate) || (now - oldGuard.lastAt < TWELVE_HOURS_MS))) {
          return deny('Puzzle cooldown active or date not strictly increasing');
        }
        return allow();
      }

      if (kind === 'checkInGuard' || kind === 'puzzleGuard') {
        if (a.isDad) return allow();
        if (!a.isKid || a.kidId !== kidId) return deny('Cannot update guard for another user');
        const oldGuard = getAt(db, parts);
        if (!newValue || !YMD_RE.test(newValue.lastDate) || newValue.lastAt !== now) return deny('Invalid guard update');
        if (oldGuard && (!(newValue.lastDate > oldGuard.lastDate) || (now - oldGuard.lastAt < TWELVE_HOURS_MS))) {
          return deny('Guard cooldown active or date not strictly increasing');
        }
        const entryBucket = kind === 'checkInGuard' ? 'checkIns' : 'dailyPuzzles';
        const exactPts = kind === 'checkInGuard' ? 10 : 15;
        const paired = companion[`fourElements/publicActivity/${kidId}/${entryBucket}/${newValue.lastDate}`];
        if (!paired || paired.points !== exactPts) return deny('Guard must pair with matching daily entry');
        return allow();
      }

      return deny('publicActivity path denied');
    }

    if (seg1 === 'awards') {
      return a.isDad ? allow() : deny('moneyLedger is Dad-only write');
    }

    if (seg1 === 'requests') {
      const kidId = parts[2];
      const reqId = parts[3];
      if (!kidId || !reqId) return deny('Request path invalid');
      if (!validRequest(kidId, reqId, newValue)) return deny('Invalid request payload');
      if (a.isDad) return allow();
      if (!a.isKid || a.kidId !== kidId) return deny('Cannot write requests for another kid');
      const oldVal = getAt(db, parts);
      if (!oldVal && newValue && newValue.status === 'pending' && newValue.kidId === kidId) return allow();
      if (oldVal && !newValue && oldVal.status === 'pending') return allow();
      return deny('Kids can only create or undo pending requests; approval is Dad-only');
    }

    if (seg1 === 'kids') {
      const targetUid = parts[2];
      const sub = parts[3];
      if (sub === 'inAppUnlocks' && parts[4]) {
        if (a.isDad) return allow();
        if (!a.isKid || a.uid !== targetUid) return deny('Cannot unlock for another user');
        const oldVal = getAt(db, parts);
        if (oldVal) return deny('Already unlocked');
        if (!newValue || newValue.itemId !== parts[4] || typeof newValue.unlockedAt !== 'number') return deny('Invalid unlock payload');
        const cat = getAt(db, ['fourElements', 'shared', 'rewardCatalog', parts[4]]);
        if (!cat || cat.kind !== 'in_app' || cat.active !== true) {
          return deny('Only active in_app rewards may be unlocked directly; real rewards require Dad approval');
        }
        return allow();
      }
      if (sub === 'prefs') {
        return (a.isDad || (a.isKid && a.uid === targetUid)) ? allow() : deny('Prefs belong to owning kid');
      }
    }

    return deny('Default deny');
  }

  return { makeAuth, canRead, canWrite, TWELVE_HOURS_MS };
});
