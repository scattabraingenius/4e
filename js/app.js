/* App bootstrap, live clock, celebration sparks, toast with Undo, and event wiring. */
(function () {
  'use strict';

  const Cfg = window.FourEConfig;
  const StoreMod = window.FourEStore;
  const UI = window.FourEUI;
  const Minigame = window.FourEMinigame;

  const uiState = {
    tab: 'home',
    shopFilter: 'all',
    editingShopId: null,
    editingGoalId: null,
    migrationPreview: ''
  };

  let toastTimer = null;
  let gameCtrl = null;
  const gameMountRef = { el: null };

  const store = StoreMod.createStore(renderAll);

  function showToast(message, undoLabel, onUndo) {
    const t = document.getElementById('toast');
    if (!t) return;
    clearTimeout(toastTimer);
    t.innerHTML = '';
    t.appendChild(document.createTextNode(message));
    if (undoLabel && typeof onUndo === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = undoLabel;
      btn.addEventListener('click', async () => {
        t.hidden = true;
        await onUndo();
      });
      t.appendChild(btn);
    }
    t.hidden = false;
    toastTimer = setTimeout(() => { t.hidden = true; }, undoLabel ? 5500 : 3200);
  }

  function burstSparks(color) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.getElementById('sparkLayer');
    if (!layer) return;
    const cx = window.innerWidth / 2;
    const cy = Math.min(280, window.innerHeight * 0.35);
    const palette = [color || '#f43f97', '#a855f7', '#38bdf8', '#fbbf24', '#34d399'];
    for (let i = 0; i < 18; i++) {
      const dot = document.createElement('span');
      dot.className = 'spark';
      const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.25;
      const dist = 70 + Math.random() * 110;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.background = palette[i % palette.length];
      dot.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      dot.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      layer.appendChild(dot);
      setTimeout(() => dot.remove(), 900);
    }
  }

  function navItems(snap) {
    const items = [
      { id: 'home', label: 'Home', ico: '🏠' },
      { id: 'shop', label: 'Shop', ico: '🛒', badge: snap.shopping.filter(s => !s.got).length || 0 },
      { id: 'play', label: 'Play', ico: '🎮' },
      { id: 'rewards', label: 'Rewards', ico: '🎁' }
    ];
    if (snap.isParent) {
      items.push({ id: 'daddy', label: 'Daddy', ico: '✅', badge: snap.pendingForDad.length || 0 });
    }
    return items;
  }

  function renderNav(snap) {
    const items = navItems(snap);
    const desktop = document.getElementById('desktopNav');
    const bottom = document.getElementById('bottomNav');
    const right = document.getElementById('topbarRight');

    if (desktop) {
      desktop.innerHTML = '';
      if (snap.profile) {
        items.forEach(it => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.nav = it.id;
          if (uiState.tab === it.id) btn.setAttribute('aria-current', 'page');
          btn.textContent = `${it.ico} ${it.label}` + (it.badge ? ` (${it.badge})` : '');
          btn.addEventListener('click', () => actions.setTab(it.id));
          desktop.appendChild(btn);
        });
      }
    }

    if (bottom) {
      bottom.innerHTML = '';
      if (!snap.profile) {
        bottom.hidden = true;
      } else {
        bottom.hidden = false;
        items.forEach(it => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.nav = it.id;
          if (uiState.tab === it.id) btn.setAttribute('aria-current', 'page');
          const ico = document.createElement('span');
          ico.className = 'bn-ico';
          ico.textContent = it.ico;
          const lbl = document.createElement('span');
          lbl.textContent = it.label;
          btn.append(ico, lbl);
          if (it.badge > 0) {
            const dot = document.createElement('span');
            dot.className = 'nav-dot';
            dot.textContent = String(it.badge);
            btn.appendChild(dot);
          }
          btn.addEventListener('click', () => actions.setTab(it.id));
          bottom.appendChild(btn);
        });
      }
    }

    if (right) {
      right.innerHTML = '';
      if (snap.mode === 'demo') {
        const pill = document.createElement('span');
        pill.className = 'mode-pill';
        pill.textContent = 'DEMO';
        right.appendChild(pill);
      }
      if (snap.profile && !snap.isParent && snap.myStats) {
        const pts = document.createElement('span');
        pts.className = 'pts-pill';
        pts.textContent = `⭐ ${snap.myStats.points} pts`;
        right.appendChild(pts);
      }
      if (snap.profile) {
        const soundBtn = document.createElement('button');
        soundBtn.type = 'button';
        soundBtn.className = 'icon-btn';
        soundBtn.setAttribute('aria-label', snap.myPrefs.soundEnabled ? 'Mute sound' : 'Turn sound on');
        soundBtn.textContent = snap.myPrefs.soundEnabled ? '🔊' : '🔇';
        soundBtn.addEventListener('click', () => store.updatePrefs({ soundEnabled: !snap.myPrefs.soundEnabled }));
        right.appendChild(soundBtn);
      }
    }
  }

  function applyTheme(snap) {
    const html = document.documentElement;
    if (snap.profile) {
      html.setAttribute('data-person', snap.profile.kidId);
      html.setAttribute('data-age-band', snap.profile.ageBand);
      document.body.setAttribute('data-age-band', snap.profile.ageBand);
    } else {
      html.removeAttribute('data-person');
      html.removeAttribute('data-age-band');
      document.body.removeAttribute('data-age-band');
    }
    if (snap.myPrefs && snap.myPrefs.activeTheme) {
      html.setAttribute('data-theme', snap.myPrefs.activeTheme);
    } else {
      html.removeAttribute('data-theme');
    }
  }

  const actions = {
    setTab(tab) {
      const snap = store.getSnapshot();
      if (tab === 'daddy' && !snap.isParent) return;
      uiState.tab = tab;
      uiState.editingShopId = null;
      uiState.editingGoalId = null;
      renderAll(snap);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    switchProfile(uid) {
      const t = document.getElementById('toast');
      if (t) { clearTimeout(toastTimer); t.hidden = true; }
      store.switchDemoProfile(uid);
      const snap = store.getSnapshot();
      if (!snap.isParent && uiState.tab === 'daddy') uiState.tab = 'home';
      renderAll(snap);
    },
    resetDemo() {
      store.resetDemoData();
      showToast('Sample data reset');
    },
    signIn: () => store.signInGoogle(),
    signOut: () => store.signOutGoogle(),
    setShopFilter(cat) { uiState.shopFilter = cat; renderAll(store.getSnapshot()); },
    setEditingShop(id) { uiState.editingShopId = id; renderAll(store.getSnapshot()); },
    async addShop(text, cat) { await store.addShoppingItem(text, cat); showToast(`Added "${text}"`); },
    async toggleShop(id) {
      const cur = store.getSnapshot().shopping.find(s => s.id === id);
      if (!cur) return;
      await store.updateShoppingItem(id, { got: !cur.got });
    },
    async editShopText(id, text) { await store.updateShoppingItem(id, { text }); showToast('Item saved'); },
    async deleteShop(id) {
      const prev = await store.deleteShoppingItem(id);
      if (prev) showToast(`Removed "${prev.text}"`, 'Undo', () => store.restoreShoppingItem(prev));
    },
    async clearGotShop() {
      const removed = await store.clearGotShopping();
      if (removed.length) {
        showToast(`Cleared ${removed.length} item${removed.length === 1 ? '' : 's'}`, 'Undo', async () => {
          for (const item of removed) await store.restoreShoppingItem(item);
        });
      }
    },
    setEditingGoal(id) { uiState.editingGoalId = id; renderAll(store.getSnapshot()); },
    async addGoal(text, owner) { await store.addGoal(text, owner); showToast('Goal added'); },
    async toggleGoal(id) {
      try {
        const res = await store.toggleGoal(id);
        if (res && res.next.done) showToast('Goal reached! 🎉', 'Undo', () => store.toggleGoal(id));
      } catch (e) { showToast(e.message || 'Blocked'); }
    },
    async editGoalText(id, text) {
      try { await store.editGoalText(id, text); showToast('Goal updated'); }
      catch (e) { showToast(e.message || 'Blocked'); }
    },
    async deleteGoal(id) {
      try {
        const prev = await store.deleteGoal(id);
        if (prev) showToast('Goal removed', 'Undo', () => store.restoreGoal(prev));
      } catch (e) { showToast(e.message || 'Blocked'); }
    },
    async setDayEndTime(hhmm) {
      try { await store.setDayEndTime(hhmm); showToast('Day end time updated'); }
      catch (e) { showToast(e.message || 'Blocked'); }
    },
    async checkIn() {
      try {
        const snap = store.getSnapshot();
        await store.checkInToday();
        burstSparks(snap.profile && snap.profile.color);
        showToast('Checked in! +10 pts 🔥');
      } catch (e) { showToast(e.message || 'Already checked in today'); }
    },
    async submitChore(ch) {
      try {
        const req = await store.submitRequest({
          kind: 'chore', catalogId: ch.id, title: ch.title, note: '', suggestedPoints: ch.points, costPoints: 0, cents: ch.cents
        });
        showToast(`Sent "${ch.title}" to Daddy!`, 'Undo', () => store.undoPendingRequest(req.kidId, req.id));
      } catch (e) { showToast(e.message || 'Could not send'); }
    },
    async submitLog(payload) {
      try {
        const req = await store.submitRequest({
          kind: payload.kind, catalogId: '', title: payload.title, note: payload.note, suggestedPoints: payload.suggestedPoints, costPoints: 0, cents: 0
        });
        showToast('Sent to Daddy for approval!', 'Undo', () => store.undoPendingRequest(req.kidId, req.id));
      } catch (e) { showToast(e.message || 'Could not send'); }
    },
    async undoRequest(kidId, reqId) {
      try { await store.undoPendingRequest(kidId, reqId); showToast('Request undone'); }
      catch (e) { showToast(e.message || 'Cannot undo'); }
    },
    async approve(kidId, reqId, pts, cents) {
      try {
        await store.approveRequest(kidId, reqId, pts, cents);
        burstSparks('#34d399');
        showToast('Approved! Points updated 🎉');
      } catch (e) { showToast(e.message || 'Blocked'); }
    },
    async decline(kidId, reqId, reason) {
      try { await store.declineRequest(kidId, reqId, reason); showToast('Sent back with note'); }
      catch (e) { showToast(e.message || 'Blocked'); }
    },
    async unlockInApp(item) {
      try {
        const snap = store.getSnapshot();
        await store.unlockInAppItem(item.id);
        const patch = {};
        if (item.slot === 'frame') patch.activeFrame = item.value;
        if (item.slot === 'theme') patch.activeTheme = item.value;
        if (item.slot === 'title') patch.activeTitle = item.value;
        if (Object.keys(patch).length) await store.updatePrefs(patch);
        burstSparks(snap.profile && snap.profile.color);
        showToast(`Unlocked ${item.title}! ✨`);
      } catch (e) { showToast(e.message || 'Blocked'); }
    },
    async toggleEquip(item, equipped) {
      const patch = {};
      if (item.slot === 'frame') patch.activeFrame = equipped ? '' : item.value;
      if (item.slot === 'theme') patch.activeTheme = equipped ? '' : item.value;
      if (item.slot === 'title') patch.activeTitle = equipped ? '' : item.value;
      await store.updatePrefs(patch);
      showToast(equipped ? 'Removed' : `Equipped ${item.title}!`);
    },
    async requestRealReward(item) {
      try {
        await store.submitRequest({
          kind: 'real_reward', catalogId: item.id, title: item.title, note: '', suggestedPoints: 0, costPoints: item.costPoints, cents: 0
        });
        showToast(`Asked Daddy for "${item.title}" ⏳`);
      } catch (e) { showToast(e.message || 'Could not send request'); }
    },
    async addChore(payload) {
      try { await store.addChore(payload); showToast('Chore added'); }
      catch (e) { showToast(e.message || 'Blocked'); }
    },
    async updateTeamGoal(payload) {
      try { await store.updateTeamGoal(payload); showToast('Team goal saved'); }
      catch (e) { showToast(e.message || 'Blocked'); }
    },
    setMigrationPreview(text) {
      uiState.migrationPreview = text;
      renderAll(store.getSnapshot());
    }
  };

  function renderAll(snap) {
    applyTheme(snap);
    renderNav(snap);
    gameMountRef.el = null;
    UI.renderApp(document.getElementById('appRoot'), snap, uiState, actions, gameMountRef);
    if (gameMountRef.el && snap.profile) {
      const key = `${snap.profile.kidId}:${snap.today}`;
      if (!gameCtrl || gameCtrl.key !== key || gameCtrl.el !== gameMountRef.el) {
        const ctrl = Minigame.createGameController(gameMountRef.el, {
          onWin: async ({ alreadyClaimed }) => {
            if (!snap.isParent && !alreadyClaimed) {
              try {
                await store.claimDailyPuzzleBonus();
                burstSparks(snap.profile.color);
                showToast('Daily puzzle complete! +15 pts ✨');
              } catch { /* already claimed */ }
            } else {
              burstSparks(snap.profile.color);
              showToast('Matched them all! 🎉');
            }
          }
        });
        ctrl.start(snap.today, snap.profile.ageBand, !!(snap.myStats && snap.myStats.puzzleDoneToday));
        gameCtrl = { key, el: gameMountRef.el, ctrl };
      }
    }
  }

  function tickClock() {
    const now = new Date();
    const h = (now.getHours() % 12) || 12;
    const p = n => String(n).padStart(2, '0');
    const c = document.getElementById('liveClock');
    if (c) {
      c.firstChild.nodeValue = `${h}:${p(now.getMinutes())}`;
      const sec = c.querySelector('.sec');
      if (sec) sec.textContent = `:${p(now.getSeconds())}`;
    }
    const day = document.getElementById('liveDay');
    if (day) day.textContent = now.toLocaleDateString(undefined, { weekday: 'long' });
    const d = document.getElementById('liveDate');
    if (d) d.textContent = now.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

    const cdLabel = document.getElementById('dcLabel');
    if (cdLabel) {
      const cd = UI.dayCountdownState(store.getSnapshot().daySettings.dayEndTime);
      cdLabel.textContent = cd.label;
      const cdTime = document.getElementById('dcTime');
      if (cdTime) cdTime.textContent = cd.text;
      const ring = document.getElementById('dcRing');
      if (ring) ring.style.setProperty('--pct', String(cd.pct));
      const ringText = document.getElementById('dcRingText');
      if (ringText) ringText.textContent = cd.ring;
    }
  }

  // Expose app handle cleanly for inspection and automated browser security checks
  window.FourEApp = { store, actions, uiState, Cfg };

  renderAll(store.getSnapshot());
  tickClock();
  setInterval(tickClock, 1000);
})();
