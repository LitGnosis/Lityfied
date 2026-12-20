"""Run python3 scripts/hearts-browser-smoke.py using local Playwright Chromium."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
from functools import partial
from os import environ
from playwright.sync_api import sync_playwright
handler=partial(SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parents[1]/'public'))
server=ThreadingHTTPServer(('127.0.0.1',0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
    context=browser.new_context()
    page=context.new_page()
    cdp=context.new_cdp_session(page)
    bad=[]
    page.on('pageerror',lambda error: bad.append(str(error)))
    page.on('response',lambda r: bad.append(r.url) if r.status>=400 or not r.url.startswith(origin) else None)
    for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1366,768),(1440,900)]:
        mobile=w<=430
        page.set_viewport_size({'width':w,'height':h})
        bad.clear()
        cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':mobile})
        url=origin+'/games/lit-gnosis-hearts/index.html'
        assert page.goto(url).status==200
        assert page.locator('#hand button').count()==13
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        def press(loc):
            if not mobile: return loc.click()
            loc.scroll_into_view_if_needed()
            box=loc.bounding_box()
            cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}]})
            cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        press(page.locator('#help'))
        assert page.locator('#rules').is_visible()
        page.locator('#rules button').press('Enter')
        press(page.locator('#pause')); assert page.locator('#pause').get_attribute('aria-pressed')=='true'
        press(page.locator('#pause')); assert page.locator('#pause').get_attribute('aria-pressed')=='false'
        for j in range(3): press(page.locator('#hand button').nth(j))
        assert page.locator('#official').is_enabled()
        press(page.locator('#official'))
        if w==430:
            press(page.locator('#settings'))
            page.locator('#audio').check()
            page.locator('#fast').check()
            page.locator('#target').select_option('50')
            press(page.locator('#restart'))
            page.locator('#confirm button[value=restart]').press('Enter')
            page.get_by_text('Round 1 · 50-point match',exact=True).wait_for(timeout=5000)
            for _ in range(1200):
                page.wait_for_function("""() => !document.querySelector('#next').hidden || (!document.querySelector('#official').hidden && !document.querySelector('#official').disabled) || (!document.querySelector('#official').hidden && !!document.querySelector('#hand [aria-pressed=false]')) || !!document.querySelector('#hand [data-blocked=false]')""",timeout=9000)
                if page.locator('#next').is_visible():
                    if page.locator('#next').text_content()=='New match': break
                    press(page.locator('#next'))
                elif page.locator('#official').is_visible():
                    if page.locator('#official').is_enabled(): press(page.locator('#official'))
                    else: press(page.locator('#hand [aria-pressed=false]').first)
                else: press(page.locator('#hand [data-blocked=false]').first)
            else: raise AssertionError('no end-to-end match result')
            assert 'Lowest score:' in page.locator('#notice').inner_text()
            print('430×932 touch: complete standard-rule 50-point match, final scores displayed')
        assert not bad,bad
        print(f'{w}x{h}: rule dialog, pause, three-card pass, no horizontal overflow or errors')
    browser.close()
server.shutdown()
