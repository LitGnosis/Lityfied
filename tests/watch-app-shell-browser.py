"""Real browser shell + existing screening filters/watchlist; fixture is media-free."""
import http.server, pathlib, socketserver, threading, os
from playwright.sync_api import sync_playwright,expect
ROOT=pathlib.Path(__file__).resolve().parent.parent/'public'
FIXTURE='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/universe/watch-app/shell.css"><script defer src="/universe/screening-filters.js"></script><script defer src="/universe/screening-watchlist.js"></script><script type="module" src="/universe/watch-app/shell.mjs"></script><title>Watch app shell test</title></head><body><header id="watch-app-shell"></header><main><section id="watch-app-hero"><h1>Featured</h1><p>Original animation</p></section><section id="watch-app-rails"><h2>Browse released titles</h2><div id="shelf-originals">Originals</div><div id="shelf-documentaries">Documentaries</div><div id="shelf-essays">Mindset essays</div></section><details id="watch-app-library-details"><summary>Complete library</summary><div id="library-filters" hidden><label for="library-search">Search titles</label><input type="search" id="library-search"><select id="library-category"><option value="">All</option></select><button id="library-clear" type="button">Clear filters</button><p id="library-count"></p></div><div id="screening-cards"><section class="stream-shelf"><article data-screening-id="cosmic-cycles-sun" data-screening-format="motion-comic"><small>motion comic</small><h3><a href="/watch/open-catalog#catalog-cosmic-cycles-sun">Cosmic Cycles 1: The Sun</a></h3></article><article data-screening-id="cosmic-cycles-moon" data-screening-format="short"><small>animated short</small><h3><a href="/watch/open-catalog#catalog-cosmic-cycles-moon">Cosmic Cycles 4: The Moon</a></h3></article><article data-screening-id="cosmic-cycles-big-bang" data-screening-format="documentary"><small>full documentary</small><h3><a href="/watch/open-catalog#catalog-cosmic-cycles-big-bang">Cosmic Cycles 7: Echoes of the Big Bang</a></h3></article></section></div></details><section id="watchlist-app" hidden><h2>Watchlist</h2><select id="watchlist-format"><option value="all">All</option></select><ul id="watchlist-picks"></ul><input id="watchlist-remember" type="checkbox"><button id="watchlist-clear">Clear watchlist</button><ul id="watchlist-saved"></ul><p id="watchlist-status"></p></section><details id="watch-app-device"><summary>Device options</summary><section><h2 id="watch-options">Playback settings</h2><input type="checkbox" id="resume-watch"></section></details></main><footer>End</footer></body></html>'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_GET(self):
  if self.path in ('/watch','/universe/tv.html','/universe/glowville-lanterns.html'):
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(FIXTURE.encode());return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
with socketserver.ThreadingTCPServer(('127.0.0.1',0),Handler) as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 root=f'http://127.0.0.1:{server.server_address[1]}'
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE','/tmp/chromium'),headless=True,args=['--no-sandbox'])
  for width,height,path in [(1440,900,'/watch'),(390,844,'/universe/tv.html')]:
   page=browser.new_page(viewport={'width':width,'height':height},has_touch=width<500,is_mobile=width<500)
   errors=[];outside=[];mutations=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('request',lambda req:outside.append(req.url) if not req.url.startswith(root) else mutations.append(req.url) if req.method!='GET' else None)
   page.goto(root+path)
   page.wait_for_function("() => document.body.classList.contains('watch-app-shell-active')")
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   nav=page.get_by_role('navigation',name='Watch navigation' if width>850 else 'Watch mobile navigation',exact=True)
   def press_fixed(locator):
    if width>=500:locator.click();return
    # Real touchscreen action with Playwright's actionability/viewport conversion.
    # Raw layout-space coordinates are incorrect after a mobile input scroll.
    locator.tap(timeout=5000)

   assert nav.is_visible()
   if width>850:
    menu=page.get_by_role('button',name='Expand navigation')
    menu.click();assert nav.evaluate('(n)=>n.classList.contains("watch-app-expanded")')
    page.keyboard.press('Escape');assert not nav.evaluate('(n)=>n.classList.contains("watch-app-expanded")')
   else:
    assert page.locator('.watch-app-bottom').evaluate('(n)=>getComputedStyle(n).position==="fixed"')
   press_fixed(nav.get_by_role('link',name='Browse'))
   expect(page.locator('#watch-app-rails')).to_be_focused(timeout=5000)
   page.get_by_role('button',name='Search',exact=True).click()
   query=page.get_by_role('searchbox',name='Search titles')
   query.fill('Moon')
   assert page.locator('.watch-app-matches').get_by_role('link',name='Cosmic Cycles 4: The Moon').is_visible()
   page.get_by_role('button',name='Search library').click()
   expect(page.locator('#library-search')).to_be_focused(timeout=5000)
   assert page.locator('#watch-app-library-details').evaluate('(n)=>n.open')
   assert page.locator('#library-count').inner_text()=='1 of 3 titles shown.'
   assert not page.locator('[data-screening-id=cosmic-cycles-moon]').is_hidden()
   assert page.locator('[data-screening-id=cosmic-cycles-sun]').is_hidden()
   my_list=nav.get_by_role('link',name='My List');press_fixed(my_list)
   expect(my_list).to_have_attribute('aria-current','location',timeout=5000)
   expect(page).to_have_url(root+path+'#watchlist-app',timeout=5000)
   expect(page.locator('#watchlist-app')).to_be_visible();expect(page.locator('#watchlist-app')).to_be_in_viewport()
   if width<500:
    # Touch must navigate; keyboard activation on that same phone layout must transfer focus.
    my_list.focus();page.keyboard.press('Enter')
   expect(page.locator('#watchlist-app')).to_be_focused(timeout=5000)
   page.get_by_role('button',name='Add Cosmic Cycles 4: The Moon to watchlist').click()
   assert 'Cosmic Cycles 4: The Moon' in page.locator('#watchlist-saved').inner_text()
   assert page.evaluate("localStorage.getItem('lityfied.watchlist.v1')") is None
   press_fixed(nav.get_by_role('button',name='Me',exact=True))
   drawer=page.get_by_role('dialog')
   drawer.wait_for(state='visible')
   assert drawer.is_visible() and 'no account or cloud history' in drawer.inner_text()
   drawer.get_by_role('link',name='Watchlist & privacy settings').click()
   expect(page.locator('#watchlist-app')).to_be_focused(timeout=5000)
   assert page.locator('#watchlist-app').is_visible()
   page.get_by_role('button',name='Ask Lit: explore by mood').click()
   assert 'not a chat assistant' in drawer.inner_text()
   assert drawer.get_by_role('link',name='Reflect on a topic').get_attribute('href')=='/listen'
   drawer.get_by_role('link',name='Learn something new').click()
   expect(page.locator('#shelf-documentaries')).to_be_focused(timeout=5000)
   page.get_by_role('button',name='Ask Lit: explore by mood').click()
   page.keyboard.press('Escape')
   page.wait_for_function("() => !document.querySelector('#watch-app-drawer').open")
   assert page.evaluate("document.activeElement.getAttribute('aria-label')")=='Ask Lit: explore by mood'
   assert page.locator('.watch-app-pills .watch-app-family').get_attribute('href')=='/watch/kids'
   assert page.locator('.watch-app-pills').get_by_role('link',name='Watch together').count()==0
   assert page.locator('.watch-app-pills').get_by_role('link',name='Creator Studio').get_attribute('href')=='/watch/studio/create'
   assert page.evaluate('localStorage.length === 0 && sessionStorage.length === 0 && document.cookie === ""')
   assert not errors,errors;assert not outside,outside;assert not mutations,mutations
   print(f'PASS {width}x{height}: navigation, search/actual filter, watchlist session-only, Me/local settings, local mood picker deterministic, focus/Escape, no outside traffic or storage')
   page.close()
  child=browser.new_page()
  child.goto(root+'/universe/glowville-lanterns.html')
  assert not child.locator('#watch-app-shell').inner_html()
  assert not child.evaluate("document.body.classList.contains('watch-app-shell-active')")
  print('PASS intentionally injected child fixture: shell refused mount')
  child.close();browser.close()
 server.shutdown()
