import os
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit

origin=os.environ.get('SOLITAIRE_TEST_ORIGIN','http://127.0.0.1:4195')
path='/games/lit-gnosis-solitaire'
titles=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('SOLITAIRE_CHROMIUM') or None,args=['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
    context=browser.new_context(viewport={'width':320,'height':850})
    page=context.new_page()
    visited=set();problems=[]
    page.on('request',lambda r:visited.add(r.url))
    page.on('pageerror',lambda err:problems.append(str(err)))
    page.on('console',lambda e:problems.append(e.text) if e.type=='error' else None)
    page.add_init_script("""(() => { const A=window.AudioContext; window.AudioContext=class extends A{constructor(){super();window.__testAudio=this;}}; })();""")
    for width in (320,360,390,480,768,1024,1440):
        page.set_viewport_size({'width':width,'height':900})
        response=page.goto(origin+path+'/index.html',wait_until='networkidle')
        assert response.status==200 and response.url==origin+path+'/index.html'
        assert page.evaluate('document.documentElement.scrollWidth === innerWidth'),width
        assert page.locator('#columns .column').count()==7
        assert page.locator('#columns .card.face').count()==7
        bounds=page.locator('#columns').bounding_box();assert bounds['x']>=0 and bounds['x']+bounds['width']<=width,width
        titles.append((width,response.status,round(bounds['width'])))
    response=page.goto(origin+path,wait_until='networkidle');assert response.status==200
    csp=response.headers['content-security-policy'];assert "connect-src 'none'" in csp and "script-src 'self'" in csp and "frame-ancestors 'none'" in csp,csp
    assert page.evaluate("typeof window.__testAudio==='undefined'")
    page.locator('.settings summary').click()
    assert page.get_by_role('button',name='Music off').count()==1
    page.get_by_role('button',name='Music off').click()
    page.wait_for_function("window.__testAudio?.state==='running'")
    page.get_by_role('button',name='Music on').click()
    page.wait_for_function("window.__testAudio?.state==='suspended'")
    for width,height in [(844,390),(740,320)]:
        page.set_viewport_size({'width':width,'height':height})
        page.goto(origin+path,wait_until='networkidle')
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
        page.get_by_role('button',name='Full screen',exact=True).click()
        page.get_by_role('button',name='Exit full screen',exact=True).wait_for()
        actual=page.evaluate("Boolean(document.fullscreenElement)||document.documentElement.classList.contains('immersive')")
        assert actual
        page.get_by_role('button',name='Exit full screen',exact=True).click()
        page.get_by_role('button',name='Full screen',exact=True).wait_for()
        assert not page.evaluate("Boolean(document.fullscreenElement)||document.documentElement.classList.contains('immersive')")
    assert all(r.startswith(origin+path) for r in visited),visited
    assert not problems,problems
    print('Seven exact browser widths (CSS px, direct HTML HTTP, table width):',titles)
    print('Canonical no-slash endpoint reaches HTTP 200 with strict CSP. Music off by default and starts/stops only on explicit action.')
    print('Same-origin assets only:',sorted(urlsplit(x).path for x in visited))
    browser.close()
