"""Actual production-shaped Originals route, desktop and mobile. Do not contact YouTube."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ['LITYFIED_WATCH_APP_LOCAL'].rstrip('/')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox'])
 for width,height in [(1440,900),(390,844)]:
  context=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,reduced_motion='reduce')
  page=context.new_page(); outside=[]; errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:'):r.continue_()
   else:outside.append(r.request.url);r.abort()
  page.route('**/*',route)
  res=page.goto(base+'/watch/originals',wait_until='domcontentloaded');assert res.status==200
  assert 'frame-src https://www.youtube-nocookie.com' in res.headers.get('content-security-policy','')
  expect(page.locator('.original-card')).to_have_count(55)
  expect(page.locator('.original-card').first).to_have_attribute('id','video-PiAIbvUwSxo')
  expect(page.locator('.original-image')).to_have_count(55)
  assert page.locator('.original-image').first.evaluate("(img)=>img.decode().then(()=>img.naturalWidth===480&&img.naturalHeight===270)")
  assert page.locator('iframe').count()==0 and not outside
  expect(page.locator('#original-format')).to_be_visible()
  page.locator('#original-format').select_option('short')
  expect(page.locator('.original-card:visible')).to_have_count(42)
  page.locator('#original-search').fill('Choose Yourself');expect(page.locator('.original-card:visible')).to_have_count(1)
  card=page.locator('#video-2ClE9mQVAMM');expect(card).to_be_visible()
  expect(card.locator('a')).to_have_attribute('href','https://www.youtube.com/shorts/2ClE9mQVAMM')
  card.get_by_role('button',name='Play on Lityfied').click()
  expect(card.locator('iframe')).to_have_attribute('src','https://www.youtube-nocookie.com/embed/2ClE9mQVAMM?autoplay=1&rel=0')
  card.get_by_role('button',name='Close player').click();expect(card.locator('iframe')).to_have_count(0)
  assert all(u.startswith('https://www.youtube-nocookie.com/embed/2ClE9mQVAMM') for u in outside),outside
  page.locator('#original-clear').click();expect(page.locator('.original-card:visible')).to_have_count(55)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  outside.clear();page.goto(base+'/watch',wait_until='domcontentloaded')
  expect(page.locator('#shelf-originals')).to_be_visible()
  expect(page.locator('#shelf-originals .wr-original-art')).to_have_count(4)
  assert page.locator('#shelf-originals .wr-original-art').first.evaluate("(img)=>img.decode().then(()=>img.naturalWidth===480)")
  expect(page.locator('#shelf-originals').get_by_role('link',name='Browse all 55 ›')).to_have_attribute('href','/watch/originals')
  page.locator('#watch-app-shell .watch-app-search').click()
  page.locator('#watch-app-query').fill('Amnesia')
  expect(page.locator('.watch-app-original-matches li')).to_have_count(2)
  assert not outside and not errors,(outside,errors)
  context.close();print(f'PASS {width}x{height}: 55 public Originals, filter, privacy-gated official player and fallback, search and adult frontdoor',flush=True)
 b.close()
