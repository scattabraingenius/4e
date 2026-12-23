/* Configuration, neon SVG elemental badges, and synthetic sample data for 4Elements.
   Zero real family photos, zero emails, zero real UIDs, zero /s2g links. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourEConfig = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  // Same Firebase project as /mm/ so existing Google logins work immediately when live.
  // Live mode is ONLY activated via ?live=1 after Scatta deploys database.rules.json and directory/.
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDTcQiFsjhSzlsEl7uPJvTtsxp798XOqIQ',
    authDomain: 'family-planner-ccafc.firebaseapp.com',
    databaseURL: 'https://family-planner-ccafc-default-rtdb.firebaseio.com',
    projectId: 'family-planner-ccafc'
  };

  // Demo UIDs used ONLY in local demo mode & rules tests (never real Google UIDs).
  const DEMO_UIDS = {
    dad: 'demo-uid-dad',
    bella: 'demo-uid-bella',
    abby: 'demo-uid-abby',
    ariel: 'demo-uid-ariel'
  };

  const ELEMENT_SVGS = {
    thunder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z"/></svg>',
    fire: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2c2.5 3.5 6 6.2 6 11a6 6 0 1 1-12 0c0-2.6 1.5-5 3-6.5.2 2 1.2 3 2.5 3.2C10.5 7 11 4.3 12 2z"/></svg>',
    water: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.6S5 10 5 14.5a7 7 0 0 0 14 0C19 10 12 2.6 12 2.6z"/><path d="M9.5 15.5a3 3 0 0 0 3.2 2.2"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"/></svg>',
    earth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21c4.5-2.5 8-6.5 8-12L12 3 4 9c0 5.5 3.5 9.5 8 12z"/></svg>',
    air: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h12a3 3 0 1 0-3-3"/><path d="M4 16h9a2.5 2.5 0 1 1-2.5 2.5"/></svg>'
  };

  function avatarSvg(element) {
    return ELEMENT_SVGS[element] || ELEMENT_SVGS.star;
  }

  function localYmd(offsetDays, baseDate) {
    const d = baseDate ? new Date(baseDate) : new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function createSampleState(nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const today = localYmd(0, now);
    const yest = localYmd(-1, now);
    const twoAgo = localYmd(-2, now);
    const tomorrow = localYmd(1, now);
    const inTwo = localYmd(2, now);
    const inFour = localYmd(4, now);
    const dayMs = 86400000;

    return {
      // Locked to dad UID only — kids get PERMISSION_DENIED on /s2g and parentPrivate
      planners: {
        'the-grind-scattabrain-2026': {
          sentinel: 'S2G_OWNER_ONLY_SENTINEL'
        }
      },
      fourElements: {
        directory: {
          [DEMO_UIDS.dad]: { kidId: 'dad', role: 'parent', name: 'Daddy', ageBand: 'adult', color: '#38bdf8', element: 'thunder' },
          [DEMO_UIDS.bella]: { kidId: 'bella', role: 'kid', name: 'Bella', ageBand: 'teen', color: '#f43f97', element: 'fire' },
          [DEMO_UIDS.abby]: { kidId: 'abby', role: 'kid', name: 'Abby', ageBand: 'tween', color: '#a855f7', element: 'water' },
          [DEMO_UIDS.ariel]: { kidId: 'ariel', role: 'kid', name: 'Ariel', ageBand: 'young', color: '#fbbf24', element: 'star' }
        },
        parentPrivate: {
          custodyNote: 'PARENT_ONLY_SENTINEL (custody schedule stays here — never visible to kids)',
          financeNote: 'PARENT_ONLY_FINANCE (clothing settlements & admin notes stay here)',
          updatedAt: now
        },
        shared: {
          daySettings: { dayEndTime: '21:00', updatedAt: now },
          teamGoal: {
            id: 'tg_winter_adventure',
            title: 'Family Adventure Night',
            targetPoints: 300,
            rewardText: 'Bowling + pizza together!',
            period: 'This week',
            updatedAt: now
          },
          shopping: {
            s_strawberries: { id: 's_strawberries', text: 'Strawberries', got: false, category: 'groceries', addedBy: 'ariel', updatedAt: now - 3600000 },
            s_milk: { id: 's_milk', text: 'Milk', got: false, category: 'groceries', addedBy: 'dad', updatedAt: now - 3200000 },
            s_taco: { id: 's_taco', text: 'Taco shells', got: false, category: 'groceries', addedBy: 'bella', updatedAt: now - 2800000 },
            s_pencils: { id: 's_pencils', text: 'Colored pencils', got: false, category: 'kids', addedBy: 'abby', updatedAt: now - 2400000 },
            s_apples: { id: 's_apples', text: 'Apples', got: true, category: 'groceries', addedBy: 'dad', updatedAt: now - 1800000 }
          },
          goals: {
            g_backpack: { id: 'g_backpack', text: 'Pack backpacks before 8 PM', date: today, ownerKidId: 'all', done: false, doneAt: 0, createdBy: 'dad', updatedAt: now - 4000000 },
            g_math: { id: 'g_math', text: 'Finish algebra review sheet', date: today, ownerKidId: 'bella', done: false, doneAt: 0, createdBy: 'bella', updatedAt: now - 3500000 },
            g_sketch: { id: 'g_sketch', text: 'Practice sketchbook shading 20m', date: today, ownerKidId: 'abby', done: true, doneAt: now - 1200000, createdBy: 'abby', updatedAt: now - 1200000 },
            g_read: { id: 'g_read', text: 'Read 1 fun chapter', date: today, ownerKidId: 'ariel', done: false, doneAt: 0, createdBy: 'dad', updatedAt: now - 3000000 }
          },
          calendar: {
            ev_soccer: { id: 'ev_soccer', title: 'Soccer practice', date: today, time: '17:30', allDay: false, who: 'abby', source: 'Google Calendar (sample)', syncedAt: now - 600000 },
            ev_pizza: { id: 'ev_pizza', title: 'Pizza & game night', date: tomorrow, time: '18:30', allDay: false, who: 'all', source: 'Google Calendar (sample)', syncedAt: now - 600000 },
            ev_library: { id: 'ev_library', title: 'Library book drop-off', date: inTwo, time: '15:30', allDay: false, who: 'ariel', source: 'Google Calendar (sample)', syncedAt: now - 600000 },
            ev_concert: { id: 'ev_concert', title: 'Winter showcase', date: inFour, time: '19:00', allDay: false, who: 'bella', source: 'Google Calendar (sample)', syncedAt: now - 600000 }
          },
          choreCatalog: {
            ch_dish: { id: 'ch_dish', title: 'Empty dishwasher', icon: '🍽️', points: 25, cents: 200, active: true },
            ch_pets: { id: 'ch_pets', title: 'Feed pets', icon: '🐾', points: 15, cents: 100, active: true },
            ch_room: { id: 'ch_room', title: 'Tidy bedroom', icon: '🛏️', points: 20, cents: 150, active: true },
            ch_recycle: { id: 'ch_recycle', title: 'Take out recycling', icon: '♻️', points: 15, cents: 100, active: true },
            ch_read: { id: 'ch_read', title: 'Read 20 minutes', icon: '📚', points: 20, cents: 0, active: true }
          },
          rewardCatalog: {
            rw_aurora: { id: 'rw_aurora', title: 'Aurora Ring', icon: '💫', kind: 'in_app', slot: 'frame', value: 'aurora-ring', costPoints: 20, active: true },
            rw_gold: { id: 'rw_gold', title: 'Starlight Gold Ring', icon: '🌟', kind: 'in_app', slot: 'frame', value: 'starlight-gold', costPoints: 25, active: true },
            rw_prism: { id: 'rw_prism', title: 'Cyber Prism Ring', icon: '🔮', kind: 'in_app', slot: 'frame', value: 'cyber-prism', costPoints: 35, active: true },
            rw_theme_teal: { id: 'rw_theme_teal', title: 'Midnight Teal Theme', icon: '🌊', kind: 'in_app', slot: 'theme', value: 'midnight-teal', costPoints: 30, active: true },
            rw_title_spark: { id: 'rw_title_spark', title: 'Title: Spark Captain', icon: '⚡', kind: 'in_app', slot: 'title', value: 'Spark Captain', costPoints: 15, active: true },
            rw_movie: { id: 'rw_movie', title: 'Pick Friday movie', icon: '🎬', kind: 'real', slot: 'real', value: '', costPoints: 60, active: true },
            rw_boba: { id: 'rw_boba', title: 'Boba or ice cream run', icon: '🧋', kind: 'real', slot: 'real', value: '', costPoints: 120, active: true },
            rw_game: { id: 'rw_game', title: '30 min bonus game time', icon: '🎮', kind: 'real', slot: 'real', value: '', costPoints: 80, active: true },
            rw_dinner: { id: 'rw_dinner', title: 'Pick dinner night', icon: '🍕', kind: 'real', slot: 'real', value: '', costPoints: 100, active: true }
          }
        },
        publicActivity: {
          bella: {
            checkIns: {
              [twoAgo]: { points: 10, createdAt: now - 2 * dayMs },
              [yest]: { points: 10, createdAt: now - dayMs }
            },
            checkInGuard: { lastDate: yest, lastAt: now - dayMs },
            dailyPuzzles: {
              [yest]: { points: 15, createdAt: now - dayMs }
            },
            puzzleGuard: { lastDate: yest, lastAt: now - dayMs },
            approvedPoints: {
              pt_b1: { id: 'pt_b1', kind: 'chore', points: 25, label: 'Empty dishwasher', createdAt: now - 2 * dayMs, approvedBy: 'dad' },
              pt_b2: { id: 'pt_b2', kind: 'grade', points: 40, label: 'A on History quiz', createdAt: now - dayMs, approvedBy: 'dad' }
            }
          },
          abby: {
            checkIns: {
              [twoAgo]: { points: 10, createdAt: now - 2 * dayMs },
              [yest]: { points: 10, createdAt: now - dayMs }
            },
            checkInGuard: { lastDate: yest, lastAt: now - dayMs },
            dailyPuzzles: {},
            approvedPoints: {
              pt_a1: { id: 'pt_a1', kind: 'chore', points: 20, label: 'Tidy bedroom', createdAt: now - 2 * dayMs, approvedBy: 'dad' },
              pt_a2: { id: 'pt_a2', kind: 'helping', points: 25, label: 'Helped set the table', createdAt: now - dayMs, approvedBy: 'dad' }
            }
          },
          ariel: {
            checkIns: {
              [yest]: { points: 10, createdAt: now - dayMs }
            },
            checkInGuard: { lastDate: yest, lastAt: now - dayMs },
            dailyPuzzles: {},
            approvedPoints: {
              pt_r1: { id: 'pt_r1', kind: 'chore', points: 15, label: 'Feed pets', createdAt: now - dayMs, approvedBy: 'dad' },
              pt_r2: { id: 'pt_r2', kind: 'grade', points: 30, label: 'Spelling stars!', createdAt: now - dayMs, approvedBy: 'dad' }
            }
          }
        },
        awards: {
          bella: {
            moneyLedger: {
              ml_b1: { id: 'ml_b1', kind: 'carryover', cents: 1850, label: 'Sample balance', createdAt: now - 4 * dayMs },
              ml_b2: { id: 'ml_b2', kind: 'chore', cents: 200, label: 'Empty dishwasher', createdAt: now - 2 * dayMs }
            }
          },
          abby: {
            moneyLedger: {
              ml_a1: { id: 'ml_a1', kind: 'carryover', cents: 1400, label: 'Sample balance', createdAt: now - 4 * dayMs },
              ml_a2: { id: 'ml_a2', kind: 'chore', cents: 150, label: 'Tidy bedroom', createdAt: now - 2 * dayMs }
            }
          },
          ariel: {
            moneyLedger: {
              ml_r1: { id: 'ml_r1', kind: 'carryover', cents: 950, label: 'Sample balance', createdAt: now - 4 * dayMs },
              ml_r2: { id: 'ml_r2', kind: 'chore', cents: 100, label: 'Feed pets', createdAt: now - dayMs }
            }
          }
        },
        requests: {
          bella: {},
          abby: {
            req_sample_abby: {
              id: 'req_sample_abby',
              kidId: 'abby',
              kind: 'grade',
              catalogId: '',
              title: 'Got 95% on Science quiz!',
              note: 'Studied flashcards before dinner',
              suggestedPoints: 35,
              costPoints: 0,
              cents: 0,
              status: 'pending',
              declineReason: '',
              createdAt: now - 5400000,
              updatedAt: now - 5400000
            }
          },
          ariel: {
            req_sample_ariel: {
              id: 'req_sample_ariel',
              kidId: 'ariel',
              kind: 'chore',
              catalogId: 'ch_pets',
              title: 'Feed pets',
              note: '',
              suggestedPoints: 15,
              costPoints: 0,
              cents: 100,
              status: 'pending',
              declineReason: '',
              createdAt: now - 3600000,
              updatedAt: now - 3600000
            }
          }
        },
        kids: {
          [DEMO_UIDS.bella]: {
            inAppUnlocks: { rw_title_spark: { itemId: 'rw_title_spark', unlockedAt: now - dayMs } },
            prefs: { activeFrame: '', activeTheme: '', activeTitle: 'Spark Captain', soundEnabled: true }
          },
          [DEMO_UIDS.abby]: {
            inAppUnlocks: {},
            prefs: { activeFrame: '', activeTheme: '', activeTitle: '', soundEnabled: true }
          },
          [DEMO_UIDS.ariel]: {
            inAppUnlocks: {},
            prefs: { activeFrame: '', activeTheme: '', activeTitle: '', soundEnabled: true }
          }
        }
      }
    };
  }

  return { FIREBASE_CONFIG, DEMO_UIDS, ELEMENT_SVGS, avatarSvg, localYmd, createSampleState };
});
