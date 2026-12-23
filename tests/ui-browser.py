import http.server
import os
import pathlib
import socketserver
import threading
import time
from playwright.sync_api import sync_playwright

REPO = pathlib.Path(__file__).resolve().parents[1]
SHOT_DIR = pathlib.Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/c276c2f5-1aa3-4fc4-8bf6-1c206ea2e813/scratch/shots")
SHOT_DIR.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(REPO), **kwargs)

    def log_message(self, format, *args):
        pass


def start_server():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def assert_no_overflow(page, label):
    dims = page.evaluate("() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })")
    assert dims["sw"] <= dims["cw"], f"{label}: horizontal overflow {dims['sw']} > {dims['cw']}"


def run():
    httpd, port = start_server()
    base = f"http://127.0.0.1:{port}/"
    errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # ---- 1. Phone viewport (390x844): Bella -> Core flows + security blocks ----
            ctx = browser.new_context(viewport={"width": 390, "height": 844})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"phone pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"phone console error: {m.text}") if m.type == "error" else None)

            page.goto(base, wait_until="networkidle")
            page.wait_for_selector('[data-testid="hero-card"]')
            assert_no_overflow(page, "phone-bella-home")

            # Daily check-in streak (+10 pts)
            pts_before = int(page.locator("#heroPts").inner_text().strip())
            page.locator("#checkInBtn").click()
            page.wait_for_timeout(150)
            pts_after = int(page.locator("#heroPts").inner_text().strip())
            assert pts_after == pts_before + 10, f"Expected check-in +10 ({pts_before} -> {pts_after})"
            assert page.locator("#checkInBtn").is_disabled(), "Check-in button must lock after today"

            # Shopping list: add, inline edit, check off, reload persistence, clear got
            page.locator("#shopInputHome").fill("Blueberries")
            page.locator('[data-testid="shopping-card"] button[type="submit"]').click()
            page.wait_for_selector('.item-text:text-is("Blueberries")')
            page.locator('.item-text:text-is("Blueberries")').click()
            page.locator('input.inline-edit').fill("Organic Blueberries")
            page.locator('input.inline-edit').press("Enter")
            page.wait_for_selector('.item-text:text-is("Organic Blueberries")')
            page.locator('button[aria-label="Got Organic Blueberries"]').click()
            page.wait_for_timeout(100)

            # Goals for Today: add and toggle
            page.locator("#goalInput").fill("Finish science notes")
            page.locator('[data-testid="goals-card"] button[type="submit"]').click()
            page.wait_for_selector('.item-text:text-is("Finish science notes")')
            page.locator('button[aria-label="Complete Finish science notes"]').click()
            page.wait_for_timeout(100)

            # Reload persistence
            page.reload(wait_until="networkidle")
            page.wait_for_selector('.item-text:text-is("Organic Blueberries")')
            page.wait_for_selector('.item-text:text-is("Finish science notes")')
            assert page.locator("#checkInBtn").is_disabled(), "Check-in state must persist after reload"
            page.screenshot(path=str(SHOT_DIR / "phone-bella-home.png"), full_page=True)

            # Security check in browser as Bella: parentPrivate, /s2g, sibling money, self-approval MUST throw PERMISSION_DENIED
            sec = page.evaluate("""() => {
              const s = window.FourEApp.store;
              const results = {};
              const tries = [
                ['parentPrivate', () => s.testReadPath('fourElements/parentPrivate')],
                ['s2g', () => s.testReadPath('planners/the-grind-scattabrain-2026')],
                ['abbyMoney', () => s.testReadPath('fourElements/awards/abby/moneyLedger')],
                ['selfApprove', () => s.testWritePath('fourElements/publicActivity/bella/approvedPoints/x', { id: 'x', kind: 'bonus', points: 500, label: 'hack', createdAt: Date.now(), approvedBy: 'dad' })],
                ['unlockRealReward', () => s.testWritePath('fourElements/kids/demo-uid-bella/inAppUnlocks/rw_movie', { itemId: 'rw_movie', unlockedAt: Date.now() })]
              ];
              for (const [k, fn] of tries) {
                try { fn(); results[k] = 'ALLOWED_BAD'; }
                catch (e) { results[k] = e.code || String(e); }
              }
              return results;
            }""")
            for k, v in sec.items():
                assert v == "PERMISSION_DENIED", f"Security probe {k} failed: got {v}"

            # Play tab: Daily Mini-Game (+15 pts once) + Chore submission
            page.locator('#bottomNav button[data-nav="play"]').click()
            page.wait_for_selector('[data-testid="minigame-card"]')
            assert_no_overflow(page, "phone-bella-play")
            # Solve deterministic 8-tile deck cleanly by flipping pairs to learn symbols, then matching them
            age_teen = page.evaluate("() => window.FourEApp.store.getSnapshot().profile.ageBand")
            assert age_teen == "teen"
            today_str = page.evaluate("() => window.FourEApp.store.getSnapshot().today")
            deck = page.evaluate(f"() => window.FourEMinigame.makeDeck('{today_str}', 'teen')")
            assert len(deck) == 8, f"Expected 8 tiles for teen, got {len(deck)}"
            by_sym = {}
            for card in deck:
                by_sym.setdefault(card["sym"], []).append(card["pos"])
            for sym, (pos_a, pos_b) in by_sym.items():
                page.locator(f'#minigameMount .game-tile[data-pos="{pos_a}"]').click()
                page.locator(f'#minigameMount .game-tile[data-pos="{pos_b}"]').click()
                page.wait_for_timeout(80)
            page.wait_for_timeout(200)
            pts_after_game = page.evaluate("() => window.FourEApp.store.getSnapshot().myStats.points")
            assert pts_after_game == pts_after + 15, f"Expected mini-game +15 ({pts_after} -> {pts_after_game})"

            # Chore submission -> Waiting for Daddy (points unchanged)
            page.locator('[data-chore-id="ch_dish"] button').click()
            page.wait_for_selector('[data-chore-id="ch_dish"] .chip-pending')
            pts_after_chore_send = page.evaluate("() => window.FourEApp.store.getSnapshot().myStats.points")
            assert pts_after_chore_send == pts_after_game, "Pending chore must not add points before approval"

            # Rewards tab
            page.locator('#bottomNav button[data-nav="rewards"]').click()
            page.wait_for_selector('[data-testid="my-money-card"]')
            assert_no_overflow(page, "phone-bella-rewards")

            # Switch to Ariel (age 9 young mode) & check larger touch targets
            page.locator('[data-kid-id="ariel"]').click()
            page.locator('#bottomNav button[data-nav="home"]').click()
            page.wait_for_selector('[data-testid="hero-card"]')
            age_band = page.evaluate("() => document.documentElement.getAttribute('data-age-band')")
            assert age_band == "young", f"Expected Ariel ageBand=young, got {age_band}"
            btn_h = page.locator("#checkInBtn").bounding_box()["height"]
            assert btn_h >= 56, f"Expected Ariel check-in button height >= 56px, got {btn_h}"
            assert_no_overflow(page, "phone-ariel-home")
            page.screenshot(path=str(SHOT_DIR / "phone-ariel-home.png"), full_page=True)
            ctx.close()

            # ---- 2. 24-inch Touchscreen PC viewport (1920x1080): Bella -> Daddy Approval ----
            ctx2 = browser.new_context(viewport={"width": 1920, "height": 1080})
            page2 = ctx2.new_page()
            page2.on("pageerror", lambda e: errors.append(f"desk pageerror: {e}"))
            page2.on("console", lambda m: errors.append(f"desk console error: {m.text}") if m.type == "error" else None)

            page2.goto(base, wait_until="networkidle")
            page2.wait_for_selector('[data-testid="hero-card"]')
            assert_no_overflow(page2, "desktop-bella-home")
            page2.screenshot(path=str(SHOT_DIR / "desktop-bella-home.png"), full_page=False)

            # Submit Bella chore on desktop, verify Play & Rewards look + Daddy Desk approval increases Bella's points
            bella_before = page2.evaluate("() => window.FourEApp.store.getSnapshot().leaderboard.find(r => r.kidId === 'bella').points")
            page2.locator('#desktopNav button[data-nav="play"]').click()
            page2.wait_for_selector('[data-testid="minigame-card"]')
            assert_no_overflow(page2, "desktop-bella-play")
            page2.screenshot(path=str(SHOT_DIR / "desktop-bella-play.png"), full_page=True)
            page2.locator('#desktopNav button[data-nav="rewards"]').click()
            page2.wait_for_selector('[data-testid="my-money-card"]')
            assert_no_overflow(page2, "desktop-bella-rewards")
            page2.screenshot(path=str(SHOT_DIR / "desktop-bella-rewards.png"), full_page=True)
            page2.locator('#desktopNav button[data-nav="play"]').click()
            page2.locator('[data-chore-id="ch_dish"] button').click()
            page2.wait_for_selector('[data-chore-id="ch_dish"] .chip-pending')

            page2.locator('[data-kid-id="dad"]').click()
            page2.locator('#desktopNav button[data-nav="daddy"]').click()
            page2.wait_for_selector('[data-testid="approval-queue-card"]')
            page2.wait_for_selector('[data-testid="parent-vault-card"]')
            assert_no_overflow(page2, "desktop-daddy-desk")
            page2.screenshot(path=str(SHOT_DIR / "desktop-daddy-desk.png"), full_page=True)

            # Approve Bella's chore
            bella_row = page2.locator('[data-testid="approval-queue-card"] .action-card', has_text="Bella: Empty dishwasher")
            bella_row.locator('button', has_text="Approve & Award").click()
            page2.wait_for_timeout(150)
            bella_after = page2.evaluate("() => window.FourEApp.store.getSnapshot().leaderboard.find(r => r.kidId === 'bella').points")
            assert bella_after == bella_before + 25, f"Expected Daddy approval +25 ({bella_before} -> {bella_after})"

            ctx2.close()
            browser.close()
    finally:
        httpd.shutdown()

    assert not errors, "Browser errors found:\n" + "\n".join(errors)
    print("ui-browser.py: ALL phone (390x844) + 24-inch (1920x1080) + security + approval checks passed!")


if __name__ == "__main__":
    run()
