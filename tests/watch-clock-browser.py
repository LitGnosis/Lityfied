"""Verify browser clock skew correction without downloading or playing media."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import os, subprocess

root=Path(__file__).resolve().parents[1]
fixed=subprocess.check_output(['node','--input-type=module','-e',"import {buildGuide} from './lib/lityfied-watch-guide.mjs'; console.log(JSON.stringify({epochMs:buildGuide(Date.UTC(2026,11,24)+7500).server_epoch_ms}))"],cwd=root)
requests=[]
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path=='/feed/utc-clock':
   requests.append(self.headers.get('Cookie'))
   self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(fixed)
  else:super().do_GET()
 def end_headers(self):
  self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' https://litgnosis.com; connect-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
  super().end_headers()
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root/'public')))
Thread(target=srv.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{srv.server_address[1]}'
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
  for width,skew,entry in [(1280,-86400000,'tv-mode'),(390,86400000,'live-guide')]:
   context=browser.new_context(viewport={'width':width,'height':844})
   context.add_cookies([{'url':origin,'name':'test_account','value':'must_not_be_sent_to_public_guide'}])
   page=context.new_page()
   page.add_init_script(f'Date.now=()=>Date.UTC(2026,11,24)+{skew}')
   errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
   page.goto(origin+'/universe/'+entry+'.html')
   expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized')
   expect(page.locator('#screen-title')).to_contain_text('Cosmic Cycles: The Sun')
   assert any(t in page.locator('#screen-time').inner_text() for t in ['0:07','0:08','0:09'])
   expect(page.locator('#up-next li')).to_have_count(4)
   expect(page.locator('#up-next li').first).to_contain_text('Cosmic Cycles: The Moon')
   assert page.locator('video').evaluate('(v)=>v.paused&&!v.getAttribute("src")')
   assert page.locator('audio').evaluate_all('(players)=>players.length===2&&players.every(a=>a.paused&&!a.getAttribute("src"))')
   assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
   assert not errors,errors
   context.close()
  # First failed sample is retried once while visible, then accepts exact valid UTC.
  c=browser.new_context();page=c.new_page();attempts=[];foreign=[]
  page.on('request',lambda r:foreign.append(r.url) if not r.url.startswith(origin) else None)
  def once(r):
   attempts.append(r.request.url)
   if len(attempts)==1:r.abort()
   else:r.continue_()
  page.route('**/feed/utc-clock',once);page.goto(origin+'/universe/live-guide.html')
  expect(page.locator('#clock-source')).to_contain_text('Device-clock fallback')
  expect(page.locator('#clock-source')).to_have_text('Server UTC synchronized',timeout=8000)
  assert len(attempts)==2 and not foreign and page.locator('video').evaluate('v=>v.paused&&!v.hasAttribute("src")')
  c.close()
  # Two failed samples must not produce an unbounded retry loop.
  c=browser.new_context();page=c.new_page();attempts=[]
  def never(r):
   attempts.append(r.request.url);r.abort()
  page.route('**/feed/utc-clock',never);page.goto(origin+'/universe/live-guide.html')
  page.wait_for_timeout(5700)
  assert len(attempts)==2;expect(page.locator('#clock-source')).to_contain_text('Device-clock fallback')
  c.close();browser.close()
 assert requests==[None,None,None],requests
 print('PASS: two independent desktop/mobile clocks 48h apart, same program and guide; no cookies or media requests.')
finally:
 srv.shutdown()
