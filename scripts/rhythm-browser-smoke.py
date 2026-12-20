"""Full authored-track browser regression via normal input (Playwright Chromium)."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from os import environ
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
origin=environ.get('RHYTHM_ORIGIN') or f'http://127.0.0.1:{server.server_port}'
url=origin+'/games/rhythm-of-the-soul/index.html'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote'])
    page=b.new_context().new_page()
    page.add_init_script('''window.osc=0;const real=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...x){window.osc++; return real.apply(this,x)}''')
    page.clock.install()
    cdp=page.context.new_cdp_session(page)
    failures=[]
    page.on('pageerror',lambda e:failures.append(str(e)))
    page.on('response',lambda r:failures.append(r.url) if r.status>=400 or not r.url.startswith(origin) else None)
    def elapsed():
        return float(page.locator('#stage').get_attribute('data-clock') or '0')
    def advance(t):
        page.clock.run_for(max(1,round((t-elapsed())*1000)+6))
    def touch(kind,x,y):
        cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if kind=='touchEnd' else [{'x':x,'y':y}]})
    def point(lane):
        loc=page.locator(f'[data-pad="{lane}"]');loc.scroll_into_view_if_needed()
        box=loc.bounding_box()
        return (box['x']+box['width']/2,box['y']+box['height']/2)
    def chart(n):
        return page.evaluate("""async n=>(await import('./score.mjs')).charts[n]""",n)
    for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
        page.set_viewport_size({'width':w,'height':h})
        if w in [320,390,430]: assert page.goto(url).status==200
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth'),(w,h)
        assert page.locator('[data-pad]').count()==4
        if w==430:
            cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':True})
            def tclick(locator):
                locator.scroll_into_view_if_needed(); box=locator.bounding_box()
                x,y=(box['x']+box['width']/2,box['y']+box['height']/2)
                touch('touchStart',x,y);touch('touchEnd',x,y)
            tclick(page.locator('#practice'));page.clock.run_for(450)
            tclick(page.locator('#pause'));page.clock.run_for(30);t=elapsed();page.clock.run_for(500);assert elapsed()==t
            tclick(page.locator('#pause')); assert page.locator('#pause').text_content()=='Pause'
            page.goto(url)
            assert page.locator('#song').evaluate('(select) => select.options[1].disabled')
            sheet=chart(0)
            tclick(page.locator('#play'))
            events=sorted([(n['at'],n['lane'],n['kind']) for n in sheet['notes']]+[(n['at']+n['dur'],n['lane'],'release') for n in sheet['notes'] if n['kind']=='h'])
            for t,lane,kind in events:
                advance(t)
                x,y=point(lane)
                if kind=='release':touch('touchEnd',x,y)
                else:
                    touch('touchStart',x,y)
                    if kind in ['l','r']:
                        x+=(-1 if kind=='l' else 1)*32
                        touch('touchMove',x,y)
                    if kind!='h':touch('touchEnd',x,y)
            advance(sheet['length']+.3)
            assert 'Track cleared' in page.locator('#breakdown').text_content(),page.locator('#breakdown').text_content()
            a=page.locator('#breakdown').text_content()
            assert page.evaluate('window.osc')>80
            assert not page.locator('#song').evaluate('(select) => select.options[1].disabled')
            print('430×932 complete CDP touch song, including real taps, holds and swipes; original sound scheduled:',a,flush=True)
            cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':False})
        elif w==1366:
            page.locator('#view').press('Enter')
            page.locator('#view[aria-pressed=true]').wait_for(timeout=4000)
            page.locator('#view').press('Enter')
            page.locator('#view[aria-pressed=false]').wait_for(timeout=4000)
            page.locator('#song').select_option('1');sheet=chart(1)
            sizes=page.evaluate('''async ()=>{const s=await import('./score.mjs');return Object.keys(s.difficulties).map(k=>s.session(s.charts[1],false,k).notes.length)}''')
            assert all(x<y for x,y in zip(sizes,sizes[1:]))
            for difficulty in ['story','expert','master','standard']:page.locator('#difficulty').select_option(difficulty)
            page.locator('#play').press('Enter')
            events=sorted([(n['at'],n['lane'],n['kind']) for n in sheet['notes']]+[(n['at']+n['dur'],n['lane'],'release') for n in sheet['notes'] if n['kind']=='h'])
            for t,lane,kind in events:
                advance(t);key='dfjk'[lane]
                if kind=='release':page.keyboard.up(key)
                elif kind=='h':page.keyboard.down(key)
                elif kind in ['l','r']:page.keyboard.press('ArrowLeft' if kind=='l' else 'ArrowRight')
                else:page.keyboard.press(key)
            advance(sheet['length']+.3)
            assert 'Track cleared' in page.locator('#breakdown').text_content(),page.locator('#breakdown').text_content()
            assert 'Both tracks cleared' in page.locator('#progression').text_content()
            print('1366×768 full synthwave keyboard clear and fullscreen:',page.locator('#breakdown').text_content(),flush=True)
            page.locator('#play').press('Enter');page.clock.run_for(round((sheet['length']+.6)*1000))
            result=page.locator('#breakdown').text_content()
            assert 'Track not cleared' in result and '0% notes hit' in result,result
            print('Same full song with no inputs correctly fails:',result,flush=True)
            page.locator('#mute').press('Enter');before=page.evaluate('window.osc')
            page.locator('#play').press('Enter');page.clock.run_for(2300)
            assert page.evaluate('window.osc')==before
            page.locator('#mute').press('Enter');page.clock.run_for(1400);assert page.evaluate('window.osc')>before
            page.clock.run_for(round((sheet['length']+.6)*1000))
            page.locator('#calibrate').press('Enter')
            latched=False
            for _ in range(190):
                if not page.locator('#adjust').is_visible(): break
                page.clock.run_for(40)
                flash=page.locator('#pulse.flash').count()==1
                if flash and not latched: page.locator('#tap').press('Enter')
                latched=flash
            assert not page.locator('#adjust').is_visible()
            assert 'Offset' in page.locator('#timing').text_content()
            print('Eight real calibration taps produce local timing offset; no automatic play.',flush=True)
        print(f'{w}×{h} layout and four playable pads passed',flush=True)
    assert not failures,failures
    b.close()
server.shutdown()
