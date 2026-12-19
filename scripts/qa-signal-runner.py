"""Browser smoke; set BASE_URL to a local server or reviewed preview."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ.get("BASE_URL","http://127.0.0.1:8462")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_BINARY","/usr/bin/chromium"),args=["--no-sandbox"])
    for mobile in (False,True):
        ctx=browser.new_context(viewport={"width":390 if mobile else 1280,"height":850},has_touch=mobile,is_mobile=mobile)
        page=ctx.new_page()
        page.clock.install()
        page.goto(base+"/universe/arcade.html")
        page.get_by_role("link",name="Play Signal Runner").click()
        expect(page.get_by_role("heading",name="Signal Runner")).to_be_visible()
        page.get_by_role("button",name="Start run").click()
        page.get_by_role("button",name="Pause").click()
        page.clock.run_for(4000)
        expect(page.locator("#cue")).to_contain_text("Relay 1")
        page.get_by_role("button",name="Resume").click()
        prev=1
        for i,n in enumerate((1,0,2,1,2,0),1):
            expect(page.locator("#cue")).to_contain_text(f"Relay {i}")
            if mobile: page.locator(f'[data-lane="{n}"]').tap()
            else:
                for _ in range(abs(n-prev)): page.keyboard.press("ArrowLeft" if n<prev else "ArrowRight")
            prev=n
            page.clock.run_for(2320)
        expect(page.get_by_role("status")).to_contain_text("6/6 signals, 0 hits")
        page.get_by_role("button",name="Restart run").click()
        expect(page.locator("#cue")).to_contain_text("Relay 1")
        page.reload()
        page.get_by_label("Pace").select_option("untimed")
        page.get_by_role("button",name="Start run").click()
        page.clock.run_for(15000)
        expect(page.locator("#cue")).to_contain_text("Relay 1")
        page.get_by_role("button",name="Pause").click()
        expect(page.get_by_role("button",name="Lock lane")).to_be_disabled()
        page.get_by_role("button",name="Resume").click()
        prev=1
        for i,n in enumerate((1,0,2,1,2,0),1):
            expect(page.locator("#cue")).to_contain_text(f"Relay {i}")
            lane=page.locator(f'[data-lane="{n}"]')
            if mobile:
                lane.tap()
            else:
                for _ in range(abs(n-prev)):
                    page.keyboard.press("ArrowLeft" if n<prev else "ArrowRight")
            expect(lane).to_have_attribute("aria-pressed","true")
            lock=page.get_by_role("button",name="Lock lane")
            if mobile:
                lock.tap()
            else:
                lock.press("Enter")
            prev=n
        expect(page.get_by_role("status")).to_contain_text("6/6 signals, 0 hits")
        expect(page.get_by_role("button",name="Restart run")).to_be_focused()
        assert page.evaluate("window.ArchitectProgress.read().ids.length")==4
        assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
        page.get_by_label("Pace").select_option("timed")
        page.get_by_role("button",name="Restart run").click()
        expect(page.get_by_role("button",name="Lock lane")).to_be_hidden()
        page.clock.run_for(2320)
        expect(page.locator("#cue")).to_contain_text("Relay 2")
        page.goto(base+"/universe/passport.html#architect-trials")
        expect(page.locator("#architect-trial-rank")).to_contain_text("Stage 1: The Programmed · 80 XP · 4/23")
        page.reload()
        expect(page.locator("#architect-trial-rank")).to_contain_text("Stage 1: The Programmed · 80 XP · 4/23")
        assert page.evaluate("window.ArchitectProgress.record('bad-id')") is False
        assert page.evaluate("window.ArchitectProgress.read().ids.length")==4
        if not mobile:
            page.evaluate("localStorage.setItem('lityfied.arcade.v1', JSON.stringify({arena:{highScore:4321,wave:4,shards:2,badges:['illusion-breaker']}}))")
            page.goto(base+"/universe/signal-runner.html")
            for level, path in enumerate(((0,2,1,0,1,2),(2,0,1,2,1,0),(0,1,2,2,0,1),(2,1,0,2,0,1)),1):
                page.locator("#sector").select_option(str(level))
                page.locator("#start").click()
                for i,n in enumerate(path,1):
                    expect(page.locator("#cue")).to_contain_text(f"Relay {i}")
                    page.locator(f'[data-lane="{n}"]').click()
                    page.clock.run_for(2320-level*180)
                expect(page.get_by_role("status")).to_contain_text("6/6 signals, 0 hits")
            expect(page.locator('#trail option').last).to_be_enabled()
            page.goto(base+"/universe/passport.html#architect-trials")
            expect(page.locator("#architect-trial-rank")).to_contain_text("Stage 4: Sovereign Architect · 400 XP · 20/23")
            expect(page.locator("#arcade-progress-games")).to_contain_text("4,321")
            page.get_by_role("button",name="I completed the guided reflection").click()
            page.get_by_role("button",name="I completed the guided reflection").click()
            expect(page.locator("#architect-trial-rank")).to_contain_text("420 XP · 21/23")
            page.get_by_role("link",name="Read the adult Cosmic Codex").click()
            page.get_by_role("button",name="Mark the Cosmic Codex read").click()
            page.get_by_role("button",name="Mark the Cosmic Codex read").click()
            page.get_by_role("link",name="View local Passport progress").click()
            expect(page.locator("#architect-trial-rank")).to_contain_text("440 XP · 22/23")
            page.reload()
            expect(page.locator("#architect-trial-rank")).to_contain_text("440 XP · 22/23")
            assert page.evaluate("[4,5,10,20].map(n=>ArchitectProgress.stageFor(n)[1])")==["The Programmed","Signal Seeker","Illusion Breaker","Sovereign Architect"]
        print("PASS", "touch" if mobile else "desktop keyboard, all 20 objectives and legacy progress")
        ctx.close()
    browser.close()
