"""Actual local group game flow with Chromium CDP touch and desktop keyboard."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
from os import environ
from playwright.sync_api import sync_playwright
directory=Path(__file__).resolve().parents[1]/'public'
host=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(directory)))
Thread(target=host.serve_forever,daemon=True).start()
origin=environ.get('PARTY_ORIGIN') or f'http://127.0.0.1:{host.server_port}'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote'])
    page=b.new_context().new_page()
    session=page.context.new_cdp_session(page)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('response',lambda r:errors.append(r.url) if r.status>=400 or not r.url.startswith(origin) else None)
    page.add_init_script('''window.osc=0;const real=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...x){window.osc++; return real.apply(this,x)}''')
    for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
        page.set_viewport_size({'width':w,'height':h})
        assert page.goto(origin+'/games/break-the-illusion-party/index.html').status==200
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth'),(w,h)
        if w in [430,1366]:
            touch=w==430
            session.send('Emulation.setTouchEmulationEnabled',{'enabled':touch})
            def activate(node):
                if not touch: node.press('Enter');return
                node.scroll_into_view_if_needed()
                x=node.bounding_box();t={'x':x['x']+x['width']/2,'y':x['y']+x['height']/2}
                session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[t]})
                session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            def click(label):
                activate(page.get_by_role('button',name=label,exact=True))
            def choose(field,val):
                loc=page.locator(f'input[name="{field}"][value="{val}"]')
                if touch: activate(loc.locator('..'))
                else: loc.press('Space')
            if not touch:
                click('Full screen');page.locator('#view[aria-pressed=true]').wait_for(timeout=4000)
                click('Exit full screen');page.locator('#view[aria-pressed=false]').wait_for(timeout=4000)
                click('Sound off');assert page.evaluate('window.osc')==1
                page.get_by_role('combobox',name='Number of players').select_option('4')
            n=3 if touch else 4
            click('Start match')
            for r in range(6 if touch else 4):
                keeper=r%n
                assert ('TRUTH CHALLENGE' if r%2==0 else 'PERSPECTIVE CHALLENGE') in page.locator('#board').text_content()
                if r%2: assert 'Your role:' in page.locator('#board').text_content()
                click('Pass to the Keeper')
                assert page.locator('#board input').count()==0
                click('I’m Player '+str(keeper+1))
                choose('personal','a' if r%2==0 else 'b')
                click('Seal private choice')
                assert page.locator('#board input').count()==0
                click('Start secret voting')
                for seat in [(keeper+i)%n for i in range(1,n)]:
                    assert page.locator('#board input').count()==0
                    click('I’m Player '+str(seat+1))
                    assert page.locator('#board input:checked').count()==0
                    choose('personal','b')
                    choose('guess','a' if r%2==0 else 'b')
                    pin=page.locator('select[name="nominate"]')
                    pin.select_option(str((seat+1)%n)) if touch else (pin.press('Home'),pin.press('ArrowDown'))
                    click('Lock private ballot')
                assert page.locator('#board input').count()==0
                click('Reveal the round')
                assert page.locator('.score li').count()==n
                click('See final standings' if r+1==(6 if touch else 4) else 'Draw the next card')
            result=page.locator('#board h2').text_content()
            assert 'wins' in result or 'share the win' in result
            click('Play another match')
            click('Start match')
            click('Restart table')
            page.locator('#restart button[value=restart]').press('Enter')
            page.get_by_text('Open the Lantern Table').wait_for()
            print(f'{w}×{h}: full {n}-seat match input, every privacy handoff, scoring, winner and two restart flows passed',flush=True)
            session.send('Emulation.setTouchEmulationEnabled',{'enabled':False})
        else: print(f'{w}×{h}: entry and layout passed',flush=True)
    assert not errors,errors
    b.close()
host.shutdown()
