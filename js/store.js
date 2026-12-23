/* Unified state store for 4Elements (Demo mode via localStorage + Live mode via Firebase RTDB).
   Every demo-mode read/write passes through FourERulesModel so kid/parent boundaries hold even locally. */
(function (root, factory) {
  const api = factory(root.FourEConfig, root.FourERulesModel);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourEStore = api;
})(typeof window === 'object' ? window : globalThis, function (Cfg, Rules) {
  'use strict';

  const STORAGE_KEY = 'fourE.demo.v1';
  const LIVE_PARAM = typeof location !== 'undefined' && new URLSearchParams(location.search).get('live') === '1';

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function getPath(obj, path) {
    return String(path || '').split('/').filter(Boolean).reduce((cur, k) => (cur && typeof cur === 'object' ? cur[k] : undefined), obj);
  }

  function setPath(obj, path, value) {
    const parts = String(path || '').split('/').filter(Boolean);
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    const last = parts[parts.length - 1];
    if (value === null || value === undefined) delete cur[last];
    else cur[last] = value;
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.fourElements && parsed.fourElements.shared && parsed.fourElements.directory) {
          return parsed;
        }
      }
    } catch { /* ignore corrupted storage and fall back to fresh sample */ }
    return Cfg.createSampleState();
  }

  function saveDemoDb(db) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch { /* ignore quota/private-mode */ }
  }

  function createAudioPlayer() {
    let ctx = null;
    return function playChime(kind, enabled) {
      if (enabled === false) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = ctx || new AC();
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        const notes = kind === 'celebrate' ? [523.25, 659.25, 783.99, 1046.5]
          : kind === 'approve' ? [587.33, 880]
            : [659.25, 987.77];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.065);
          gain.gain.setValueAtTime(0.001, now + idx * 0.065);
          gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.065 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.24);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.065);
          osc.stop(now + idx * 0.065 + 0.25);
        });
      } catch { /* audio optional */ }
    };
  }

  function computeStreak(checkInsMap, todayStr) {
    const map = checkInsMap || {};
    let streak = 0;
    const base = new Date(todayStr + 'T12:00:00');
    // If not checked in today yet, count streak ending yesterday so they don't feel reset mid-day
    const startOffset = map[todayStr] ? 0 : 1;
    for (let i = startOffset; i < 365; i++) {
      const d = new Date(base);
      d.setDate(d.getDate() - i);
      const p = n => String(n).padStart(2, '0');
      const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      if (map[key]) streak += 1;
      else break;
    }
    return streak;
  }

  function sumPoints(activityNode) {
    if (!activityNode) return 0;
    const checkPts = Object.values(activityNode.checkIns || {}).reduce((s, x) => s + (Number(x.points) || 0), 0);
    const puzzlePts = Object.values(activityNode.dailyPuzzles || {}).reduce((s, x) => s + (Number(x.points) || 0), 0);
    const approvedPts = Object.values(activityNode.approvedPoints || {}).reduce((s, x) => s + (Number(x.points) || 0), 0);
    return checkPts + puzzlePts + approvedPts;
  }

  function sumCents(ledgerMap) {
    return Object.values(ledgerMap || {}).reduce((s, x) => s + (Number(x.cents) || 0), 0);
  }

  function createStore(onChange) {
    const mode = LIVE_PARAM ? 'live' : 'demo';
    const playChime = createAudioPlayer();
    let db = mode === 'demo' ? loadDemoDb() : null;
    let activeUid = mode === 'demo' ? Cfg.DEMO_UIDS.bella : null;
    let liveReady = false;
    let liveStatus = mode === 'live' ? 'Sign in with your Google account to open your profile.' : '';
    let liveAuth = null;
    let liveRtdb = null;
    let liveListeners = [];
    let liveState = { directory: {}, shared: {}, publicActivity: {}, awards: {}, requests: {}, kids: {}, parentPrivate: null };

    function emit() {
      if (typeof onChange === 'function') onChange(getSnapshot());
    }

    function currentDirectory() {
      return mode === 'demo' ? (db.fourElements.directory || {}) : (liveState.directory || {});
    }

    function currentProfile() {
      if (!activeUid) return null;
      const d = currentDirectory()[activeUid];
      return d ? Object.assign({ uid: activeUid }, d) : null;
    }

    function assertDemoRead(path) {
      const check = Rules.canRead(db, path, activeUid, Cfg.DEMO_UIDS);
      if (!check.allowed) {
        const err = new Error(`PERMISSION_DENIED: ${check.reason}`);
        err.code = 'PERMISSION_DENIED';
        throw err;
      }
      return getPath(db, path);
    }

    function assertDemoWrite(path, val, opts) {
      const check = Rules.canWrite(db, path, val, activeUid, Object.assign({ uidMap: Cfg.DEMO_UIDS }, opts));
      if (!check.allowed) {
        const err = new Error(`PERMISSION_DENIED: ${check.reason}`);
        err.code = 'PERMISSION_DENIED';
        throw err;
      }
      setPath(db, path, val === null ? null : clone(val));
    }

    function assertDemoAtomicWrite(updates, opts) {
      const now = (opts && opts.now) || Date.now();
      for (const [p, v] of Object.entries(updates)) {
        const check = Rules.canWrite(db, p, v, activeUid, { uidMap: Cfg.DEMO_UIDS, now, companion: updates });
        if (!check.allowed) {
          const err = new Error(`PERMISSION_DENIED: ${check.reason}`);
          err.code = 'PERMISSION_DENIED';
          throw err;
        }
      }
      for (const [p, v] of Object.entries(updates)) {
        setPath(db, p, v === null ? null : clone(v));
      }
      saveDemoDb(db);
    }

    function getKidsSorted() {
      const dir = currentDirectory();
      const order = { bella: 0, abby: 1, ariel: 2 };
      return Object.entries(dir)
        .filter(([, p]) => p && p.role === 'kid')
        .map(([uid, p]) => Object.assign({ uid }, p))
        .sort((a, b) => (order[a.kidId] ?? 9) - (order[b.kidId] ?? 9));
    }

    function getSnapshot() {
      const profile = currentProfile();
      const today = Cfg.localYmd(0);
      const rootData = mode === 'demo' ? db.fourElements : liveState;
      const shared = rootData.shared || {};
      const publicAct = rootData.publicActivity || {};
      const kids = getKidsSorted();

      const leaderboard = kids.map(k => {
        const act = publicAct[k.kidId] || {};
        return {
          kidId: k.kidId,
          uid: k.uid,
          name: k.name,
          color: k.color,
          element: k.element,
          ageBand: k.ageBand,
          points: sumPoints(act),
          streak: computeStreak(act.checkIns, today),
          checkedInToday: !!(act.checkIns && act.checkIns[today]),
          puzzleDoneToday: !!(act.dailyPuzzles && act.dailyPuzzles[today])
        };
      }).sort((a, b) => b.points - a.points || b.streak - a.streak || a.name.localeCompare(b.name));

      const totalTeamPoints = leaderboard.reduce((s, r) => s + r.points, 0);

      // Enforced visibility for moneyLedger, requests, unlocks, prefs, and parentPrivate
      const isParent = !!profile && profile.role === 'parent';
      const myKidId = profile && profile.role === 'kid' ? profile.kidId : null;

      let myMoneyCents = null;
      let myMoneyLedger = [];
      let kidBalances = {};
      if (isParent) {
        for (const k of kids) {
          kidBalances[k.kidId] = sumCents(rootData.awards && rootData.awards[k.kidId] && rootData.awards[k.kidId].moneyLedger);
        }
      } else if (myKidId) {
        const ledger = (rootData.awards && rootData.awards[myKidId] && rootData.awards[myKidId].moneyLedger) || {};
        myMoneyCents = sumCents(ledger);
        myMoneyLedger = Object.values(ledger).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      }

      const visibleRequests = {};
      if (isParent) {
        for (const k of kids) {
          visibleRequests[k.kidId] = Object.values((rootData.requests && rootData.requests[k.kidId]) || {});
        }
      } else if (myKidId) {
        visibleRequests[myKidId] = Object.values((rootData.requests && rootData.requests[myKidId]) || {});
      }

      const pendingForDad = isParent
        ? Object.values(visibleRequests).flat().filter(r => r && r.status === 'pending').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
        : [];

      const myNode = (profile && rootData.kids && rootData.kids[profile.uid]) || {};
      const myUnlocks = myNode.inAppUnlocks || {};
      const myPrefs = Object.assign({ activeFrame: '', activeTheme: '', activeTitle: '', soundEnabled: true }, myNode.prefs || {});

      let parentPrivate = null;
      if (isParent) {
        parentPrivate = mode === 'demo' ? clone(db.fourElements.parentPrivate || {}) : (liveState.parentPrivate || null);
      }

      return {
        mode,
        liveReady,
        liveStatus,
        today,
        activeUid,
        profile,
        isParent,
        canSwitchProfile: mode === 'demo',
        profiles: Object.entries(currentDirectory()).map(([uid, p]) => Object.assign({ uid }, p))
          .sort((a, b) => ({ dad: 0, bella: 1, abby: 2, ariel: 3 }[a.kidId] ?? 9) - ({ dad: 0, bella: 1, abby: 2, ariel: 3 }[b.kidId] ?? 9)),
        kids,
        shopping: Object.values(shared.shopping || {}).sort((a, b) => (a.got ? 1 : 0) - (b.got ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0)),
        goals: Object.values(shared.goals || {}).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0)),
        daySettings: shared.daySettings || { dayEndTime: '21:00', updatedAt: Date.now() },
        calendar: Object.values(shared.calendar || {}).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || '')),
        choreCatalog: Object.values(shared.choreCatalog || {}).filter(c => c && c.active !== false),
        rewardCatalog: Object.values(shared.rewardCatalog || {}).filter(r => r && r.active !== false),
        teamGoal: shared.teamGoal || { id: 'tg', title: 'Family Team Goal', targetPoints: 300, rewardText: 'Movie + pizza!', period: 'This week' },
        totalTeamPoints,
        leaderboard,
        myStats: myKidId ? leaderboard.find(r => r.kidId === myKidId) || null : null,
        myMoneyCents,
        myMoneyLedger,
        kidBalances,
        visibleRequests,
        pendingForDad,
        myUnlocks,
        myPrefs,
        parentPrivate
      };
    }

    function soundOn() {
      const snap = getSnapshot();
      return snap.myPrefs.soundEnabled !== false;
    }

    // ---- Shared Actions (enforced via RulesModel in demo, Firebase rules in live) ----
    async function writeNode(path, val, opts) {
      if (mode === 'demo') {
        assertDemoWrite(path, val, opts);
        saveDemoDb(db);
        emit();
        return { ok: true };
      }
      if (!liveRtdb) throw new Error('Not connected to Firebase');
      await liveRtdb.ref(path).set(val);
      return { ok: true };
    }

    async function writeMulti(updates, opts) {
      if (mode === 'demo') {
        assertDemoAtomicWrite(updates, opts);
        emit();
        return { ok: true };
      }
      if (!liveRtdb) throw new Error('Not connected to Firebase');
      await liveRtdb.ref().update(updates);
      return { ok: true };
    }

    async function addShoppingItem(text, category) {
      const clean = String(text || '').trim().slice(0, 120);
      if (!clean) return null;
      const profile = currentProfile();
      const id = makeId('sh');
      const item = {
        id,
        text: clean,
        got: false,
        category: /^(groceries|home|kids|other)$/.test(category) ? category : 'groceries',
        addedBy: profile ? profile.kidId : 'dad',
        updatedAt: Date.now()
      };
      await writeNode(`fourElements/shared/shopping/${id}`, item);
      return item;
    }

    async function updateShoppingItem(id, patch) {
      const snap = getSnapshot();
      const cur = snap.shopping.find(s => s.id === id);
      if (!cur) return null;
      const next = Object.assign({}, cur, patch, { id, updatedAt: Date.now() });
      if (next.got && !cur.got) playChime('tick', soundOn());
      await writeNode(`fourElements/shared/shopping/${id}`, next);
      return next;
    }

    async function deleteShoppingItem(id) {
      const snap = getSnapshot();
      const prev = snap.shopping.find(s => s.id === id) || null;
      await writeNode(`fourElements/shared/shopping/${id}`, null);
      return prev;
    }

    async function restoreShoppingItem(item) {
      if (!item || !item.id) return;
      await writeNode(`fourElements/shared/shopping/${item.id}`, item);
    }

    async function clearGotShopping() {
      const snap = getSnapshot();
      const removed = snap.shopping.filter(s => s.got);
      if (!removed.length) return [];
      const updates = {};
      removed.forEach(s => { updates[`fourElements/shared/shopping/${s.id}`] = null; });
      await writeMulti(updates);
      return removed;
    }

    async function addGoal(text, ownerKidId) {
      const clean = String(text || '').trim().slice(0, 160);
      if (!clean) return null;
      const profile = currentProfile();
      if (!profile) throw new Error('Sign in first');
      const id = makeId('gl');
      const owner = profile.role === 'parent' ? (ownerKidId || 'all') : profile.kidId;
      const goal = {
        id,
        text: clean,
        date: Cfg.localYmd(0),
        ownerKidId: owner,
        done: false,
        doneAt: 0,
        createdBy: profile.kidId,
        updatedAt: Date.now()
      };
      await writeNode(`fourElements/shared/goals/${id}`, goal);
      return goal;
    }

    async function toggleGoal(id) {
      const snap = getSnapshot();
      const cur = snap.goals.find(g => g.id === id);
      if (!cur) return null;
      const nextDone = !cur.done;
      const now = Date.now();
      const next = Object.assign({}, cur, { done: nextDone, doneAt: nextDone ? now : 0, updatedAt: now });
      await writeNode(`fourElements/shared/goals/${id}`, next);
      if (nextDone) playChime('tick', soundOn());
      return { prev: cur, next };
    }

    async function editGoalText(id, text) {
      const clean = String(text || '').trim().slice(0, 160);
      if (!clean) return null;
      const snap = getSnapshot();
      const cur = snap.goals.find(g => g.id === id);
      if (!cur) return null;
      const next = Object.assign({}, cur, { text: clean, updatedAt: Date.now() });
      await writeNode(`fourElements/shared/goals/${id}`, next);
      return next;
    }

    async function deleteGoal(id) {
      const snap = getSnapshot();
      const prev = snap.goals.find(g => g.id === id) || null;
      await writeNode(`fourElements/shared/goals/${id}`, null);
      return prev;
    }

    async function restoreGoal(goal) {
      if (!goal || !goal.id) return;
      await writeNode(`fourElements/shared/goals/${goal.id}`, goal);
    }

    async function setDayEndTime(hhmm) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm || '')) return;
      await writeNode('fourElements/shared/daySettings', { dayEndTime: hhmm, updatedAt: Date.now() });
    }

    async function checkInToday() {
      const profile = currentProfile();
      if (!profile || profile.role !== 'kid') throw new Error('Kid profile required');
      const today = Cfg.localYmd(0);
      const now = mode === 'demo' ? Date.now() : firebase.database.ServerValue.TIMESTAMP;
      const updates = {
        [`fourElements/publicActivity/${profile.kidId}/checkIns/${today}`]: { points: 10, createdAt: now },
        [`fourElements/publicActivity/${profile.kidId}/checkInGuard`]: { lastDate: today, lastAt: now }
      };
      await writeMulti(updates, { now: typeof now === 'number' ? now : Date.now() });
      playChime('celebrate', soundOn());
      return { points: 10, date: today };
    }

    async function claimDailyPuzzleBonus() {
      const profile = currentProfile();
      if (!profile || profile.role !== 'kid') throw new Error('Kid profile required');
      const today = Cfg.localYmd(0);
      const now = mode === 'demo' ? Date.now() : firebase.database.ServerValue.TIMESTAMP;
      const updates = {
        [`fourElements/publicActivity/${profile.kidId}/dailyPuzzles/${today}`]: { points: 15, createdAt: now },
        [`fourElements/publicActivity/${profile.kidId}/puzzleGuard`]: { lastDate: today, lastAt: now }
      };
      await writeMulti(updates, { now: typeof now === 'number' ? now : Date.now() });
      playChime('celebrate', soundOn());
      return { points: 15, date: today };
    }

    async function submitRequest({ kind, catalogId, title, note, suggestedPoints, costPoints, cents }) {
      const profile = currentProfile();
      if (!profile || profile.role !== 'kid') throw new Error('Kid profile required');
      const id = makeId('rq');
      const now = Date.now();
      const req = {
        id,
        kidId: profile.kidId,
        kind,
        catalogId: String(catalogId || '').slice(0, 64),
        title: String(title || '').trim().slice(0, 120),
        note: String(note || '').trim().slice(0, 240),
        suggestedPoints: Math.max(0, Math.min(500, Math.round(Number(suggestedPoints) || 0))),
        costPoints: Math.max(0, Math.min(10000, Math.round(Number(costPoints) || 0))),
        cents: Math.max(0, Math.min(100000, Math.round(Number(cents) || 0))),
        status: 'pending',
        declineReason: '',
        createdAt: now,
        updatedAt: now
      };
      await writeNode(`fourElements/requests/${profile.kidId}/${id}`, req);
      playChime('tick', soundOn());
      return req;
    }

    async function undoPendingRequest(kidId, reqId) {
      await writeNode(`fourElements/requests/${kidId}/${reqId}`, null);
    }

    async function approveRequest(kidId, reqId, awardPts, awardCents) {
      const snap = getSnapshot();
      const req = (snap.visibleRequests[kidId] || []).find(r => r.id === reqId);
      if (!req || req.status !== 'pending') return;
      const now = Date.now();
      const updates = {};
      updates[`fourElements/requests/${kidId}/${reqId}`] = Object.assign({}, req, { status: 'approved', updatedAt: now });

      if (req.kind === 'real_reward') {
        const ptId = `pt_redeem_${reqId}`;
        const cost = Math.max(0, Math.round(Number(req.costPoints) || 0));
        updates[`fourElements/publicActivity/${kidId}/approvedPoints/${ptId}`] = {
          id: ptId, kind: 'real_reward_redeem', points: -cost, label: req.title, createdAt: now, approvedBy: 'dad'
        };
      } else {
        const pts = Math.max(0, Math.round(Number(awardPts != null ? awardPts : req.suggestedPoints) || 0));
        const cents = Math.max(0, Math.round(Number(awardCents != null ? awardCents : req.cents) || 0));
        const ptId = `pt_${reqId}`;
        updates[`fourElements/publicActivity/${kidId}/approvedPoints/${ptId}`] = {
          id: ptId, kind: req.kind, points: pts, label: req.title, createdAt: now, approvedBy: 'dad'
        };
        if (cents > 0) {
          const mlId = `ml_${reqId}`;
          updates[`fourElements/awards/${kidId}/moneyLedger/${mlId}`] = {
            id: mlId, kind: 'chore', cents, label: req.title, createdAt: now
          };
        }
      }
      await writeMulti(updates);
      playChime('approve', soundOn());
    }

    async function declineRequest(kidId, reqId, reason) {
      const snap = getSnapshot();
      const req = (snap.visibleRequests[kidId] || []).find(r => r.id === reqId);
      if (!req || req.status !== 'pending') return;
      const next = Object.assign({}, req, {
        status: 'declined',
        declineReason: String(reason || '').trim().slice(0, 160),
        updatedAt: Date.now()
      });
      await writeNode(`fourElements/requests/${kidId}/${reqId}`, next);
    }

    async function unlockInAppItem(itemId) {
      const profile = currentProfile();
      if (!profile || profile.role !== 'kid') throw new Error('Kid profile required');
      const payload = { itemId, unlockedAt: Date.now() };
      await writeNode(`fourElements/kids/${profile.uid}/inAppUnlocks/${itemId}`, payload);
      playChime('celebrate', soundOn());
      return payload;
    }

    async function updatePrefs(patch) {
      const profile = currentProfile();
      if (!profile) return;
      const snap = getSnapshot();
      const next = Object.assign({}, snap.myPrefs, patch);
      await writeNode(`fourElements/kids/${profile.uid}/prefs`, next);
    }

    async function addChore({ title, icon, points, cents }) {
      const clean = String(title || '').trim().slice(0, 80);
      if (!clean) return null;
      const id = makeId('ch');
      const chore = {
        id,
        title: clean,
        icon: String(icon || '✨').slice(0, 12),
        points: Math.max(0, Math.min(500, Math.round(Number(points) || 20))),
        cents: Math.max(0, Math.min(100000, Math.round(Number(cents) || 0))),
        active: true
      };
      await writeNode(`fourElements/shared/choreCatalog/${id}`, chore);
      return chore;
    }

    async function updateTeamGoal({ title, targetPoints, rewardText }) {
      const snap = getSnapshot();
      const cur = snap.teamGoal || {};
      const next = {
        id: cur.id || 'tg_family',
        title: String(title || cur.title || 'Family Team Goal').trim().slice(0, 100),
        targetPoints: Math.max(10, Math.min(100000, Math.round(Number(targetPoints) || 300))),
        rewardText: String(rewardText || cur.rewardText || 'Celebration night!').trim().slice(0, 120),
        period: cur.period || 'This week',
        updatedAt: Date.now()
      };
      await writeNode('fourElements/shared/teamGoal', next);
      return next;
    }

    // ---- Demo helpers & explicit security probe hooks for automated verification ----
    function switchDemoProfile(uid) {
      if (mode !== 'demo') return;
      if (db.fourElements.directory[uid]) {
        activeUid = uid;
        emit();
      }
    }

    function resetDemoData() {
      if (mode !== 'demo') return;
      db = Cfg.createSampleState();
      saveDemoDb(db);
      emit();
    }

    function testReadPath(path) {
      if (mode === 'demo') return assertDemoRead(path);
      throw new Error('Use live Firebase SDK directly in live mode');
    }

    function testWritePath(path, val) {
      if (mode === 'demo') return assertDemoWrite(path, val);
      throw new Error('Use live Firebase SDK directly in live mode');
    }

    // ---- Live Firebase RTDB adapter (lazy loaded ONLY on ?live=1) ----
    function loadScript(src) {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = resolve;
        s.onerror = () => reject(new Error('Could not load ' + src));
        document.head.appendChild(s);
      });
    }

    function detachLive() {
      liveListeners.forEach(ref => { try { ref.off(); } catch { /* ignore */ } });
      liveListeners = [];
      liveState = { directory: {}, shared: {}, publicActivity: {}, awards: {}, requests: {}, kids: {}, parentPrivate: null };
    }

    function bindLiveRef(path, assignFn) {
      const ref = liveRtdb.ref(path);
      ref.on('value', snap => { assignFn(snap.val()); emit(); }, () => { assignFn(null); emit(); });
      liveListeners.push(ref);
    }

    async function initLive() {
      try {
        const base = 'https://www.gstatic.com/firebasejs/9.23.0/';
        if (!(window.firebase && window.firebase.database && window.firebase.auth)) {
          for (const f of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-database-compat.js']) {
            await loadScript(base + f);
          }
        }
        if (!firebase.apps.length) firebase.initializeApp(Cfg.FIREBASE_CONFIG);
        liveAuth = firebase.auth();
        liveRtdb = firebase.database();
        await liveAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
        liveReady = true;
        liveAuth.getRedirectResult().catch(() => {});
        liveAuth.onAuthStateChanged(async user => {
          detachLive();
          if (!user) {
            activeUid = null;
            liveStatus = 'Sign in with your Google account to open your profile.';
            emit();
            return;
          }
          activeUid = user.uid;
          try {
            const dirSnap = await liveRtdb.ref('fourElements/directory').once('value');
            liveState.directory = dirSnap.val() || {};
            const me = liveState.directory[user.uid];
            if (!me) {
              liveStatus = `Signed in, but this account is not yet listed in fourElements/directory (UID: ${user.uid}).`;
              emit();
              return;
            }
            liveStatus = '';
            bindLiveRef('fourElements/shared', v => { liveState.shared = v || {}; });
            bindLiveRef('fourElements/publicActivity', v => { liveState.publicActivity = v || {}; });
            bindLiveRef(`fourElements/kids/${user.uid}`, v => { liveState.kids[user.uid] = v || {}; });
            if (me.role === 'parent') {
              bindLiveRef('fourElements/parentPrivate', v => { liveState.parentPrivate = v || null; });
              bindLiveRef('fourElements/awards', v => { liveState.awards = v || {}; });
              bindLiveRef('fourElements/requests', v => { liveState.requests = v || {}; });
            } else {
              bindLiveRef(`fourElements/awards/${me.kidId}/moneyLedger`, v => {
                liveState.awards[me.kidId] = { moneyLedger: v || {} };
              });
              bindLiveRef(`fourElements/requests/${me.kidId}`, v => {
                liveState.requests[me.kidId] = v || {};
              });
            }
            emit();
          } catch {
            liveStatus = 'Permission denied or offline. Check Firebase rules for this account.';
            emit();
          }
        });
        emit();
      } catch {
        liveReady = false;
        liveStatus = 'Firebase could not be reached. Open without ?live=1 to try demo mode.';
        emit();
      }
    }

    function signInGoogle() {
      if (!liveAuth) return;
      const provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      // Open popup synchronously so mobile browsers preserve user gesture
      liveAuth.signInWithPopup(provider).catch(err => {
        const code = (err && err.code) || '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          liveAuth.signInWithRedirect(provider).catch(() => {});
        }
      });
    }

    function signOutGoogle() {
      if (liveAuth) liveAuth.signOut().catch(() => {});
    }

    if (mode === 'live') initLive();

    return {
      mode,
      getSnapshot,
      switchDemoProfile,
      resetDemoData,
      signInGoogle,
      signOutGoogle,
      addShoppingItem,
      updateShoppingItem,
      deleteShoppingItem,
      restoreShoppingItem,
      clearGotShopping,
      addGoal,
      toggleGoal,
      editGoalText,
      deleteGoal,
      restoreGoal,
      setDayEndTime,
      checkInToday,
      claimDailyPuzzleBonus,
      submitRequest,
      undoPendingRequest,
      approveRequest,
      declineRequest,
      unlockInAppItem,
      updatePrefs,
      addChore,
      updateTeamGoal,
      playChime,
      testReadPath,
      testWritePath
    };
  }

  return { createStore, computeStreak, sumPoints, sumCents };
});
