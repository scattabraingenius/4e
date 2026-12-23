# 4e Family Site — Implementation Plan

**Status:** Slice 1 published to `main` for testing at `https://scattabraingenius.github.io/4e/` (demo mode by default with made-up sample data; `?live=1` connects to Firebase once rules & `directory/` are deployed; `/mm/` and `/s2g/` untouched).

## 1. Which Firebase project `/4e` uses

- **Choice:** Reuse **`family-planner-ccafc`** (Firebase Realtime Database, Spark Free Tier, \$0/month) under a new sibling root **`fourElements/`**.
- **Why:**
  - All four Google accounts (Daddy, Bella, Abby, Ariel) and `scattabraingenius.github.io` are already authorized on `family-planner-ccafc`.
  - `/mm/` (`planners/ccafc-home`) stays intact and running during the pilot — zero disruption, zero double-entry migration risk.
  - One unified [`database.rules.json`](./database.rules.json) locks down `/s2g/` (`planners/the-grind-scattabrain-2026`), `/mm/`, and `/4e/` together.
- **Old prototype (`fourelementsphone`):** `https://fourelementsphone.web.app/` uses a separate Firestore project (`fourelementsphone`) with no RTDB and no live family data. It is left untouched. `map/` in this repo is also preserved so `/4e/map/` keeps working.
- **`/s2g/` isolation:** `/4e/` contains zero links or references to `/s2g/`. At the database layer, `planners/the-grind-scattabrain-2026` is locked to Dad's UID only, backing up S2G's client-side owner gate (`s2g/sync/owner-board.js` and `scattabraingenius.github.io/gate.js`).

## 2. Data layout & server rules

See [`database.rules.json`](./database.rules.json) (strict JSON, no comments). Replace the four placeholder tokens (`__DAD_UID__`, `__BELLA_UID__`, `__ABBY_UID__`, `__ARIEL_UID__`) with real Firebase Auth UIDs in the Firebase Console — **never commit real UIDs or emails to this public repo**.

| Path | Read | Write | Purpose |
| --- | --- | --- | --- |
| `/` (root default) | Deny | Deny | Default-deny posture. |
| `planners/the-grind-scattabrain-2026` | Dad only | Dad only | Locks `/s2g/` against all kid accounts. |
| `planners/ccafc-home` | Household (during pilot) → Dad only after `/mm` redirect | Household (during pilot) → Dad only after `/mm` redirect | Keeps legacy `/mm/` running while piloting `/4e/`. |
| `fourElements/directory/$uid` | Household | Dad only | Maps Google `auth.uid` → `{ kidId, role, name, ageBand, color, element }` (no emails). Live sign-in opens the girl's own profile automatically. |
| `fourElements/parentPrivate` | Dad only | Dad only | Custody schedule, parent finance, clothing settlements, admin notes. Kids receive `PERMISSION_DENIED`. |
| `fourElements/shared/shopping/$itemId` | Household | Household (validated) | Shared shopping list (`id`, `text` 1–120 chars, `got`, `category`, `addedBy`, `updatedAt`). |
| `fourElements/shared/goals/$goalId` | Household | Dad any; kid own goals + toggle `done` on `"all"` goals | Goals for Today. Siblings cannot edit/delete each other's personal goals. |
| `fourElements/shared/daySettings` | Household | Dad only | Shared `dayEndTime` (`HH:MM`) for the live countdown ring. |
| `fourElements/shared/calendar/$eventId` | Household | Dad only | Kid-safe read-only family events mirrored from Google Calendar (Dec 13 decision). |
| `fourElements/shared/choreCatalog/$choreId` | Household | Dad only | Chore definitions (`title`, `icon`, `points`, `cents`, `active`). |
| `fourElements/shared/rewardCatalog/$rewardId` | Household | Dad only | Rewards (`kind`: `"in_app"` or `"real"`, `costPoints`, `active`). |
| `fourElements/shared/teamGoal` | Household | Dad only | Shared household point goal (`title`, `targetPoints`, `rewardText`). Progress is computed from verified points. |
| `fourElements/publicActivity/$kidId/checkIns/$dateKey` + `checkInGuard` | Household | Owning kid create-only (`points == 10`, `createdAt == now`, atomic strictly-increasing date + 12h cooldown) | Daily check-in streak & points. |
| `fourElements/publicActivity/$kidId/dailyPuzzles/$dateKey` + `puzzleGuard` | Household | Owning kid create-only (`points == 15`, `createdAt == now`, atomic strictly-increasing date + 12h cooldown) | Daily mini-game bonus once per day. |
| `fourElements/publicActivity/$kidId/approvedPoints/$entryId` | Household | Dad only | Approved chore, grade/test, helping, bonus, and redeemed-reward point entries. Drives leaderboard & team goal without exposing money. |
| `fourElements/awards/$kidId/moneyLedger/$entryId` | Dad + owning kid only | Dad only | Private dollar balance ledger (siblings cannot read each other's money). |
| `fourElements/requests/$kidId/$reqId` | Dad + owning kid only | Owning kid create/delete `"pending"` only; Dad approve/decline | Chore, grade/test, helping, and real-reward requests. Kid can never set `status` to `"approved"` or `"declined"`. |
| `fourElements/kids/$kidUid/inAppUnlocks/$itemId` | Dad + owning kid only | Owning kid create-only **strictly when `rewardCatalog/$itemId/kind == "in_app"` and `active == true`** | Daily in-app frames, themes, badges, titles. Real rewards are blocked here by server rules. |
| `fourElements/kids/$kidUid/prefs` | Dad + owning kid only | Dad + owning kid | Equipped theme/frame/title and sound preference. |

> **Note on in-app point deduction:** Real-world rewards require Dad's approval and write a negative `approvedPoints` entry on approval. Purely client-triggered `inAppUnlocks` cannot be summed safely across an unbounded list without a server-side Cloud Function (Blaze tier); RTDB rules strictly prevent unlocking `"real"` rewards or overwriting catalog prices. Adding a Cloud Function or Dad-controlled balance counter is optional in Slice 2.

## 3. Carry-over from `/mm/` & Google Calendar

- `/mm/` keeps working untouched at `https://scattabraingenius.github.io/mm/` until `/4e/` is approved in live daily use.
- [`js/mm-migrate.js`](./js/mm-migrate.js) converts an MM JSON export into deterministic, idempotent `fourElements/` records (`mm_shop_<id>`, `mm_goal_<id>`, `mm_chore_<id>`, `mm_carryover_<kidId>`). Running it twice never duplicates records.
- Parent-private and legacy keys are **explicitly stripped**: `custodyDays`, `clothingPurchases`, `clothingWalletLedger`, `clothingSettlements`, `notes`, `beforeYouLeave`, `importantDates`, `calendarExclusions`, `places`, `homeGameEvents`, `homeGameSettings`.
- Money carryover sums only `status === "approved"` ledger rows in integer cents into one `mm_carryover_<kidId>` entry per girl; pending/declined rows are ignored.
- **Family events source of truth (Dec 13 decision):** Google Calendar. Slice 1 renders kid-safe read-only `fourElements/shared/calendar/` records with a `"Last synced / stale"` badge.

## 4. Release slices

- **Slice 1 (this branch — built & testable in demo mode):**
  - Neon `"Who is here?"` aesthetic (SVG elemental badges, no real photos in public repo) + automatic profile routing in live mode.
  - Phone-first (`390×844`) and 24-inch touchscreen (`1920×1080`) layouts, with **Ariel Mode** (9 yo: larger buttons, bigger visuals, fewer words).
  - **Shopping List** (quick-add, inline edit, check-off chime, category filter, Clear got).
  - **Goals for Today** (household + personal, live end-of-day countdown ring, inline edit, check-off chime + Undo).
  - Daily Check-In streak (`+10 pts`), **Element Spark** age-scaled daily mini-game (`+15 pts`), chore/grade/helping submission (`"Waiting for Daddy"` with Undo), in-app unlockable frames/themes, real-reward requests, Team Goal + Sibling Leaderboard (points only, no dollars).
  - **Daddy's Desk**: Approval queue with quick decline reasons, chore/team-goal editor, `parentPrivate` vault demo, and MM JSON carry-over dry-run preview.
  - Complete `database.rules.json` + automated security, S2G isolation, migration, and Playwright UI tests.
- **Slice 2 (after Scatta approves & deploys rules):**
  - Flip live mode default with real `directory/` mappings, upload private avatars to Firebase Storage (post-auth, never in public repo), and add PWA service-worker shell caching for instant phone loads.
- **Slice 3 (Calendar sync):**
  - Read-only Google Calendar sync from one dedicated private Family calendar (`calendar.events.owned.readonly`) into `fourElements/shared/calendar/`, showing stale state when overdue.
- **Slice 4 (Cutover):**
  - Lock `planners/ccafc-home` to Dad-only archive, run final verified carry-over, and point `/mm/` to `/4e/` only after the family confirms `/4e/` works daily.
