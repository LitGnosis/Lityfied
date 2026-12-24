from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright,expect
from io import BytesIO
import json, zipfile, tempfile, os
root=Path(__file__).resolve().parents[1]/'public'
slugs=['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura']
class H(SimpleHTTPRequestHandler):
 def do_GET(self):
  path=self.path.split('?')[0]
  dest={'/arcade':'/universe/arcade.html','/arcade/submit':'/universe/arcade-submit/index.html'}
  dest.update({'/arcade/play/'+s:'/universe/games/'+s+'/index.html' for s in slugs})
  if path in dest:
   self.send_response(302);self.send_header('Location',dest[path]);self.end_headers()
  else:
   try:super().do_GET()
   except BrokenPipeError:pass
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(H,directory=root));Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
z=BytesIO()
with zipfile.ZipFile(z,'w') as f:f.writestr('index.html','<!doctype html><title>Test</title><p>Original local review fixture</p>')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
 for mobile in [False,True]:
  page=b.new_page(viewport={'width':390 if mobile else 1366,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile,accept_downloads=True)
  errors=[];net=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:net.append(r.url))
  page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
  page.goto(origin+'/arcade')
  count=page.locator('#arcade-count');expect(count).to_have_text('32 games shown')
  page.locator('button[data-filter=quick]').click();expect(count).to_have_text('2 games shown')
  page.locator('#arcade-search').fill('boundary');expect(count).to_have_text('1 game shown')
  page.locator('#arcade-search').fill('unmatched-test-string');expect(count).to_have_text('0 games shown');expect(page.locator('#arcade-empty')).to_be_visible()
  page.locator('#arcade-clear-search').click();expect(count).to_have_text('2 games shown')
  page.locator('button[data-filter=local-multi]').click();expect(count).to_have_text('2 games shown')
  page.locator('button[data-filter=original]').click();expect(count).to_have_text('27 games shown')
  page.locator('button[data-filter=all]').click();expect(count).to_have_text('32 games shown')
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  for slug in slugs:
   card=page.locator('#arcade-'+slug); btn=card.locator('button[data-arcade-preview]'); img=card.locator('figure img')
   if mobile:btn.tap()
   else:card.hover()
   expect(btn).to_have_attribute('aria-pressed','true');expect(img).to_have_attribute('src','/universe/assets/arcade-key-art/'+slug+'-play-preview.webp');img.evaluate('el=>el.decode()')
   if mobile:btn.tap()
   else:page.locator('h1').hover()
   expect(btn).to_have_attribute('aria-pressed','false')
   link=card.locator('a[data-game-source]')
   assert link.get_attribute('href')=='/arcade/play/'+slug
   link.click();assert page.url.endswith('/universe/games/'+slug+'/index.html')
   embed=page.get_by_role('textbox',name='Embed code (adult/general audience sites only)')
   expect(embed).to_be_visible();assert 'sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"' in embed.input_value()
   assert 'title="Lityfied original game"' not in embed.input_value()
   page.goto(origin+'/arcade')
  page.goto(origin+'/arcade/submit')
  page.locator('#zip').set_input_files({'name':'test.zip','mimeType':'application/zip','buffer':z.getvalue()})
  expect(page.locator('#status')).to_contain_text('preflight passed')
  expect(page.locator('#download')).to_be_disabled()
  page.locator('#title').fill('Review test');page.locator('#creator').fill('Test creator');page.locator('#rights').check()
  expect(page.locator('#download')).to_be_enabled();expect(page.locator('#draft')).to_be_enabled()
  with page.expect_download() as result:page.locator('#download').click()
  actual=json.loads(Path(result.value.path()).read_text());assert actual['status']=='local-review-not-submitted';assert actual['title']=='Review test';assert len(actual['package']['sha256'])==64
  page.evaluate("""()=>{const original=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.href.startsWith('mailto:')){window.testDraft=this.href;return;}return original.call(this)}}""")
  page.locator('#draft').click();assert page.evaluate('window.testDraft').startswith('mailto:hello@litgnosis.com?subject=')
  expect(page.locator('#brief-status')).to_contain_text('No submission was sent')
  page.locator('#reset').click();expect(page.locator('#download')).to_be_disabled();expect(page.locator('#zip')).to_be_focused();expect(page.locator('#status')).to_have_text('No file selected.')
  assert not errors,errors
  assert all(u.startswith(origin) or u.startswith('blob:') for u in net),[u for u in net if not u.startswith(origin)]
  print('PASS', 'mobile' if mobile else 'desktop','32 game discovery, categories/search, four actual animated gameplay previews, four route aliases, embed fields, valid ZIP + brief download + user mail draft + clear; zero external network requests')
  page.close()
 b.close()
server.shutdown()
