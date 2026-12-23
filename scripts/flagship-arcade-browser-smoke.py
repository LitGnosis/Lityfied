"""Real Chromium interactions and optional captures of the public flagship arcade games.
Usage: python scripts/flagship-arcade-browser-smoke.py [--capture]
Requires Python Playwright and Chromium. No provider calls or account data.
"""
import os, sys, threading, io, json
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def main():
    capture = '--capture' in sys.argv
    srv = ThreadingHTTPServer(('127.0.0.1',0), partial(QuietHandler, directory=str(ROOT/'public')))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{srv.server_port}'
    results=[]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
        for mobile in (False,True):
            context=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1440,'height':900},is_mobile=mobile,has_touch=mobile,device_scale_factor=1)
            landing=context.new_page()
            assert landing.goto(origin+'/universe/arcade.html').status==200
            landing.get_by_role('link',name='Explore the game licensing & press kit').click()
            assert landing.url.endswith('/universe/arcade-partners.html')
            assert landing.locator('#titles article').count()==5 and landing.locator('.business-path').count()==4
            for item in landing.locator('#titles article').all():
                img=item.locator('img')
                img.scroll_into_view_if_needed()
                img.evaluate("(img) => img.decode()")
                assert img.evaluate("(img)=>img.naturalWidth")>0
                for link in item.locator('a[href^="/"]').all():
                    assert landing.request.get(origin+link.get_attribute('href')).ok
                assert item.locator('a[href^="mailto:"]').count()==1
            assert landing.locator('.business-path a[href^="mailto:"]').count()==4
            assert landing.request.get(origin+'/universe/assets/gameplay/arcade-press-kit.txt').ok
            assert landing.evaluate('document.documentElement.scrollWidth')<=landing.viewport_size['width']+2
            results.append({'game':'Arcade partner kit','viewport':'390×844 touch emulation' if mobile else '1440×900 desktop','result':'PASS','evidence':'Adult lobby link, five captures, demo and download routes, five licensing email links, four commercial inquiry paths, press kit and width verified.'})
            landing.close()
            for name,path,target in [
                ('crystal-awakening','/games/crystal-awakening/index.html','#board'),
                ('illusion-breaker-ascension','/lityfied-gaming-arcade/illusion-breaker-ascension.html','#game'),
                ('shadow-runner','/universe/shadow-runner.html','#track')]:
                p=context.new_page()
                errors=[]; failed=[]
                p.on('pageerror',lambda error: errors.append(str(error)))
                p.on('response',lambda response: failed.append(response.url) if response.status>=400 and 'favicon' not in response.url else None)
                assert p.goto(origin+path).status==200
                p.locator(target).wait_for(state='visible')
                def press(sel):
                    l=p.locator(sel).first
                    (l.tap if mobile else l.click)()
                if name=='crystal-awakening':
                    assert p.locator('#board .tile').count()==49
                    before=int(p.locator('#moves').inner_text())
                    press('#hint')
                    assert p.locator('#board .suggest').count()==2
                    ids=p.locator('#board .suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')
                    for idx in ids: press(f'[data-pos="{idx}"]')
                    assert int(p.locator('#moves').inner_text())==before-1
                    proof=f'Valid hinted crystal move consumed exactly 1 move ({before}→{before-1}).'
                    target='#board'
                elif name=='illusion-breaker-ascension':
                    press('#start')
                    p.wait_for_timeout(250)
                    assert not p.locator('#objective').get_attribute('hidden') and p.locator('#objective').text_content().strip()
                    assert 'Ready' not in p.locator('#hud').inner_text()
                    if mobile:
                        press('[data-key="Space"]');press('[data-key="KeyQ"]')
                    else:
                        p.locator('#game').focus();p.keyboard.down('ArrowRight');p.wait_for_timeout(250);p.keyboard.up('ArrowRight');p.keyboard.press('Space');p.keyboard.press('q')
                    p.wait_for_timeout(100)
                    proof='Started story, objective populated, keyboard/touch actions exercised. HUD: '+p.locator('#hud').inner_text()
                else:
                    press('#start')
                    p.wait_for_timeout(250)
                    assert p.locator('#pause').is_enabled()
                    if mobile: press('#left');press('#jump')
                    else: p.keyboard.press('ArrowLeft');p.keyboard.press('ArrowUp')
                    press('#shield')
                    assert 'Shield (0)' in p.locator('#shield').inner_text()
                    proof='Started run, lane and jump inputs exercised, shield consumed. '+p.locator('#status').inner_text()
                # Actual screen capture of current public gameplay only, not cover artwork.
                if capture and not mobile:
                    from PIL import Image
                    img=Image.open(io.BytesIO(p.locator(target).screenshot()))
                    img.thumbnail((900,680))
                    img.save(ROOT/'public/universe/assets/gameplay'/f'{name}.webp',quality=76)
                if name=='illusion-breaker-ascension':
                    # Escape may be focused by keyboard; click the visible button to normalize.
                    press('#pause');assert p.locator('#pause').inner_text()=='Continue'
                elif name=='shadow-runner':
                    press('#pause');assert p.locator('#pause').inner_text()=='Resume'
                else:
                    press('#pause');assert p.locator('#pause-cover').is_visible()
                width=p.evaluate('document.documentElement.scrollWidth')
                assert width<=p.viewport_size['width']+2,(name,mobile,width)
                assert not errors,(name,mobile,errors)
                assert not failed,(name,mobile,failed)
                results.append({'game':name,'viewport':'390×844 touch emulation' if mobile else '1440×900 desktop','result':'PASS','evidence':proof})
                p.close()
            context.close()
        browser.close()
    srv.shutdown()
    print(json.dumps(results,indent=2,ensure_ascii=False))
if __name__=='__main__':main()
