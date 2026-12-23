/* DOM rendering components for 4Elements Family.
   Uses textContent / DOM construction so user input is never injected as raw HTML.
   Strictly isolated from parent-only apps and owner tools. */
(function (root, factory) {
  const api = factory(root.FourEConfig, root.FourEMinigame, root.FourEMigrate);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourEUI = api;
})(typeof window === 'object' ? window : globalThis, function (Cfg, Minigame, Migrate) {
  'use strict';

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = String(v);
        else if (k === 'html') node.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'style' && typeof v === 'object') {
          for (const [sk, sv] of Object.entries(v)) {
            if (sk.startsWith('--')) node.style.setProperty(sk, String(sv));
            else node.style[sk] = sv;
          }
        }
        else node.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(c => {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    }
    return node;
  }

  function formatMoney(cents) {
    const n = Math.round(Number(cents) || 0);
    return `${n < 0 ? '-' : '$'}${(Math.abs(n) / 100).toFixed(2)}`;
  }

  function formatShortDate(ymd) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || '')) return ymd || '';
    const today = Cfg.localYmd(0);
    const tomorrow = Cfg.localYmd(1);
    if (ymd === today) return 'Today';
    if (ymd === tomorrow) return 'Tmrw';
    const d = new Date(ymd + 'T12:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function formatTime12(hhmm) {
    if (!/^\d{2}:\d{2}$/.test(hhmm || '')) return hhmm || '';
    const [h, m] = hhmm.split(':').map(Number);
    const suf = h >= 12 ? 'PM' : 'AM';
    return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${suf}`;
  }

  function avatarNode(profile, sizeClass, frameName) {
    const cls = ['avatar', sizeClass || '', frameName ? `frame-${frameName}` : ''].filter(Boolean).join(' ');
    const wrap = el('span', {
      class: cls,
      style: { '--pcolor': profile.color || '#a855f7' },
      'aria-hidden': 'true'
    });
    // Static trusted SVG badge from FourEConfig (no user input)
    wrap.innerHTML = Cfg.avatarSvg(profile.element);
    return wrap;
  }

  function dayCountdownState(dayEndTime) {
    const [hh, mm] = String(dayEndTime || '21:00').split(':').map(Number);
    const now = new Date();
    const end = new Date(now);
    end.setHours(Number.isFinite(hh) ? hh : 21, Number.isFinite(mm) ? mm : 0, 0, 0);
    const ms = end.getTime() - now.getTime();
    const totalMin = Math.max(1, (Number.isFinite(hh) ? hh : 21) * 60 + (Number.isFinite(mm) ? mm : 0));
    if (ms <= 0) {
      return { over: true, label: 'Day wrapped', text: 'Done for today', ring: '0h', pct: 0 };
    }
    const mins = Math.ceil(ms / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const pct = Math.max(0, Math.min(100, (mins / totalMin) * 100));
    return {
      over: false,
      label: mins <= 60 ? 'Final hour' : 'Time left today',
      text: `${h}h ${String(m).padStart(2, '0')}m`,
      ring: `${h}h`,
      pct
    };
  }

  function renderWhoCard(snap, actions) {
    if (!snap.canSwitchProfile) return null;
    const grid = el('div', { class: 'who-grid' });
    snap.profiles.forEach(p => {
      const active = snap.profile && snap.profile.uid === p.uid;
      const ageHint = p.kidId === 'dad' ? 'Parent' : (p.ageBand === 'young' ? 'Age 9' : (p.ageBand === 'tween' ? 'Age 12' : 'Age 14'));
      const btn = el('button', {
        type: 'button',
        class: 'who-btn',
        'data-switch-uid': p.uid,
        'data-kid-id': p.kidId,
        'aria-pressed': active ? 'true' : 'false',
        style: { '--pcolor': p.color },
        onclick: () => actions.switchProfile(p.uid)
      }, [
        avatarNode(p, 'sm', active ? snap.myPrefs.activeFrame : ''),
        el('b', { text: p.name }),
        el('small', { text: ageHint })
      ]);
      grid.appendChild(btn);
    });
    return el('section', { class: 'who-card', 'aria-label': 'Profile switcher (demo mode)' }, [
      el('div', { class: 'who-head' }, [
        el('h2', { text: 'Who is here?' }),
        el('span', { text: 'Demo mode · live sign-in opens her own profile automatically' })
      ]),
      grid
    ]);
  }

  function renderShoppingCard(snap, uiState, actions, fullPage) {
    const filter = fullPage ? uiState.shopFilter : 'all';
    const items = snap.shopping.filter(s => filter === 'all' || s.category === filter);
    const leftCount = snap.shopping.filter(s => !s.got).length;
    const gotCount = snap.shopping.filter(s => s.got).length;
    const isYoung = snap.profile && snap.profile.ageBand === 'young';

    const input = el('input', {
      type: 'text',
      placeholder: isYoung ? 'Need something? Type it!' : 'Add to shopping list…',
      'aria-label': 'Add shopping item',
      maxlength: '120',
      id: fullPage ? 'shopInputFull' : 'shopInputHome'
    });
    const catSel = el('select', { 'aria-label': 'Category' }, [
      el('option', { value: 'groceries', text: 'Groceries' }),
      el('option', { value: 'kids', text: 'Kids' }),
      el('option', { value: 'home', text: 'Home' }),
      el('option', { value: 'other', text: 'Other' })
    ]);
    const submit = async () => {
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      await actions.addShop(val, catSel.value);
    };
    const form = el('form', {
      class: 'add-bar',
      onsubmit: e => { e.preventDefault(); submit(); }
    }, [
      input,
      fullPage ? catSel : null,
      el('button', { type: 'submit', class: 'btn btn-primary btn-sm', style: { minHeight: 'var(--touch)' }, text: 'Add' })
    ]);

    const filters = fullPage ? el('div', { class: 'filter-pills', role: 'group', 'aria-label': 'Filter shopping list' },
      ['all', 'groceries', 'kids', 'home', 'other'].map(cat => el('button', {
        type: 'button',
        class: 'pill-btn',
        'aria-pressed': filter === cat ? 'true' : 'false',
        text: cat === 'all' ? 'All' : cat[0].toUpperCase() + cat.slice(1),
        onclick: () => actions.setShopFilter(cat)
      }))
    ) : null;

    const list = el('div', { class: 'list' });
    if (!items.length) {
      list.appendChild(el('p', { class: 'empty', text: 'List is clear! Add something above.' }));
    } else {
      items.forEach(item => {
        const isEditing = uiState.editingShopId === item.id;
        let textNode;
        if (isEditing) {
          textNode = el('input', {
            type: 'text',
            class: 'inline-edit',
            value: item.text,
            maxlength: '120',
            'aria-label': 'Edit shopping item'
          });
          const commit = async () => {
            const v = textNode.value.trim();
            actions.setEditingShop(null);
            if (v && v !== item.text) await actions.editShopText(item.id, v);
          };
          textNode.addEventListener('blur', commit);
          textNode.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { actions.setEditingShop(null); }
          });
          setTimeout(() => textNode.focus(), 0);
        } else {
          textNode = el('span', {
            class: 'item-text',
            role: 'button',
            tabindex: '0',
            title: 'Tap to edit',
            text: item.text,
            onclick: () => actions.setEditingShop(item.id),
            onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); actions.setEditingShop(item.id); } }
          });
        }

        const row = el('div', { class: 'item-row' + (item.got ? ' done' : ''), 'data-shop-id': item.id }, [
          el('button', {
            type: 'button',
            class: 'cbx',
            'aria-label': item.got ? `Uncheck ${item.text}` : `Got ${item.text}`,
            'aria-pressed': item.got ? 'true' : 'false',
            text: '✓',
            onclick: () => actions.toggleShop(item.id)
          }),
          textNode,
          fullPage ? el('span', { class: 'chip', text: item.category }) : null,
          el('button', {
            type: 'button',
            class: 'del-btn',
            'aria-label': `Remove ${item.text}`,
            text: '✕',
            onclick: () => actions.deleteShop(item.id)
          })
        ]);
        list.appendChild(row);
      });
    }

    const headRight = el('div', { class: 'row-actions' }, [
      el('span', { class: 'card-meta', text: `${leftCount} to buy` }),
      gotCount > 0 ? el('button', {
        type: 'button',
        class: 'btn btn-sm btn-ghost',
        text: `Clear got (${gotCount})`,
        onclick: () => actions.clearGotShop()
      }) : null
    ]);

    return el('section', { class: 'card', 'data-testid': 'shopping-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '🛒 Shopping List' }),
        headRight
      ]),
      form,
      filters,
      list
    ]);
  }

  function renderGoalsCard(snap, uiState, actions) {
    const profile = snap.profile;
    const isParent = snap.isParent;
    const isYoung = profile && profile.ageBand === 'young';
    const visibleGoals = isParent
      ? snap.goals
      : snap.goals.filter(g => g.ownerKidId === 'all' || (profile && g.ownerKidId === profile.kidId));
    const doneCount = visibleGoals.filter(g => g.done).length;
    const cd = dayCountdownState(snap.daySettings.dayEndTime);

    const endInput = isParent ? el('input', {
      type: 'time',
      value: snap.daySettings.dayEndTime,
      'aria-label': 'Day end time',
      onchange: e => actions.setDayEndTime(e.target.value)
    }) : el('span', { text: formatTime12(snap.daySettings.dayEndTime) });

    const clockBox = el('div', { class: 'dayclock', id: 'dayClockBox' }, [
      el('div', {}, [
        el('div', { class: 'dc-lab', id: 'dcLabel', text: cd.label }),
        el('div', { class: 'dc-time', id: 'dcTime', text: cd.text }),
        el('div', { class: 'dc-end' }, ['Day ends at ', endInput])
      ]),
      el('div', { class: 'dc-ring', id: 'dcRing', style: { '--pct': String(cd.pct) } }, [
        el('span', { id: 'dcRingText', text: cd.ring })
      ])
    ]);

    const input = el('input', {
      type: 'text',
      id: 'goalInput',
      placeholder: isYoung ? 'One goal for today!' : 'Add a goal for today…',
      'aria-label': 'Add goal for today',
      maxlength: '160'
    });
    const ownerSel = isParent ? el('select', { 'aria-label': 'Goal owner' }, [
      el('option', { value: 'all', text: 'Everyone' }),
      ...snap.kids.map(k => el('option', { value: k.kidId, text: k.name }))
    ]) : null;
    const form = el('form', {
      class: 'add-bar',
      onsubmit: async e => {
        e.preventDefault();
        const val = input.value.trim();
        if (!val) return;
        input.value = '';
        await actions.addGoal(val, ownerSel ? ownerSel.value : undefined);
      }
    }, [
      input,
      ownerSel,
      el('button', { type: 'submit', class: 'btn btn-primary btn-sm', style: { minHeight: 'var(--touch)' }, text: 'Add' })
    ]);

    const list = el('div', { class: 'list' });
    if (!visibleGoals.length) {
      list.appendChild(el('p', { class: 'empty', text: 'No goals set yet today.' }));
    } else {
      visibleGoals.forEach(g => {
        const canEditOrDelete = isParent || (profile && g.ownerKidId === profile.kidId);
        const isEditing = uiState.editingGoalId === g.id && canEditOrDelete;
        let textNode;
        if (isEditing) {
          textNode = el('input', {
            type: 'text',
            class: 'inline-edit',
            value: g.text,
            maxlength: '160',
            'aria-label': 'Edit goal'
          });
          const commit = async () => {
            const v = textNode.value.trim();
            actions.setEditingGoal(null);
            if (v && v !== g.text) await actions.editGoalText(g.id, v);
          };
          textNode.addEventListener('blur', commit);
          textNode.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { actions.setEditingGoal(null); }
          });
          setTimeout(() => textNode.focus(), 0);
        } else {
          textNode = el('span', {
            class: 'item-text',
            role: canEditOrDelete ? 'button' : undefined,
            tabindex: canEditOrDelete ? '0' : undefined,
            text: g.text,
            onclick: canEditOrDelete ? () => actions.setEditingGoal(g.id) : undefined
          });
        }

        const ownerLabel = g.ownerKidId === 'all' ? 'Team' : (snap.profiles.find(p => p.kidId === g.ownerKidId)?.name || g.ownerKidId);
        list.appendChild(el('div', { class: 'item-row' + (g.done ? ' done' : ''), 'data-goal-id': g.id }, [
          el('button', {
            type: 'button',
            class: 'cbx',
            'aria-label': g.done ? `Reopen ${g.text}` : `Complete ${g.text}`,
            'aria-pressed': g.done ? 'true' : 'false',
            text: '✓',
            onclick: () => actions.toggleGoal(g.id)
          }),
          textNode,
          (isParent || g.ownerKidId === 'all') ? el('span', { class: 'chip', text: ownerLabel }) : null,
          canEditOrDelete ? el('button', {
            type: 'button',
            class: 'del-btn',
            'aria-label': `Delete ${g.text}`,
            text: '✕',
            onclick: () => actions.deleteGoal(g.id)
          }) : null
        ]));
      });
    }

    return el('section', { class: 'card', 'data-testid': 'goals-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '🎯 Goals for Today' }),
        el('span', { class: 'card-meta', text: `${doneCount}/${visibleGoals.length} done` })
      ]),
      clockBox,
      form,
      list
    ]);
  }

  function renderTeamCard(snap) {
    const tg = snap.teamGoal;
    const target = Math.max(1, Number(tg.targetPoints) || 300);
    const pct = Math.min(100, Math.round((snap.totalTeamPoints / target) * 100));
    const left = Math.max(0, target - snap.totalTeamPoints);

    const leaders = el('div', { class: 'leader-list' });
    const medals = ['🥇', '🥈', '🥉'];
    snap.leaderboard.forEach((row, idx) => {
      const isMe = snap.profile && snap.profile.kidId === row.kidId;
      leaders.appendChild(el('div', { class: 'leader-row' + (isMe ? ' me' : '') }, [
        el('span', { class: 'rank-num', text: medals[idx] || String(idx + 1) }),
        avatarNode({ color: row.color, element: row.element }, 'sm'),
        el('div', { class: 'leader-name' }, [
          document.createTextNode(row.name + (isMe ? ' (You)' : '')),
          el('small', { text: `🔥 ${row.streak}-day streak` })
        ]),
        el('span', { class: 'leader-pts', text: `${row.points} pts` })
      ]));
    });

    return el('section', { class: 'card', 'data-testid': 'team-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: `🏆 ${tg.title}` }),
        el('span', { class: 'card-meta', text: tg.period || 'This week' })
      ]),
      el('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', fontWeight: '700' } }, [
        el('span', { text: `${snap.totalTeamPoints} / ${target} pts` }),
        el('span', { text: left > 0 ? `${left} to go` : 'Goal hit! 🎉' })
      ]),
      el('div', { class: 'progress-track', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' }, [
        el('div', { class: 'progress-fill', style: { width: `${pct}%` } })
      ]),
      el('p', { class: 'empty', style: { padding: '2px 0 0' }, text: `Reward: ${tg.rewardText}` }),
      leaders
    ]);
  }

  function renderHeroCard(snap, actions) {
    const p = snap.profile;
    const isYoung = p.ageBand === 'young';
    const isParent = snap.isParent;
    const stats = snap.myStats;
    const pendingCount = isParent
      ? snap.pendingForDad.length
      : ((snap.visibleRequests[p.kidId] || []).filter(r => r.status === 'pending').length);

    const hi = isYoung ? `Hi ${p.name}! ✨` : `Hey, ${p.name}`;
    const sub = isParent
      ? (pendingCount ? `${pendingCount} request${pendingCount === 1 ? '' : 's'} waiting for your review.` : 'Everything is caught up.')
      : (isYoung ? (stats && stats.checkedInToday ? 'Awesome job today!' : 'Tap Check In to shine!') : 'Keep your streak going today.');

    const heroRow = el('div', { class: 'hero-row' }, [
      avatarNode(p, 'lg', snap.myPrefs.activeFrame),
      el('div', { class: 'hero-copy' }, [
        el('h1', { text: hi }),
        el('p', { class: 'hero-sub', text: sub }),
        snap.myPrefs.activeTitle ? el('span', { class: 'title-badge', text: `⚡ ${snap.myPrefs.activeTitle}` }) : null
      ])
    ]);

    if (isParent) {
      return el('section', { class: 'card hero' }, [
        heroRow,
        el('div', { class: 'hero-stats' }, [
          el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', text: String(pendingCount) }), el('span', { class: 'stat-lbl', text: 'To approve' })]),
          el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', text: String(snap.shopping.filter(s => !s.got).length) }), el('span', { class: 'stat-lbl', text: 'Shop items' })]),
          el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', text: String(snap.totalTeamPoints) }), el('span', { class: 'stat-lbl', text: 'Team pts' })])
        ]),
        el('div', { class: 'checkin-wrap' }, [
          el('button', {
            type: 'button',
            class: 'btn btn-primary btn-block',
            text: pendingCount ? `Review ${pendingCount} Waiting Request${pendingCount === 1 ? '' : 's'}` : 'Open Daddy’s Desk',
            onclick: () => actions.setTab('daddy')
          })
        ])
      ]);
    }

    const checkBtn = el('button', {
      type: 'button',
      class: 'btn btn-primary btn-block',
      id: 'checkInBtn',
      disabled: stats.checkedInToday,
      text: stats.checkedInToday ? 'Checked in today ✓' : (isYoung ? '🌟 Check In! (+10 pts)' : '🔥 Daily Check-In (+10 pts)'),
      onclick: () => actions.checkIn()
    });

    const quick = el('div', { class: 'quick-tiles' }, [
      el('button', { type: 'button', class: 'qtile', onclick: () => actions.setTab('play') }, [
        el('span', { class: 'qt-ico', text: '🎮' }),
        el('span', { text: stats.puzzleDoneToday ? 'Play Again' : 'Puzzle +15' })
      ]),
      el('button', { type: 'button', class: 'qtile', onclick: () => actions.setTab('play') }, [
        el('span', { class: 'qt-ico', text: '🧹' }),
        el('span', { text: 'Chores' })
      ]),
      el('button', { type: 'button', class: 'qtile', onclick: () => actions.setTab('rewards') }, [
        el('span', { class: 'qt-ico', text: '🎁' }),
        el('span', { text: 'Rewards' })
      ])
    ]);

    return el('section', { class: 'card hero', 'data-testid': 'hero-card' }, [
      heroRow,
      el('div', { class: 'hero-stats' }, [
        el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', id: 'heroPts', text: String(stats.points) }), el('span', { class: 'stat-lbl', text: 'Points' })]),
        el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', id: 'heroStreak', text: `🔥 ${stats.streak}` }), el('span', { class: 'stat-lbl', text: 'Streak' })]),
        el('div', { class: 'stat-tile' }, [el('span', { class: 'stat-val', text: String(pendingCount) }), el('span', { class: 'stat-lbl', text: 'Waiting' })])
      ]),
      el('div', { class: 'checkin-wrap' }, [checkBtn]),
      quick
    ]);
  }

  function renderCalendarCard(snap) {
    const profile = snap.profile;
    const isParent = snap.isParent;
    const events = snap.calendar.filter(ev => isParent || ev.who === 'all' || (profile && ev.who === profile.kidId));
    const list = el('div', { class: 'list' });
    if (!events.length) {
      list.appendChild(el('p', { class: 'empty', text: 'Nothing coming up yet.' }));
    } else {
      events.slice(0, 6).forEach(ev => {
        const whoName = ev.who === 'all' ? 'Everyone' : (snap.profiles.find(p => p.kidId === ev.who)?.name || ev.who);
        list.appendChild(el('div', { class: 'cal-row' }, [
          el('div', { class: 'cal-date', text: formatShortDate(ev.date) }),
          el('div', { class: 'cal-body' }, [
            el('b', { text: ev.title }),
            el('small', { text: `${ev.allDay ? 'All day' : formatTime12(ev.time)} · ${whoName}` })
          ])
        ]));
      });
    }
    return el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '📅 Coming Up' }),
        el('span', { class: 'chip', text: 'Google Calendar · read-only' })
      ]),
      list
    ]);
  }

  function renderPlayView(snap, uiState, actions, gameMountRef) {
    const profile = snap.profile;
    const isParent = snap.isParent;
    const isYoung = profile && profile.ageBand === 'young';

    const gameCard = el('section', { class: 'card', 'data-testid': 'minigame-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '✨ Element Spark Daily Puzzle' }),
        el('span', { class: snap.myStats && snap.myStats.puzzleDoneToday ? 'chip chip-ok' : 'chip', text: snap.myStats && snap.myStats.puzzleDoneToday ? 'Bonus claimed' : '+15 pts today' })
      ])
    ]);
    const gameBody = el('div', { id: 'minigameMount' });
    gameCard.appendChild(gameBody);
    gameMountRef.el = gameBody;

    // Chores grid
    const myReqs = (!isParent && profile) ? (snap.visibleRequests[profile.kidId] || []) : [];
    const pendingByCatalog = new Map();
    myReqs.filter(r => r.status === 'pending' && r.kind === 'chore' && r.catalogId).forEach(r => pendingByCatalog.set(r.catalogId, r));

    const choresGrid = el('div', { class: 'cards-2' });
    snap.choreCatalog.forEach(ch => {
      const waiting = pendingByCatalog.get(ch.id);
      const card = el('div', { class: 'action-card' + (waiting ? ' waiting' : ''), 'data-chore-id': ch.id }, [
        el('div', { class: 'action-top' }, [
          el('span', { class: 'action-ico', text: ch.icon }),
          el('div', { class: 'action-info' }, [
            el('b', { text: ch.title }),
            el('small', { text: `+${ch.points} pts` + (ch.cents > 0 && !isYoung ? ` · ${formatMoney(ch.cents)}` : '') })
          ]),
          waiting ? el('span', { class: 'chip chip-pending', text: 'Waiting for Daddy ⏳' }) : null
        ])
      ]);
      if (!isParent) {
        if (waiting) {
          card.appendChild(el('button', {
            type: 'button',
            class: 'btn btn-sm btn-ghost',
            text: 'Undo request',
            onclick: () => actions.undoRequest(profile.kidId, waiting.id)
          }));
        } else {
          card.appendChild(el('button', {
            type: 'button',
            class: 'btn btn-primary',
            text: isYoung ? 'I did it! ⭐' : 'I did it! Send to Daddy',
            onclick: () => actions.submitChore(ch)
          }));
        }
      }
      choresGrid.appendChild(card);
    });

    const choresCard = el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '🧹 Chores' }),
        el('span', { class: 'card-meta', text: 'Approved by Daddy' })
      ]),
      choresGrid
    ]);

    // Log grade/test or helping form (kids)
    let logCard = null;
    if (!isParent) {
      const kindSel = el('select', { id: 'logKind' }, [
        el('option', { value: 'grade', text: 'Grade or Test' }),
        el('option', { value: 'helping', text: 'Helping Out / Family Calendar' })
      ]);
      const titleInput = el('input', { type: 'text', id: 'logTitle', placeholder: 'e.g., A on spelling test or helped unload groceries', maxlength: '120', required: true });
      const noteInput = el('input', { type: 'text', id: 'logNote', placeholder: 'Optional note for Daddy', maxlength: '240' });
      const ptsInput = el('input', { type: 'number', id: 'logPts', min: '5', max: '100', value: '30' });

      logCard = el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: '📚 Log Grade, Test, or Helping' }),
          el('span', { class: 'chip chip-pending', text: 'Daddy approves' })
        ]),
        el('form', {
          onsubmit: async e => {
            e.preventDefault();
            const title = titleInput.value.trim();
            if (!title) return;
            await actions.submitLog({
              kind: kindSel.value,
              title,
              note: noteInput.value.trim(),
              suggestedPoints: Number(ptsInput.value) || 25
            });
            titleInput.value = '';
            noteInput.value = '';
          }
        }, [
          el('div', { class: 'field' }, [el('label', { for: 'logKind', text: 'What happened?' }), kindSel]),
          el('div', { class: 'field' }, [el('label', { for: 'logTitle', text: 'Short title' }), titleInput]),
          !isYoung ? el('div', { class: 'field' }, [el('label', { for: 'logNote', text: 'Note (optional)' }), noteInput]) : null,
          el('div', { class: 'field' }, [el('label', { for: 'logPts', text: 'Suggested points (Daddy confirms)' }), ptsInput]),
          el('button', { type: 'submit', class: 'btn btn-primary btn-block', text: 'Send to Daddy for approval' })
        ])
      ]);
    }

    // My request history (shows waiting + declined with reason)
    let reqCard = null;
    if (!isParent && myReqs.length) {
      const sorted = myReqs.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 8);
      const list = el('div', { class: 'list' });
      sorted.forEach(r => {
        const badgeClass = r.status === 'approved' ? 'chip chip-ok' : (r.status === 'declined' ? 'chip chip-danger' : 'chip chip-pending');
        const badgeTxt = r.status === 'approved' ? 'Approved ✓' : (r.status === 'declined' ? 'Sent back' : 'Waiting for Daddy ⏳');
        list.appendChild(el('div', { class: 'action-card' + (r.status === 'pending' ? ' waiting' : '') }, [
          el('div', { class: 'action-top' }, [
            el('div', { class: 'action-info' }, [
              el('b', { text: r.title }),
              el('small', { text: r.status === 'declined' && r.declineReason ? `Daddy said: ${r.declineReason}` : r.kind.replace('_', ' ') })
            ]),
            el('span', { class: badgeClass, text: badgeTxt })
          ]),
          r.status === 'pending' ? el('button', {
            type: 'button',
            class: 'btn btn-sm btn-ghost',
            text: 'Undo',
            onclick: () => actions.undoRequest(profile.kidId, r.id)
          }) : null
        ]));
      });
      reqCard = el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [el('h2', { class: 'card-title', text: '📬 My Sent Requests' })]),
        list
      ]);
    }

    return el('div', { class: 'col-stack' }, [gameCard, choresCard, logCard, reqCard]);
  }

  function renderRewardsView(snap, actions) {
    const profile = snap.profile;
    const isParent = snap.isParent;
    const myPoints = snap.myStats ? snap.myStats.points : 0;
    const inApp = snap.rewardCatalog.filter(r => r.kind === 'in_app');
    const real = snap.rewardCatalog.filter(r => r.kind === 'real');

    const moneyCard = (!isParent && snap.myMoneyCents !== null) ? el('section', { class: 'card', 'data-testid': 'my-money-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '🔒 My Private Balance' }),
        el('span', { class: 'chip', text: 'Only you & Daddy see this' })
      ]),
      el('div', { class: 'money-box' }, [
        el('div', {}, [
          el('span', { class: 'card-meta', text: 'Saved balance' }),
          el('div', { class: 'money-big', text: formatMoney(snap.myMoneyCents) })
        ]),
        el('span', { class: 'chip chip-ok', text: `${myPoints} pts available` })
      ])
    ]) : null;

    const inAppGrid = el('div', { class: 'cards-2' });
    inApp.forEach(item => {
      const unlocked = !isParent && !!snap.myUnlocks[item.id];
      const equipped = !isParent && (
        (item.slot === 'frame' && snap.myPrefs.activeFrame === item.value) ||
        (item.slot === 'theme' && snap.myPrefs.activeTheme === item.value) ||
        (item.slot === 'title' && snap.myPrefs.activeTitle === item.value)
      );
      const card = el('div', { class: 'action-card' }, [
        el('div', { class: 'action-top' }, [
          el('span', { class: 'action-ico', text: item.icon }),
          el('div', { class: 'action-info' }, [
            el('b', { text: item.title }),
            el('small', { text: `In-app ${item.slot} · ${item.costPoints} pts` })
          ]),
          unlocked ? el('span', { class: 'chip chip-ok', text: equipped ? 'Equipped' : 'Unlocked' }) : null
        ])
      ]);
      if (!isParent) {
        if (!unlocked) {
          card.appendChild(el('button', {
            type: 'button',
            class: 'btn btn-primary',
            text: `Unlock (${item.costPoints} pts)`,
            onclick: () => actions.unlockInApp(item)
          }));
        } else {
          card.appendChild(el('button', {
            type: 'button',
            class: 'btn btn-ghost',
            text: equipped ? 'Take off' : 'Equip now',
            onclick: () => actions.toggleEquip(item, equipped)
          }));
        }
      }
      inAppGrid.appendChild(card);
    });

    const myRealPending = new Set();
    if (!isParent && profile) {
      (snap.visibleRequests[profile.kidId] || []).filter(r => r.status === 'pending' && r.kind === 'real_reward' && r.catalogId)
        .forEach(r => myRealPending.add(r.catalogId));
    }

    const realGrid = el('div', { class: 'cards-2' });
    real.forEach(item => {
      const pending = myRealPending.has(item.id);
      const canAfford = myPoints >= item.costPoints;
      const card = el('div', { class: 'action-card' + (pending ? ' waiting' : '') }, [
        el('div', { class: 'action-top' }, [
          el('span', { class: 'action-ico', text: item.icon }),
          el('div', { class: 'action-info' }, [
            el('b', { text: item.title }),
            el('small', { text: `Real reward · ${item.costPoints} pts · needs Daddy` })
          ]),
          pending ? el('span', { class: 'chip chip-pending', text: 'Asked Daddy ⏳' }) : null
        ])
      ]);
      if (!isParent) {
        card.appendChild(el('button', {
          type: 'button',
          class: canAfford && !pending ? 'btn btn-primary' : 'btn btn-ghost',
          disabled: pending || !canAfford,
          text: pending ? 'Waiting for Daddy' : (canAfford ? 'Ask Daddy for this' : `Need ${item.costPoints - myPoints} more pts`),
          onclick: () => actions.requestRealReward(item)
        }));
      }
      realGrid.appendChild(card);
    });

    return el('div', { class: 'col-stack' }, [
      moneyCard,
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: '✨ Daily In-App Unlocks' }),
          el('span', { class: 'card-meta', text: 'Instant cosmetic upgrades' })
        ]),
        inAppGrid
      ]),
      el('section', { class: 'card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: '🎉 Real Rewards' }),
          el('span', { class: 'chip chip-pending', text: 'Daddy approves first' })
        ]),
        realGrid
      ])
    ]);
  }

  function renderDaddyDesk(snap, uiState, actions) {
    if (!snap.isParent) {
      return el('section', { class: 'card' }, [
        el('h2', { class: 'card-title', text: '🔒 Daddy’s Desk' }),
        el('p', { class: 'empty', text: 'Parent access required.' })
      ]);
    }

    // 1. Approval Queue
    const qList = el('div', { class: 'list' });
    if (!snap.pendingForDad.length) {
      qList.appendChild(el('p', { class: 'empty', text: 'No pending approvals right now. Nice!' }));
    } else {
      snap.pendingForDad.forEach(req => {
        const kid = snap.kids.find(k => k.kidId === req.kidId);
        const reasonInput = el('input', {
          type: 'text',
          placeholder: 'Optional reason if sending back…',
          maxlength: '160',
          style: { width: '100%', minHeight: '38px', padding: '0 10px', borderRadius: '10px', border: '1px solid var(--line)', background: 'var(--bg)' }
        });
        const quickChips = el('div', { class: 'reason-chips' },
          ['Almost done', 'Check again', 'Let’s do it together'].map(txt => el('button', {
            type: 'button',
            class: 'pill-btn',
            text: txt,
            onclick: () => { reasonInput.value = txt; }
          }))
        );
        const label = req.kind === 'real_reward'
          ? `Redeem for ${req.costPoints} pts`
          : `+${req.suggestedPoints} pts` + (req.cents > 0 ? ` · ${formatMoney(req.cents)}` : '');

        qList.appendChild(el('div', { class: 'action-card waiting', 'data-req-id': req.id }, [
          el('div', { class: 'action-top' }, [
            kid ? avatarNode(kid, 'sm') : null,
            el('div', { class: 'action-info' }, [
              el('b', { text: `${kid ? kid.name : req.kidId}: ${req.title}` }),
              el('small', { text: `${req.kind.replace('_', ' ')} · ${label}${req.note ? ` · "${req.note}"` : ''}` })
            ]),
            el('span', { class: 'chip chip-pending', text: 'Pending' })
          ]),
          quickChips,
          reasonInput,
          el('div', { class: 'row-actions' }, [
            el('button', {
              type: 'button',
              class: 'btn btn-ok',
              text: req.kind === 'real_reward' ? 'Approve Reward' : 'Approve & Award',
              onclick: () => actions.approve(req.kidId, req.id, req.suggestedPoints, req.cents)
            }),
            el('button', {
              type: 'button',
              class: 'btn btn-danger',
              text: 'Send back',
              onclick: () => actions.decline(req.kidId, req.id, reasonInput.value.trim() || 'Let’s double check this one')
            })
          ])
        ]));
      });
    }

    // 2. Team Goal & Add Chore
    const tgTitle = el('input', { type: 'text', value: snap.teamGoal.title, maxlength: '100' });
    const tgTarget = el('input', { type: 'number', value: String(snap.teamGoal.targetPoints), min: '10', max: '100000' });
    const tgReward = el('input', { type: 'text', value: snap.teamGoal.rewardText, maxlength: '120' });
    const tgForm = el('form', {
      onsubmit: e => {
        e.preventDefault();
        actions.updateTeamGoal({ title: tgTitle.value, targetPoints: Number(tgTarget.value), rewardText: tgReward.value });
      }
    }, [
      el('div', { class: 'field' }, [el('label', { text: 'Team goal title' }), tgTitle]),
      el('div', { class: 'field' }, [el('label', { text: 'Target points' }), tgTarget]),
      el('div', { class: 'field' }, [el('label', { text: 'Reward' }), tgReward]),
      el('button', { type: 'submit', class: 'btn btn-primary', text: 'Save team goal' })
    ]);

    const chTitle = el('input', { type: 'text', placeholder: 'e.g., Fold laundry', maxlength: '80', required: true });
    const chPts = el('input', { type: 'number', value: '20', min: '5', max: '500' });
    const chCents = el('input', { type: 'number', value: '150', min: '0', max: '10000' });
    const chForm = el('form', {
      onsubmit: async e => {
        e.preventDefault();
        if (!chTitle.value.trim()) return;
        await actions.addChore({ title: chTitle.value, icon: '✨', points: Number(chPts.value), cents: Number(chCents.value) });
        chTitle.value = '';
      }
    }, [
      el('div', { class: 'field' }, [el('label', { text: 'New chore name' }), chTitle]),
      el('div', { class: 'cards-2' }, [
        el('div', { class: 'field' }, [el('label', { text: 'Points' }), chPts]),
        el('div', { class: 'field' }, [el('label', { text: 'Cents (optional)' }), chCents])
      ]),
      el('button', { type: 'submit', class: 'btn', text: 'Add chore to list' })
    ]);

    // 3. Parent-Private Vault (blocked for kids at rule layer)
    const vaultCard = el('section', { class: 'card', 'data-testid': 'parent-vault-card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '🛡️ Parent-Private Vault' }),
        el('span', { class: 'chip chip-ok', text: 'Dad-only node' })
      ]),
      el('div', { class: 'vault-box' }, [
        el('p', { style: { margin: '0 0 6px' }, text: 'Stored at fourElements/parentPrivate/ — server rules block all kid accounts.' }),
        el('div', { text: snap.parentPrivate ? snap.parentPrivate.custodyNote : 'No private notes loaded.' }),
        el('div', { style: { marginTop: '4px' }, text: snap.parentPrivate ? snap.parentPrivate.financeNote : '' }),
        el('div', { style: { marginTop: '8px' } }, [
          el('strong', { text: 'Private kid balances: ' }),
          ...snap.kids.map(k => el('span', { class: 'chip', style: { marginLeft: '6px' }, text: `${k.name} ${formatMoney(snap.kidBalances[k.kidId] || 0)}` }))
        ])
      ])
    ]);

    // 4. MM..HOME Carry-Over Dry-Run Tool
    const jsonBox = el('textarea', {
      placeholder: 'Paste an MM..HOME JSON export here to preview exact carry-over & stripped parent-private keys (dry-run only — changes nothing).',
      'aria-label': 'MM..HOME JSON export for dry-run preview'
    });
    const fileInput = el('input', {
      type: 'file',
      accept: '.json,application/json',
      onchange: async e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        jsonBox.value = await f.text();
      }
    });
    const outPre = el('pre', {
      style: {
        margin: '10px 0 0',
        padding: '10px',
        borderRadius: '10px',
        background: 'var(--bg)',
        border: '1px solid var(--line)',
        fontSize: '12px',
        fontFamily: 'var(--mono)',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere'
      },
      hidden: !uiState.migrationPreview,
      text: uiState.migrationPreview || ''
    });

    const migrateCard = el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('h2', { class: 'card-title', text: '📦 MM..HOME Carry-Over Dry-Run' }),
        el('span', { class: 'chip', text: 'Read-only preview' })
      ]),
      el('div', { class: 'field' }, [el('label', { text: 'Choose MM JSON file' }), fileInput]),
      el('div', { class: 'field' }, [el('label', { text: 'Or paste JSON' }), jsonBox]),
      el('button', {
        type: 'button',
        class: 'btn',
        text: 'Preview carry-over',
        onclick: () => {
          try {
            const parsed = JSON.parse(jsonBox.value || '{}');
            const res = Migrate.convertMmExportTo4e(parsed);
            actions.setMigrationPreview(JSON.stringify(res.summary, null, 2));
          } catch {
            actions.setMigrationPreview('Invalid JSON — paste a valid MM..HOME export file.');
          }
        }
      }),
      outPre
    ]);

    return el('div', { class: 'col-stack' }, [
      el('section', { class: 'card', 'data-testid': 'approval-queue-card' }, [
        el('div', { class: 'card-head' }, [
          el('h2', { class: 'card-title', text: '✅ Approval Queue' }),
          el('span', { class: 'card-meta', text: `${snap.pendingForDad.length} waiting` })
        ]),
        qList
      ]),
      vaultCard,
      el('div', { class: 'cards-2' }, [
        el('section', { class: 'card' }, [el('div', { class: 'card-head' }, [el('h2', { class: 'card-title', text: '🏆 Edit Team Goal' })]), tgForm]),
        el('section', { class: 'card' }, [el('div', { class: 'card-head' }, [el('h2', { class: 'card-title', text: '🧹 Add Chore' })]), chForm])
      ]),
      migrateCard
    ]);
  }

  function renderApp(rootNode, snap, uiState, actions, gameMountRef) {
    rootNode.innerHTML = '';

    // Live signed-out or unauthorized screen
    if (snap.mode === 'live' && !snap.profile) {
      const card = el('section', { class: 'card auth-card' }, [
        el('div', { class: 'brand-mark', style: { margin: '0 auto', width: '56px', height: '56px', fontSize: '20px' }, text: '4e' }),
        el('h1', { text: '4Elements Family' }),
        el('p', { text: snap.liveStatus || 'Sign in with your Google account to open your profile.' }),
        el('div', { class: 'row-actions', style: { justifyContent: 'center' } }, [
          el('button', { type: 'button', class: 'btn btn-primary', disabled: !snap.liveReady, text: 'Sign in with Google', onclick: actions.signIn }),
          snap.activeUid ? el('button', { type: 'button', class: 'btn btn-ghost', text: 'Sign out', onclick: actions.signOut }) : null
        ]),
        el('p', { class: 'foot-note', style: { marginTop: '18px' } }, [
          el('a', { href: './', text: 'Open sample demo mode' })
        ])
      ]);
      rootNode.appendChild(card);
      return;
    }

    const whoCard = renderWhoCard(snap, actions);
    if (whoCard) rootNode.appendChild(whoCard);

    if (uiState.tab === 'shop') {
      rootNode.appendChild(renderShoppingCard(snap, uiState, actions, true));
    } else if (uiState.tab === 'play') {
      rootNode.appendChild(renderPlayView(snap, uiState, actions, gameMountRef));
    } else if (uiState.tab === 'rewards') {
      rootNode.appendChild(renderRewardsView(snap, actions));
    } else if (uiState.tab === 'daddy') {
      rootNode.appendChild(renderDaddyDesk(snap, uiState, actions));
    } else {
      // Home bento grid: phone orders Hero -> Goals -> Shopping -> Team -> Calendar;
      // 24-inch touchscreen displays all 3 columns side by side.
      const heroEl = renderHeroCard(snap, actions); heroEl.classList.add('home-hero-slot');
      const teamEl = renderTeamCard(snap); teamEl.classList.add('home-team-slot');
      const goalsEl = renderGoalsCard(snap, uiState, actions); goalsEl.classList.add('home-goals-slot');
      const calEl = renderCalendarCard(snap); calEl.classList.add('home-cal-slot');
      const shopEl = renderShoppingCard(snap, uiState, actions, false); shopEl.classList.add('home-shop-slot');
      const colLeft = el('div', { class: 'col-stack home-col' }, [heroEl, teamEl]);
      const colCenter = el('div', { class: 'col-stack home-col' }, [goalsEl, calEl]);
      const colRight = el('div', { class: 'col-stack home-col' }, [shopEl]);
      rootNode.appendChild(el('div', { class: 'grid-home' }, [colLeft, colCenter, colRight]));
    }

    const foot = el('footer', { class: 'foot-note' }, [
      el('span', { text: snap.mode === 'demo' ? 'Demo mode with made-up sample data · ' : 'Live mode · ' }),
      snap.mode === 'demo' ? el('button', {
        type: 'button',
        class: 'btn btn-sm btn-ghost',
        style: { padding: '2px 10px', minHeight: '28px', fontSize: '11px' },
        text: 'Reset sample data',
        onclick: () => actions.resetDemo()
      }) : el('button', {
        type: 'button',
        class: 'btn btn-sm btn-ghost',
        style: { padding: '2px 10px', minHeight: '28px', fontSize: '11px' },
        text: 'Sign out',
        onclick: actions.signOut
      }),
      document.createTextNode(' · '),
      el('a', { href: './map/', text: 'Project map' })
    ]);
    rootNode.appendChild(foot);
  }

  return { renderApp, dayCountdownState, formatMoney };
});
