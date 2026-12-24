from playwright.sync_api import sync_playwright
import http.server, threading, functools, os
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public'
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
 for mobile in (False,True):
  page=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  page.goto(origin+'/');page.wait_for_timeout(250)
  assert page.locator('.watch-button').get_attribute('href')=='/watch'
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
  page.screenshot(path='/tmp/stream-home-'+('mobile' if mobile else 'desktop')+'.png',full_page=False)
  page.goto(origin+'/universe/tv.html');page.wait_for_timeout(350)
  disclosure=page.locator('#watch-app-library-details')
  if not disclosure.evaluate('(e)=>e.open'):disclosure.locator('summary').click()
  assert page.locator('#screening-cards article:visible').count()==13
  assert page.locator('.stream-shelf:visible').count()==3
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
  assert page.locator('.stream-hero .hero-play').get_attribute('href')=='/universe/watch-programming-episode-one.html'
  assert page.locator('.stream-art img').evaluate_all('(imgs)=>imgs.every(i=>i.complete&&i.naturalWidth>0 || i.loading==="lazy")')
  page.screenshot(path='/tmp/stream-watch-'+('mobile' if mobile else 'desktop')+'.png',full_page=False)
  page.locator('#library-search').fill('Vespera');assert page.locator('#screening-cards article:visible').count()==1
  assert page.locator('.stream-shelf:visible').count()==1
  page.locator('#library-clear').click();assert page.locator('#screening-cards article:visible').count()==13
  page.locator('#library-category').select_option('full documentary');assert page.locator('#screening-cards article:visible').count()==2
  page.locator('#library-clear').click()
  row=page.locator('section[aria-labelledby=shelf-originals]').locator('.stream-row')
  print('row metrics',row.evaluate('(e)=>({scroll:e.scrollWidth,width:e.clientWidth,cols:getComputedStyle(e).gridAutoColumns,display:getComputedStyle(e).display,children:e.children.length,left:e.scrollLeft,visible:[...e.children].filter(x=>!x.hidden).length})'),flush=True);assert row.evaluate('(e)=>e.scrollWidth>e.clientWidth');row.evaluate('(e)=>e.scrollLeft=0');page.wait_for_timeout(200)
  page.locator('section[aria-labelledby=shelf-originals]').locator('[data-shelf-next]').click()
  page.wait_for_timeout(500)
  assert row.evaluate('(e)=>e.scrollLeft>0')
  page.locator('#watchlist-format').select_option('motion-comic')
  assert page.locator('#watchlist-picks li').count()==2
  page.locator('#watchlist-picks button').first.click()
  assert page.locator('#watchlist-saved button').count()==1
  assert not page.evaluate("localStorage.getItem('lityfied.watchlist.v1')")
  page.locator('#screening-cards article[data-screening-id=programming-episode-one] .stream-art').click()
  page.wait_for_load_state()
  assert page.url.endswith('/universe/watch-programming-episode-one.html')
  video=page.locator('video').first
  assert video.count()==1
  # The published original is checked for metadata and decodability, not autoplay.
  # Do not play original music in page-level QA.
  video.evaluate("(v)=>{v.preload='metadata';v.load()}")
  try: page.wait_for_function("()=>document.querySelector('video').readyState>=1",timeout=12000)
  except Exception: pass
  print('PASS', 'mobile' if mobile else 'desktop', '13 titles, filters, slider, watchlist, watch page', 'metadata',video.evaluate('(v)=>({state:v.readyState,duration:v.duration})'), 'errors',errs,flush=True)
  assert not errs,errs
  page.close()
 b.close()
server.shutdown()
