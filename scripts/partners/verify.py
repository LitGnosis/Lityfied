"""Headless Chromium acceptance checks for a running Lityfied build.

Run with a Python environment containing playwright, after npm run build and
npm run start. No drafts are sent and no real applicant information is used.
"""
import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get("PARTNERS_TEST_URL", "http://127.0.0.1:4132").rstrip("/")
LOCALES = ("en", "es", "pt", "fr", "hi", "ja")

with sync_playwright() as test:
    browser = test.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"), args=["--no-sandbox"])
    for width in (390, 1440):
        with browser.new_context(viewport={"width": width, "height": 920}) as ctx:
            page = ctx.new_page()
            errors = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda ex: errors.append(str(ex)))
            for lang in LOCALES:
                path = ("" if lang == "en" else "/" + lang) + "/partners"
                reply = page.goto(BASE + path, wait_until="networkidle")
                assert reply.status == 200, (path, reply.status)
                assert page.locator("html").get_attribute("lang") == lang
                assert page.locator("link[rel=canonical]").get_attribute("href") == "https://lityfied.com" + path
                assert page.locator('link[rel=alternate][hreflang]').count() == 7
                assert not any("linked"+"in.com" in href.lower() for href in page.locator("a[href]").evaluate_all("els => els.map(x => x.href)"))
                matrix = page.locator("#media-promotion-matrix")
                assert matrix.is_visible()
                expected_lanes = ["screen", "audio", "press", "performance", "review", "community"]
                assert matrix.locator("[data-media-lane]").evaluate_all("els => els.map(x => x.dataset.mediaLane)") == expected_lanes
                assert matrix.locator('[data-media-lane="review"] a').get_attribute("href") == "#open-request"
                assert matrix.locator('a[href^="mailto:"]').count() == 5
                assert page.locator("#affiliate-application").get_attribute("href") == "https://litgnosis.gumroad.com/affiliates"
                assert page.locator("#sovereign-bundle-buy").get_attribute("href") == "https://litgnosis.gumroad.com/l/xwxgsz"
                assert page.locator("#arc-dialog a[href*='gumroad.com']").count() == 0
                assert page.locator(".lane-grid section").nth(1).locator("li").count() == 3
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator("#open-request").click()
                assert page.locator("#arc-dialog").is_visible()
                page.locator("#arc-book").select_option(index=5)
                page.locator("#arc-handle").fill("@test.request")
                page.locator("#arc-region").fill("Japan")
                page.locator("#arc-form button[type=submit]").click()
                assert not page.locator("#arc-result").is_visible(), "no adult consent"
                page.locator("#arc-adult").check()
                page.locator("#arc-form button[type=submit]").click()
                assert page.locator("#arc-result").is_visible()
                body = page.locator("#arc-draft").input_value()
                assert "Lil Lit: Adventures from Lantern Valley" in body and "@test.request" in body
                assert page.locator("#arc-mail").get_attribute("href").startswith("mailto:")
                assert page.evaluate("localStorage.length === 0 && sessionStorage.length === 0")
                page.keyboard.press("Escape")
                assert not page.locator("#arc-dialog").is_visible()
                assert page.locator("#arc-draft").input_value() == ""
            assert not errors, errors
            for backlink in ("/", "/books", "/clippers"):
                response = ctx.request.get(BASE + backlink)
                assert response.ok and 'href="/partners"' in response.text(), backlink
            for buyer_route in ("/books", "/shop"):
                buyer = ctx.request.get(BASE + buyer_route)
                assert buyer.ok and 'id="sovereign-bundle-buy"' in buyer.text(), buyer_route
                assert 'href="https://litgnosis.gumroad.com/l/xwxgsz"' in buyer.text(), buyer_route
                assert 'href="https://litgnosis.gumroad.com/affiliates"' not in buyer.text(), buyer_route
            family = ctx.request.get(BASE+"/glowville-game.html", max_redirects=0)
            assert family.status in (307, 308) and family.headers["location"] == "https://litgnosis.com/glowville-game.html"
            assert not ctx.cookies(), "No cookie created by the portal"
            print(f"{width}px: 6 locales, review request, privacy, affiliation gate, backlinks and family isolation passed.")
    browser.close()
