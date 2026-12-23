# Changelog

## 2026-12-23 — Published Slice 1 test build live to `/4e/` (`main`)

- **Task:** Merge `feat/4e-kids-first-v1` into `main` (approved by Scatta) so GitHub Pages deploys the S2G-aligned Slice 1 test build to `https://scattabraingenius.github.io/4e/`.
- **Agent / tool:** Antigravity (remote session) for Scatta.
- **What changed:** Updated status lines in [`README.md`](./README.md) and [`PLAN.md`](./PLAN.md), fast-forward merged `feat/4e-kids-first-v1` into `main`, and pushed `main`. Demo mode remains the default (`?live=1` connects to Firebase once rules and `fourElements/directory/` are published). `/4e/map/`, `/mm/`, `/s2g/`, and `scattabraingenius.github.io` remain untouched.
- **Verification:** Re-ran `security-rules.test.cjs`, `s2g-isolation.test.cjs`, and `mm-migrate.test.cjs`, then verified GitHub Pages build and live HTTP 200 responses for `/4e/` and `/4e/map/`.
- **Still open / next step:** Test live `/4e/` on phone and 24-inch PC; deploy `database.rules.json` with real UIDs and seed `fourElements/directory/` before testing `?live=1` sign-in.

## 2026-12-23 — S2G-aligned visual restyle with rose-pink hints (`feat/4e-kids-first-v1`)

- **Task:** Restyle `/4e` to match S2G Tracker / Studio Desk / Roster surfaces and typography (bigger, cleaner semibold weights, `.card-head` header strips, recessed `#110b1c` wells, compact right-aligned buttons) with subtle rose-pink accents instead of full-width hot-pink buttons.
- **Agent / tool:** Antigravity (remote session) for Scatta.
- **What changed:**
  - [`styles.css`](./styles.css): Switched to S2G dark-indigo palette (`#0c0814` canvas, `#150f22` panels, `#1b1430` lift, `#110b1c` wells, `#2b2142`/`#3a2d58` borders, `#efeafd` text) with soft violet + rose-pink (`#f472b6`/`#f9a8d4`) hints; bigger base font (`16px` standard, `18px` Ariel `young`) with 600–650 semibold weights and tabular mono numbers; removed all full-width bright pink buttons; added `.btn-accent` (dark plum with soft pink border) for horizontal chore/reward/add buttons; kept S2G violet `.btn-primary` only for Check-In, Sign-In, and main submits; constrained `.game-wrap` daily puzzle grid (`max-width: 480px`) and added side-by-side `.play-top-grid`; fixed narrow-phone header spacing (`<=768px` hides full weekday/date and seconds so clock, `DEMO`, points, and sound button never overlap).
  - [`index.html`](./index.html) & [`js/app.js`](./js/app.js): Updated top bar clock to S2G's side-by-side clock + full weekday/date layout (`Wednesday` / `December 23, 2026`).
  - [`js/ui.js`](./js/ui.js): Added `cardShell()` wrapper (`.card-head` strip + `.card-body`), hero `.glow-dot` eyebrow, horizontal Roster-style chore/reward cards with lavender `+pts` and mint `$` chips plus compact right-aligned `.btn-accent` actions, and `.play-top-grid` placing daily puzzle beside the Log Grade/Helping form.
  - [`tests/ui-browser.py`](./tests/ui-browser.py): Added `desktop-bella-play.png` and `desktop-bella-rewards.png` captures.
- **Verification (all passed):**
  - `node tests/security-rules.test.cjs`: 29 passed, 0 failed.
  - `node tests/s2g-isolation.test.cjs`: 6 passed, 0 failed.
  - `node tests/mm-migrate.test.cjs`: 5 passed, 0 failed.
  - `python3 tests/ui-browser.py`: ALL phone (`390×844`) + 24-inch (`1920×1080`) + security + approval checks passed; visually inspected desktop Home/Play/Rewards and phone Bella/Ariel screenshots (caught and fixed narrow-phone weekday/DEMO pill overlap).
  - Standalone `4e-preview.html` smoke test: loaded with 0 console/page errors.
- **Still open / next step:** Pausing for Scatta's feedback on the restyled look and which features to keep/drop/change before building Slice 2 or merging to `main`.

## 2026-12-23 — Slice 1: Kids-first 4e plan, rules, and demo build (`feat/4e-kids-first-v1`)

- **Task:** Rebuild `/4e` from the ground up as a kids-first family web app replacing `/mm`, prioritizing Shopping List and Goals for Today alongside daily check-in streaks, age-scaled mini-game, chores/grades/helping approvals, in-app unlocks, real rewards, team goal, and sibling leaderboard.
- **Agent / tool:** Antigravity (remote session) on behalf of Scatta; handoff from Switchboard (`20261223-16-33 4e Antigravity Build.md`).
- **Branch:** `feat/4e-kids-first-v1` (branched from `main` at `8523225`; `main` and `map/` untouched).
- **What changed:**
  - Added [`PLAN.md`](./PLAN.md) settling Firebase project (`family-planner-ccafc`, new `fourElements/` root, `/s2g/` locked), data layout & rules, MM..HOME carry-over + Google Calendar read-only source, and slices 1–4.
  - Added [`database.rules.json`](./database.rules.json) (strict JSON, placeholder UIDs only): default-deny root; locks `planners/the-grind-scattabrain-2026` and `fourElements/parentPrivate` to Dad; restricts `moneyLedger` and `requests` to Dad + owning kid; blocks kid self-approval and inflating daily check-in/puzzle points (atomic date + 12h guard); restricts `inAppUnlocks` to active `kind == "in_app"` catalog items only.
  - Added [`js/mm-migrate.js`](./js/mm-migrate.js) for idempotent carry-over of shopping, goals, day end time, chores, and approved balances while stripping `custodyDays`, clothing settlements, notes, and internal MM calendar items.
  - Built static zero-build app: [`index.html`](./index.html), [`styles.css`](./styles.css), [`manifest.webmanifest`](./manifest.webmanifest), [`js/config.js`](./js/config.js), [`js/rules-model.js`](./js/rules-model.js), [`js/store.js`](./js/store.js), [`js/minigame.js`](./js/minigame.js), [`js/ui.js`](./js/ui.js), [`js/app.js`](./js/app.js).
  - Added [`README.md`](./README.md) and test suite under `tests/` (results updated after running tests below).
- **Privacy / safety:** Public repo contains zero real family photos, zero emails, zero real UIDs, zero secrets, and zero links to `/s2g/`. Demo mode runs locally with made-up sample data.
- **Verification (all passed):**
  - `node tests/security-rules.test.cjs`: 29 passed, 0 failed.
  - `node tests/s2g-isolation.test.cjs`: 6 passed, 0 failed (verifies zero `/s2g` links, zero emails/photos/secrets, preserved `map/`, and S2G `owner-board.js` SHA-256 rejection of kid UIDs).
  - `node tests/mm-migrate.test.cjs`: 5 passed, 0 failed (idempotent carry-over and complete stripping of custody & parent-private keys).
  - `tests/security-rules-emulator.test.cjs` via live Firebase RTDB Emulator (`firebase-tools@13.35.1`, OpenJDK 21; `v16.0.1` required Java 25+): 21 passed, 0 failed. Emulator caught and fixed missing explicit child validate keys alongside `"$other": { ".validate": false }` in `checkIns/$dateKey` (`points`, `createdAt`), `dailyPuzzles/$dateKey` (`points`, `createdAt`), and `inAppUnlocks/$itemId` (`itemId`, `unlockedAt`).
  - `python3 tests/ui-browser.py` (Chromium Playwright): phone `390×844` and 24-inch `1920×1080` layouts, zero console/page errors, zero horizontal overflow, reload persistence, Ariel `young` mode (`>=56px` touch target), Element Spark mini-game (`+15 pts`), chore approval flow, in-browser `PERMISSION_DENIED` security probes, and visual inspection of 4 screenshots passed (fixed CSS custom property assignment via `style.setProperty`, mobile-first Goals/Shop ordering, and `.toast` wrapping/reset).
  - Left `main`, `map/`, `/s2g`, `/mm`, and `scattabraingenius.github.io` untouched.
- **Still open / next step:**
  - Scatta review of preview & `PLAN.md`.
  - Deploying `database.rules.json` with real Auth UIDs in Firebase Console and seeding `fourElements/directory/`.
  - Slice 2: live mode default, private post-auth avatars in Firebase Storage, PWA service worker.
  - Slice 3: read-only Google Calendar sync into `fourElements/shared/calendar/`.
  - Slice 4: final MM carry-over and `/mm/` → `/4e/` redirect only after live daily acceptance.
