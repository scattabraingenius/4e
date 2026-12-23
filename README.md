# 4Elements Family (`/4e`)

Kids-first family home replacing `/mm/` once approved and verified in daily use.

- **Status:** Slice 1 published to `main` for testing at `https://scattabraingenius.github.io/4e/` in **demo mode by default** (made-up sample data; `?live=1` enables Firebase Auth/RTDB once rules and `fourElements/directory/` are deployed). `/mm/` and `/s2g/` are untouched.
- **Plan & security architecture:** See [`PLAN.md`](./PLAN.md) and [`database.rules.json`](./database.rules.json).
- **Change history:** See [`CHANGELOG.md`](./CHANGELOG.md).
- **Preserved legacy page:** [`map/`](./map/) stays untouched so `/4e/map/` remains available.

## What's in Slice 1

- **Shopping List** (right on Home + full **Shop** tab with category filters): quick-add, inline edit, check-off chime, Clear got, Undo toast.
- **Goals for Today** (right on Home): household + personal goals, live end-of-day countdown ring, inline edit, Undo toast.
- **Kids-first Home** with MM's neon `"Who is here?"` aesthetic (using inline SVG elemental badges — no real family photos in this public repo):
  - **Bella (14)** / **Abby (12)**: full neon theme, 8-card daily Element Spark puzzle.
  - **Ariel (9)**: larger touch targets (`>= 60px`), bigger visuals, calmer labels, 6-card big-tile daily puzzle.
  - Live sign-in (`?live=1`) reads `fourElements/directory/<uid>` and opens each girl's own profile automatically (no PIN picker).
- **Points & Rewards:** Daily check-in streak (`+10 pts`), daily mini-game (`+15 pts` once per day), chore/grade/helping submissions (`"Waiting for Daddy ⏳"` with Undo), instant in-app cosmetic unlocks (frames, themes, titles), real-reward requests requiring Daddy's approval, Team Goal + Sibling Leaderboard (points only — no dollar balances).
- **Daddy's Desk (parent only):** Approval queue with quick decline reasons, chore & team-goal editors, `parentPrivate` vault demo, and read-only MM..HOME JSON carry-over dry-run tool.
- **Strict isolation:** Zero `/s2g/` links, zero real emails, zero real UIDs, zero real family photos.

## Important files

| File | Purpose |
| --- | --- |
| `PLAN.md` | Concise plan covering Firebase choice, rules, MM carry-over, and slices 1–4. |
| `database.rules.json` | Strict Firebase RTDB rules (placeholder UIDs only — replace in Console, never commit real UIDs). |
| `index.html`, `styles.css`, `manifest.webmanifest` | Entry page (with strict CSP), responsive neon styles, and PWA manifest. |
| `js/config.js` | Public Firebase config (`family-planner-ccafc`), SVG badges, and made-up sample data. |
| `js/rules-model.js` | Pure auth model mirroring `database.rules.json` (enforced locally in demo mode). |
| `js/store.js` | Dual demo (`localStorage`) + live (`?live=1` Firebase RTDB) store. |
| `js/minigame.js` | Age-scaled daily **Element Spark** matching puzzle. |
| `js/mm-migrate.js` | Pure, idempotent MM..HOME export converter (strips custody & parent finance keys). |
| `js/ui.js`, `js/app.js` | XSS-safe DOM views, live clock, Undo toast, sparks, and audio chime. |
| `tests/` | Security rules, S2G isolation, migration, and headless browser checks. |

## Run & verify locally

Serve the repo root with any static HTTP server (e.g., `python3 -m http.server 8080`) and open it in a browser. Default opens **demo mode** with made-up sample data; `?live=1` connects to Firebase Auth/RTDB once rules and `fourElements/directory/` are deployed.

```bash
node tests/security-rules.test.cjs
node tests/s2g-isolation.test.cjs
node tests/mm-migrate.test.cjs
python3 tests/ui-browser.py
```

## Before going live (needs Scatta)

1. Review & approve `PLAN.md` and the `feat/4e-kids-first-v1` branch preview.
2. Replace `__DAD_UID__`, `__BELLA_UID__`, `__ABBY_UID__`, `__ARIEL_UID__` in Firebase Console with the real Auth UIDs and deploy `database.rules.json` to `family-planner-ccafc`.
3. Seed `fourElements/directory/<uid>` (without emails), verify with one kid login that `/s2g/` and `parentPrivate` return `PERMISSION_DENIED`.
4. Merge to `main` only after approving live behavior. Keep `/mm/` running with no redirect until `/4e/` is proven in daily use.
