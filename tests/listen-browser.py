"""Actual browser discovery and safe feed refresh; intercepted audio used so no playback data is sent."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from functools import partial
import os,threading,http.server
root=Path(__file__).resolve().parents[1]/'public'
feed=b'''<?xml version="1.0"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>L.I.T. Tactical Dispatch</title><item><title>Verified example</title><description>Public audio &amp; &lt;img src="bad"&gt;</description><pubDate>Wed, 23 Dec 2026 21:00:00 GMT</pubDate><itunes:duration>68</itunes:duration><enclosure url="https://litgnosis.com/podcast/audio/test.mp3" type="audio/mpeg"/></item><item><title>Invalid source</title><pubDate>Wed, 23 Dec 2026 21:00:00 GMT</pubDate><enclosure url="https://evil.example/track.mp3"/></item></channel></rss>'''
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path=='/feed/podcast':
   self.send_response(200);self.send_header("Content-Type","text/plain");self.end_headers();self.wfile.write(feed);return
  super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src https://litgnosis.com; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-gpu'])
 for mobile in (False,True):
  p=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},is_mobile=mobile,has_touch=mobile)
  errors=[];outbound=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:outbound.append(r.url) if not r.url.startswith(origin) else None)
  p.route('https://litgnosis.com/podcast/audio/**',lambda route:route.abort())
  p.goto(origin+'/universe/listen.html');p.get_by_text('Official feed refreshed · 1 episode',exact=True).wait_for()
  assert p.locator('#episodes article').count()==1
  assert p.locator('#episodes img').count()==0
  assert '<img src="bad">' in p.locator('#episodes').inner_text()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  assert not outbound,outbound
  p.locator('#episode-search').fill('nonexistent');assert p.locator('#episodes article:visible').count()==0
  p.locator('#episode-search').fill('Verified');assert p.locator('#episodes article:visible').count()==1
  p.locator('.episode-play').click();assert p.locator('#audio-player').is_visible()
  assert p.locator('#episode-audio').get_attribute('src')=='https://litgnosis.com/podcast/audio/test.mp3'
  assert p.locator('#audio-direct').get_attribute('href')=='https://litgnosis.com/podcast/audio/test.mp3'
  assert not errors,errors
  p.close()
  # No-JS snapshot remains browseable; no automatic remote audio load.
  p=b.new_page(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},java_script_enabled=False)
  p.goto(origin+'/universe/listen.html');assert p.locator('#episodes article').count()==12
  p.screenshot(path='/tmp/listen-'+('mobile' if mobile else 'desktop')+'.png',full_page=False);p.close()
  print('PASS', 'mobile' if mobile else 'desktop','safe feed parsing, search, audio selection, 12-episode no-script fallback',flush=True)
 b.close()
server.shutdown()
