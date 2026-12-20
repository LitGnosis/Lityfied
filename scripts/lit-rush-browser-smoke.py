"""Browser gameplay check for original Lit Rush; requires local Playwright."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from os import environ
from playwright.sync_api import sync_playwright
directory=Path(__file__).resolve().parents[1]/'public'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(directory)))
Thread(target=server.serve_forever,daemon=True).start()
origin=environ.get('RUSH_ORIGIN') or 'http://127.0.0.1:'+str(server.server_port)
url=origin+'/games/lit-rush/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote'])
    page=b.new_context().new_page()
    page.add_init_script('''window.heard=0;const start=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...args){window.heard++;return start.apply(this,args)}''')
    cdp=page.context.new_cdp_session(page)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda r:errors.append(r.url) if not r.url.startswith(origin) or r.status>=400 else None)
    page.clock.install()
    def mobile_touch(locator):
        locator.scroll_into_view_if_needed()
        box=locator.bounding_box();point={'x':box['x']+box['width']/2,'y':box['y']+box['height']/2}
        cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
        cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.goto(url).status==200
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        assert page.locator('#ranking li').count()==4
        if w==430:
            cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True})
            mobile_touch(page.locator('#start'));page.clock.run_for(500)
            mobile_touch(page.locator('#jump'));page.clock.run_for(180);mobile_touch(page.locator('#jump'))
            page.clock.run_for(1150);mobile_touch(page.locator('#slide'));page.clock.run_for(200)
            mobile_touch(page.locator('#pause'))
            before=page.locator('#clock').text_content();page.clock.run_for(700)
            assert before==page.locator('#clock').text_content()
            mobile_touch(page.locator('#reset'));page.locator('#confirm button[value=reset]').press('Enter')
            page.clock.run_for(100)
            for course in [0,1]:
                steer=page.evaluate("""async (course) => {
                const m=await import('./race.mjs');
                return m.track(course);
            }""",course)
                lane=0
                z_curr=0
                for step in range(220):
                    text=page.locator('#meter').text_content()
                    z,t=int(text.split(' ')[0]),page.locator('#clock').text_content()
                    m,s=t.split(':'); t=60*int(m)+float(s)
                    laneat=lambda o: [-1,0,1][([-1,0,1].index(o['lane'])+int(t/2.5))%3] if o.get('moved') else o['lane']
                    ahead=next((o for o in steer if z+1<o['z']<z+26 and o['kind']!='shortcut' and laneat(o)==lane),None)
                    if ahead:
                        blocked={laneat(o) for o in steer if o['z']==ahead['z']}
                        goal=next(x for x in [-1,0,1] if x not in blocked)
                        while lane!=goal:
                            move='left' if goal<lane else 'right'
                            mobile_touch(page.locator('#'+move));lane+=-1 if move=='left' else 1
                    page.clock.run_for(250)
                    if page.locator('#finish').is_visible():break
                assert 'You won' in page.locator('#result').text_content(),page.locator('#result').text_content()
                if course==0:
                    assert 'Lantern Crown earned' in page.locator('#medal').text_content()
                    page.locator('#course').select_option('1')
                    mobile_touch(page.locator('#start'));page.clock.run_for(150)
                    assert '1620 m' in page.locator('#meter').text_content()
                else:
                    assert 'Citadel Crown earned' in page.locator('#medal').text_content()
            print('430×932 both courses won by mobile touch; steering, double jump, slide, pause, restart and crown progression',flush=True)
            cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':False})
        elif w==1366:
            page.locator('#audio').press('Enter');assert page.locator('#audio').get_attribute('aria-pressed')=='true'
            assert page.evaluate('window.heard')>0
            page.locator('#audio').press('Enter');assert page.locator('#audio').get_attribute('aria-pressed')=='false'
            page.locator('#view').press('Enter');page.wait_for_function("document.querySelector('#view').getAttribute('aria-pressed')==='true'")
            page.locator('#view').press('Enter');page.wait_for_function("document.querySelector('#view').getAttribute('aria-pressed')==='false'")
            page.locator('#start').press('Enter')
            for key in ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']:
                page.keyboard.press(key);page.clock.run_for(175)
            page.locator('#reset').press('Enter');page.locator('#confirm button[value=reset]').press('Enter');page.clock.run_for(100)
            page.clock.run_for(54000)
            assert 'Race finished:' in page.locator('#result').text_content(),page.locator('#result').text_content()
            assert page.locator('#course').evaluate('(select) => select.options[1].disabled')
            print('1366×768 desktop keyboard and complete loss with untouched racing line',flush=True)
        print(f'{w}x{h} stage, sizing and four labeled standings passed',flush=True)
    assert not errors,errors
    b.close()
server.shutdown()
