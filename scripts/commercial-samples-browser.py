"""Test actual six sample assets and CTA flow from the local published page."""
import os
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4901")
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for width in (390,1440):
  ctx=browser.new_context(viewport={'width':width,'height':900})
  page=ctx.new_page()
  assert page.goto(base+'/commercial-studio.html',wait_until='domcontentloaded').status==200
  samples=page.locator('#industry-motion-samples .sample-card video');assert samples.count()==6
  for i in range(6):
   v=samples.nth(i);assert v.get_attribute('preload')=='none'
   v.scroll_into_view_if_needed()
   data=v.evaluate("""async v=>{await v.play();await new Promise((resolve,reject)=>{let timeout=setTimeout(()=>reject(new Error('play timeout')),5000); const check=()=>{if(v.currentTime>0.1){clearTimeout(timeout);resolve()}else requestAnimationFrame(check)};check()});v.pause();return {w:v.videoWidth,h:v.videoHeight,d:v.duration}}""")
   assert data['w']==1920 and data['h']==1080 and 8.9<=data['d']<=9.1,data
  page.locator('#industry-motion-samples .sample-card').first.locator('a.cta').click()
  assert page.locator('#brief-project').is_visible()
  assert page.locator('#brief-industry').input_value()=='Hotels / resorts'
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  print(f'{width}px: all six actual 1080p MP4s played, 9 seconds, and industry CTA opened prefilled brief.')
  ctx.close()
 browser.close()
