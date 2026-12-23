"""Actual Chromium desktop keyboard and mobile touch QA, no external services."""
import os,threading
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT/'public')))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 origin=f'http://127.0.0.1:{server.server_port}'
 url=origin+'/universe/branded-worlds/index.html'
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  for mobile in (False,True):
   c=browser.new_context(viewport={'width':375,'height':812} if mobile else {'width':1280,'height':900},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
   p=c.new_page();errors=[];egress=[];bad=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:egress.append(r.url) if not r.url.startswith(origin+'/universe/branded-worlds/') else None)
   p.on('response',lambda r:bad.append(r.url) if r.status>=400 else None)
   p.goto(url)
   def width():
    assert p.evaluate('document.documentElement.scrollWidth')<=p.viewport_size['width']+2
   def act(selector,index=0):
    loc=p.locator(selector).nth(index)
    if mobile:loc.tap()
    else:loc.focus();p.keyboard.press('Enter')
    width()
   def choose(i,note):
    act('#choices button',i)
    assert p.locator('#feedback').is_visible() and note in p.locator('#feedback').inner_text()
    assert p.locator('#choices button:disabled').count()==3
    assert p.locator('#next').is_visible()
    act('#next')
   assert p.locator('#brand-name').inner_text()=='Aureline Lodge'
   choose(1,'trail')
   assert 'trail time' in p.locator('#description').inner_text()
   choose(1,'gear storage')
   choose(0,'morning walk')
   assert p.locator('#meter').get_attribute('value')=='3'
   result=p.locator('#result').inner_text()
   assert all(x in result for x in ['An outdoor escape','Trail cabin','Sunrise guided walk','nothing was booked'])
   act('#reset');assert p.locator('#journey li').count()==0
   choose(0,'slow mornings')
   assert 'slower mornings' in p.locator('#description').inner_text()
   act('[data-world=training]')
   assert p.locator('#brand-name').inner_text()=='Northstar Service Lab'
   assert p.locator('#experience').get_attribute('data-theme')=='training'
   choose(0,'intensify')
   assert 'recover' in p.locator('#description').inner_text()
   choose(2,'bounded commitments')
   choose(0,'agreement concrete')
   assert '2 of 3' in p.locator('#result').inner_text()
   act('#reset')
   choose(1,'empathy')
   choose(2,'bounded commitments')
   choose(0,'agreement concrete')
   assert '3 of 3' in p.locator('#result').inner_text()
   assert p.evaluate('localStorage.length===0&&sessionStorage.length===0') and c.cookies()==[]
   assert not egress and not errors and not bad,(egress,errors,bad)
   p.reload();assert p.locator('#journey li').count()==0
   width()
   print(('Mobile touch' if mobile else 'Desktop keyboard')+': two full original experiences, branch-dependent text, feedback, scores, restart/reload, choice locking, responsive width, zero storage/cookies/egress PASS')
   c.close()
  browser.close()
 server.shutdown()
if __name__=='__main__':main()
