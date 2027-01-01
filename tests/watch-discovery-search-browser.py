"""Actual Watch route regressions: desktop/mobile catalog search and local My List.
No external media is played or requested by this test.
"""
import os
from playwright.sync_api import sync_playwright, expect

base = os.environ["LITYFIED_WATCH_APP_LOCAL"].rstrip("/")
key = "lityfied.watchlist.v1"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=["--no-sandbox"])
    for width, height, path in [(1440, 900, "/"), (390, 844, "/watch")]:
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 500, has_touch=width < 500, reduced_motion="reduce")
        outside = []
        errors = []
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        def first_party_only(route):
            if route.request.url.startswith(base + "/") or route.request.url.startswith("blob:"):
                route.continue_()
            else:
                outside.append(route.request.url)
                route.abort()
        page.route("**/*", first_party_only)
        response = page.goto(base + path, wait_until="domcontentloaded")
        assert response.status == 200
        panel = page.locator("#watchlist-app")
        expect(panel).to_be_visible()
        expect(page.locator("#watchlist-picks li")).to_have_count(13)
        expect(page.locator("#watchlist-format option")).to_have_count(5)
        page.locator("#watch-app-shell .watch-app-search").click()
        dialog = page.locator("#watch-app-drawer")
        query = page.locator("#watch-app-query")
        expect(dialog).to_be_visible()
        expect(dialog.locator(".watch-app-matches li")).to_have_count(13)
        query.fill("Donald Hoffman")
        link = dialog.get_by_role("link", name="Donald Hoffman on what reality is")
        expect(link).to_have_attribute("href", "/watch/mindset#donald-hoffman")
        dialog.get_by_role("button", name="Search library").click()
        expect(dialog).to_be_visible()
        expect(link).to_be_focused()
        query.fill("wisdom cinema")
        expect(dialog.locator(".watch-app-matches li")).to_have_count(2)
        query.fill("This screening does not exist")
        expect(dialog.locator(".watch-app-matches li")).to_have_count(0)
        query.fill("Moon")
        dialog.get_by_role("button", name="Search library").click()
        expect(dialog).to_be_hidden()
        expect(page.locator("#library-search")).to_be_focused()
        expect(page.locator("#screening-cards article:visible")).to_have_count(1)
        page.locator("#library-clear").click()
        expect(page.locator("#screening-cards article:visible")).to_have_count(3)
        page.get_by_role("button", name="Add Donald Hoffman on what reality is to watchlist").click()
        page.get_by_role("button", name="Add Cosmic Cycles 4: The Moon to watchlist").click()
        expect(page.locator("#watchlist-saved a")).to_have_count(2)
        assert page.evaluate("(key) => localStorage.getItem(key)", key) is None
        page.locator("#watchlist-remember").check()
        assert set(page.evaluate("(key) => JSON.parse(localStorage.getItem(key)).ids", key)) == {"donald-hoffman", "cosmic-cycles-moon"}
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#watchlist-saved a")).to_have_count(2)
        expect(page.locator("#watchlist-saved").get_by_role("link", name="Donald Hoffman on what reality is")).to_have_attribute("href", "/watch/mindset#donald-hoffman")
        page.locator("#watchlist-format").select_option("interview")
        expect(page.locator("#watchlist-picks li")).to_have_count(6)
        page.locator("#watchlist-format").select_option("wisdom")
        expect(page.locator("#watchlist-picks li")).to_have_count(2)
        page.locator("#watchlist-remember").uncheck()
        assert page.evaluate("(key) => localStorage.getItem(key)", key) is None
        expect(page.locator("#watchlist-saved a")).to_have_count(2)
        page.locator("#watchlist-clear").click()
        expect(page.locator("#watchlist-saved a")).to_have_count(0)
        assert not errors, errors
        assert not outside, outside
        context.close()
        print(f"PASS {width}x{height} {path}: 13 reviewed titles, global search, original NASA filter, opt-in mixed-category My List, reload, filters, opt-out, clear, no external calls", flush=True)
    browser.close()
