"""Actual browser tests for the isolated first-party Watch hero."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
import os
from playwright.sync_api import sync_playwright, expect

PUBLIC = Path(__file__).resolve().parents[1] / "public"
CSP = "default-src 'none';script-src 'self';style-src 'self';img-src 'self';connect-src 'none';media-src 'none';object-src 'none';base-uri 'none'"
HTML = """<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Watch hero browser fixture</title><link rel="stylesheet" href="/universe/studio-front/streaming.css"><link rel="stylesheet" href="/universe/watch-app/hero.css">
<body class="streaming-home"><main><section id="watch-app-hero" aria-label="Featured entertainment"></section></main><script type="module" src="/universe/watch-app/hero.mjs"></script></body></html>"""

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        super().end_headers()
    def do_GET(self):
        if self.path in ("/watch", "/universe/glowville-lanterns.html"):
            body=HTML.encode()
            self.send_response(200); self.send_header("Content-Type","text/html"); self.send_header("Content-Length",str(len(body)))
            self.end_headers();self.wfile.write(body)
        else:
            super().do_GET()
    def log_message(self,*args): pass

server=ThreadingHTTPServer(("127.0.0.1",0),partial(Handler,directory=PUBLIC))
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM","/tmp/chromium"),headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
        for mobile in (False,True):
            context=browser.new_context(viewport={"width":390 if mobile else 1366,"height":844 if mobile else 900},has_touch=mobile,is_mobile=mobile)
            page=context.new_page()
            errors=[]; external=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda r:external.append(r.url) if not r.url.startswith(origin) else None)
            page.goto(origin+"/watch")
            root=page.locator("#watch-app-hero"); track=root.locator(".wah-track")
            expect(root).to_have_attribute("data-hero-ready","true")
            expect(root.locator(".wah-slide")).to_have_count(3)
            expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 1: The Sun")
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert root.locator(".wah-slide").first.evaluate("e=>e.querySelector('img').naturalWidth")>0
            if os.environ.get("WATCH_HERO_SCREENSHOTS"):
                root.screenshot(path="/tmp/lityfied-mobile-hero/"+("mobile" if mobile else "desktop")+".png")
            if mobile:
                expect(root.locator(".wah-rotation")).to_have_attribute("aria-pressed","true")
                expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 4: The Moon",timeout=8500)
                root.locator(".wah-thumb").first.click()
                expect(root.locator(".wah-rotation")).to_have_attribute("aria-pressed","false")
                expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 1: The Sun")
            # Real scroller + synchronized thumbnail and keyboard navigation.
            track.focus();page.keyboard.press("ArrowRight")
            expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 4: The Moon")
            page.wait_for_function("()=>{const s=document.querySelectorAll('.wah-slide');return Math.abs(s[1].offsetLeft-s[0].offsetLeft-s[0].parentElement.scrollLeft)<16}",timeout=4000)
            assert root.locator(".wah-slide").nth(0).evaluate("e=>e.inert")
            root.locator(".wah-thumb").nth(2).click()
            page.wait_for_function("()=>{const s=document.querySelectorAll('.wah-slide');return Math.abs(s[2].offsetLeft-s[0].offsetLeft-s[0].parentElement.scrollLeft)<16}",timeout=4000)
            expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 7: Echoes of the Big Bang")
            assert root.locator(".wah-slide").nth(2).locator("a[data-watch-app-play]").get_attribute("data-watch-app-play")=="cosmic-cycles-big-bang"
            if mobile:
                # Genuine touch swipe, not just a click.
                root.locator(".wah-thumb").first.click();page.wait_for_timeout(600)
                box=track.bounding_box()
                cdp=context.new_cdp_session(page); x=box["x"]+box["width"]*.8;y=box["y"]+120
                cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y}]})
                for i in range(1,9):
                    cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x-i*box["width"]*.0875,"y":y}]})
                    page.wait_for_timeout(25)
                cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
                expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 4: The Moon",timeout=4000)
                cdp.detach()
            else:
                root.locator(".wah-thumb").first.click()
                root.locator(".wah-rotation").click()
                expect(root.locator(".wah-rotation")).to_have_attribute("aria-pressed","true")
                expect(root.locator(".wah-thumb[aria-pressed=true]")).to_have_text("Cosmic Cycles 4: The Moon",timeout=8000)
                root.locator(".wah-rotation").click()
                expect(root.locator(".wah-rotation")).to_have_attribute("aria-pressed","false")
            for item in root.locator(".wah-play").all():
                href=item.get_attribute("href")
                assert href=="/watch/open-catalog#catalog-"+item.get_attribute("data-watch-app-play")
                assert (PUBLIC/"universe/open-catalog.html").is_file()
                assert item.get_attribute("data-watch-app-play") in (PUBLIC/"universe/tv.html").read_text()
            assert not errors and not external,(errors,external)
            print("PASS", "mobile touch" if mobile else "desktop keyboard / 6-second opt-in advance",flush=True)
            context.close()
        context=browser.new_context(reduced_motion="reduce")
        page=context.new_page();page.goto(origin+"/watch")
        expect(page.locator(".wah-rotation")).to_be_disabled()
        page.goto(origin+"/universe/glowville-lanterns.html")
        expect(page.locator("#watch-app-hero")).to_be_empty()
        print("PASS reduced-motion preference and child-route mount guard",flush=True)
        browser.close()
finally:
    server.shutdown()
