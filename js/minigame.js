/* Element Spark — age-scaled daily mini-game/puzzle.
   Ariel (young): 6 tiles (3 big pairs). Abby (tween) & Bella (teen): 8 tiles (4 pairs).
   Deterministic daily shuffle keyed by YYYY-MM-DD so siblings play the same daily puzzle. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FourEMinigame = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  const SYMBOLS = ['🔥', '💧', '⚡', '⭐', '🌙', '🌈', '🎧', '🚀'];

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function makeDeck(dateStr, ageBand) {
    const pairCount = ageBand === 'young' ? 3 : 4;
    let seed = hashSeed(`${dateStr}:${ageBand}`);
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pool = SYMBOLS.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, pairCount);
    const deck = chosen.concat(chosen).map((sym, idx) => ({ idx, sym }));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck.map((card, pos) => ({ pos, sym: card.sym }));
  }

  function createGameController(container, opts) {
    const options = opts || {};
    let state = null;
    let lock = false;

    function start(dateStr, ageBand, alreadyClaimed) {
      const deck = makeDeck(dateStr, ageBand);
      state = {
        dateStr,
        ageBand,
        alreadyClaimed: !!alreadyClaimed,
        deck,
        revealed: [],
        matched: [],
        moves: 0,
        won: false
      };
      render();
    }

    function flip(pos) {
      if (!state || lock || state.won) return;
      if (state.revealed.includes(pos) || state.matched.includes(pos)) return;
      state.revealed.push(pos);
      render();
      if (state.revealed.length === 2) {
        state.moves += 1;
        const [a, b] = state.revealed;
        if (state.deck[a].sym === state.deck[b].sym) {
          state.matched.push(a, b);
          state.revealed = [];
          if (state.matched.length === state.deck.length) {
            state.won = true;
            if (typeof options.onWin === 'function') options.onWin({ moves: state.moves, alreadyClaimed: state.alreadyClaimed });
          }
          render();
        } else {
          lock = true;
          setTimeout(() => {
            if (!state) { lock = false; return; }
            state.revealed = [];
            lock = false;
            render();
          }, 620);
        }
      }
    }

    function render() {
      if (!state || !container) return;
      const isYoung = state.ageBand === 'young';
      const statusText = state.won
        ? (state.alreadyClaimed ? 'You matched them all! (Practice mode — daily +15 pts already claimed)' : 'You won today’s puzzle! +15 pts!')
        : (state.alreadyClaimed ? 'Daily bonus claimed! Practice for fun.' : (isYoung ? 'Tap two cards to match! Win +15 pts' : 'Match all pairs to claim today’s +15 pt bonus.'));

      const gridClass = state.deck.length === 8 ? 'game-grid cols-4' : 'game-grid';
      container.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'card-head';
      head.style.marginBottom = '6px';
      const meta = document.createElement('span');
      meta.className = 'card-meta';
      meta.textContent = `${state.dateStr} · ${state.moves} move${state.moves === 1 ? '' : 's'}`;
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-sm btn-ghost';
      resetBtn.textContent = 'Play again';
      resetBtn.addEventListener('click', () => start(state.dateStr, state.ageBand, state.alreadyClaimed));
      head.append(meta, resetBtn);

      const note = document.createElement('p');
      note.className = state.won ? 'chip chip-ok' : 'empty';
      note.style.margin = '4px 0 8px';
      note.textContent = statusText;

      const grid = document.createElement('div');
      grid.className = gridClass;
      state.deck.forEach(card => {
        const isMatched = state.matched.includes(card.pos);
        const isRev = state.revealed.includes(card.pos) || isMatched;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'game-tile' + (isMatched ? ' matched' : (isRev ? ' revealed' : ''));
        tile.setAttribute('aria-label', isRev ? `Card ${card.sym}` : `Hidden card ${card.pos + 1}`);
        tile.dataset.pos = String(card.pos);
        tile.textContent = isRev ? card.sym : '✦';
        tile.disabled = isMatched;
        tile.addEventListener('click', () => flip(card.pos));
        grid.appendChild(tile);
      });

      container.append(head, note, grid);
    }

    return { start, flip, getState: () => state };
  }

  return { makeDeck, createGameController };
});
