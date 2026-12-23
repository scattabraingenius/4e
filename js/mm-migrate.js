/* Pure, idempotent MM..HOME export -> 4Elements carry-over converter.
   Strips custody, clothing settlements, parent notes, and internal MM calendar items.
   Works in both Node (CommonJS) and browser (<script> global FourEMigrate). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourEMigrate = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const STRIPPED_KEYS = [
    'custodyDays',
    'clothingPurchases',
    'clothingWalletLedger',
    'clothingSettings',
    'clothingSettlements',
    'notes',
    'beforeYouLeave',
    'beforeYouLeaveTitle',
    'importantDates',
    'datesTitle',
    'calendarExclusions',
    'places',
    'homeGameEvents',
    'homeGameSettings'
  ];

  const DEFAULT_PERSON_MAP = {
    p1: 'dad',
    p2: 'bella',
    p3: 'abby',
    p4: 'ariel',
    dad: 'dad',
    daddy: 'dad',
    jason: 'dad',
    scatta: 'dad',
    bella: 'bella',
    abby: 'abby',
    ariel: 'ariel'
  };

  function safeKey(raw) {
    return String(raw || 'item')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'item';
  }

  function finiteInt(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : (fallback || 0);
  }

  function todayYmd(nowMs) {
    const d = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function buildPersonLookup(people, customMap) {
    const map = Object.assign({}, DEFAULT_PERSON_MAP, customMap || {});
    if (Array.isArray(people)) {
      for (const p of people) {
        if (!p || !p.id) continue;
        const nameKey = String(p.name || '').trim().toLowerCase();
        if (DEFAULT_PERSON_MAP[nameKey]) {
          map[String(p.id).toLowerCase()] = DEFAULT_PERSON_MAP[nameKey];
        }
      }
    }
    return id => {
      if (!id) return null;
      const k = String(id).trim().toLowerCase();
      return map[k] || null;
    };
  }

  function convertMmExportTo4e(mmBundle, opts) {
    const src = (mmBundle && typeof mmBundle === 'object') ? mmBundle : {};
    const options = opts || {};
    const now = Number.isFinite(options.now) ? options.now : Date.now();
    const fallbackDate = /^\d{4}-\d{2}-\d{2}$/.test(options.date || '') ? options.date : todayYmd(now);
    const resolveKid = buildPersonLookup(src.people, options.personMap);

    const strippedKeys = [];
    for (const k of Object.keys(src)) {
      if (STRIPPED_KEYS.includes(k)) strippedKeys.push(k);
    }

    // 1. Shopping list (deterministic mm_shop_<id>)
    const shopping = {};
    if (Array.isArray(src.shop)) {
      src.shop.forEach((s, idx) => {
        if (!s || typeof s !== 'object') return;
        const text = String(s.item || s.text || '').trim().slice(0, 120);
        if (!text) return;
        const id = 'mm_shop_' + safeKey(s.id || `row_${idx}_${text}`);
        const catRaw = String(s.category || '').toLowerCase();
        const category = /^(groceries|home|kids|other)$/.test(catRaw) ? catRaw : 'groceries';
        shopping[id] = {
          id,
          text,
          got: !!s.got,
          category,
          addedBy: resolveKid(s.addedBy) || 'dad',
          updatedAt: finiteInt(s.updated, now)
        };
      });
    }

    // 2. Goals for today (deterministic mm_goal_<id>)
    const goals = {};
    if (Array.isArray(src.goals)) {
      src.goals.forEach((g, idx) => {
        if (!g || typeof g !== 'object') return;
        const text = String(g.text || '').trim().slice(0, 160);
        if (!text) return;
        const id = 'mm_goal_' + safeKey(g.id || `row_${idx}_${text}`);
        const list = Array.isArray(g.people) ? g.people : [];
        const mapped = list.map(resolveKid).filter(Boolean);
        const ownerKidId = mapped.length === 1 ? mapped[0] : 'all';
        const done = !!g.done;
        goals[id] = {
          id,
          text,
          date: /^\d{4}-\d{2}-\d{2}$/.test(g.date || '') ? g.date : fallbackDate,
          ownerKidId,
          done,
          doneAt: done ? finiteInt(g.updated, now) : 0,
          createdBy: resolveKid(g.createdBy) || 'dad',
          updatedAt: finiteInt(g.updated, now)
        };
      });
    }

    // 3. Day settings (end-of-day countdown)
    const rawTime = src.dayPlan && typeof src.dayPlan === 'object' ? String(src.dayPlan.dayEndTime || '') : '';
    const daySettings = {
      dayEndTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : '21:00',
      updatedAt: finiteInt(src.dayPlan && src.dayPlan.updated, now)
    };

    // 4. Chore catalog from MM fundsSettings.jobs (deterministic mm_chore_<id>)
    const choreCatalog = {};
    const rawJobs = src.fundsSettings && Array.isArray(src.fundsSettings.jobs) ? src.fundsSettings.jobs : [];
    rawJobs.forEach((job, idx) => {
      if (!job || typeof job !== 'object') return;
      const title = String(job.label || job.title || job.name || '').trim().slice(0, 80);
      if (!title) return;
      const id = 'mm_chore_' + safeKey(job.id || `job_${idx}_${title}`);
      const cents = Math.max(0, finiteInt(job.cents != null ? job.cents : job.amount, 0));
      const suggestedPts = Math.max(10, Math.min(500, Math.round(cents / 10) || 20));
      choreCatalog[id] = {
        id,
        title,
        icon: String(job.icon || '✨').slice(0, 12),
        points: finiteInt(job.points, suggestedPts),
        cents,
        active: job.active !== false
      };
    });

    // 5. Money carryover: ONLY sum status === "approved" rows per kid in integer cents
    const sums = { bella: 0, abby: 0, ariel: 0 };
    const counts = { approved: 0, ignoredPendingOrOther: 0, ignoredUnknownPerson: 0 };
    if (Array.isArray(src.fundsLedger)) {
      const seen = new Set();
      for (const entry of src.fundsLedger) {
        if (!entry || typeof entry !== 'object') continue;
        if (entry.id && seen.has(entry.id)) continue;
        if (entry.id) seen.add(entry.id);
        if (entry.status !== 'approved') {
          counts.ignoredPendingOrOther += 1;
          continue;
        }
        const kidId = resolveKid(entry.personId);
        if (!kidId || kidId === 'dad') {
          counts.ignoredUnknownPerson += 1;
          continue;
        }
        sums[kidId] += finiteInt(entry.amount, 0);
        counts.approved += 1;
      }
    }

    const moneyCarryover = {};
    for (const kidId of ['bella', 'abby', 'ariel']) {
      if (sums[kidId] !== 0) {
        const entryId = `mm_carryover_${kidId}`;
        moneyCarryover[kidId] = {
          [entryId]: {
            id: entryId,
            kind: 'carryover',
            cents: sums[kidId],
            label: 'Carry-over balance from MM..HOME',
            createdAt: now
          }
        };
      }
    }

    return {
      fourElements: {
        shared: { shopping, goals, daySettings, choreCatalog },
        awardsCarryover: moneyCarryover
      },
      summary: {
        shoppingCount: Object.keys(shopping).length,
        goalsCount: Object.keys(goals).length,
        choresCount: Object.keys(choreCatalog).length,
        moneyBalancesCents: sums,
        ledgerStats: counts,
        strippedKeys
      }
    };
  }

  return { convertMmExportTo4e, STRIPPED_KEYS, safeKey };
});
