"""Public creator introduction and optional local Originals list; no real sends/playback."""
import os
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
base=os.environ['LITYFIED_WATCH_APP_LOCAL'].rstrip('/')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,height in [(1440,900),(390,844)]:
  context=b.new_context(viewport={'width':width,'height':height},is_mobile=width<500,has_touch=width<500,accept_downloads=True)
  page=context.new_page(); outside=[]; errors=[]; writes=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def route(r):
   if r.request.method!='GET':writes.append(r.request.url);r.abort()
   elif r.request.url.startswith(base+'/') or r.request.url.startswith('blob:'):r.continue_()
   else:outside.append(r.request.url);r.abort()
  page.route('**/*',route)
  res=page.goto(base+'/watch/independent',wait_until='domcontentloaded');assert res.status==200
  assert "connect-src 'none'" in res.headers.get('content-security-policy','')
  expect(page.get_by_role('heading',name='Bring your story. Keep your voice.')).to_be_visible()
  page.get_by_role('link',name='Introduce an animated project').click()
  expect(page.locator('#creator-lane')).to_have_value('Animation or microdrama')
  for key,val in [('name','Example Studio'),('project','Original short'),('region','Brazil'),('portfolio','https://example.com/?token=secret'),('summary','Introduce a short film for individual rights review.')]:page.locator('#creator-'+key).fill(val)
  page.locator('#creator-confirm').check();page.get_by_role('button',name='Prepare introduction').click()
  expect(page.locator('#creator-result')).to_be_hidden()
  page.locator('#creator-portfolio').fill('https://example.com/portfolio')
  page.get_by_role('button',name='Prepare introduction').click()
  expect(page.locator('#creator-result')).to_be_visible()
  expect(page.locator('#creator-status')).to_contain_text('Nothing has been sent')
  draft=page.locator('#creator-draft').input_value(); href=urlsplit(page.locator('#creator-mail').get_attribute('href'))
  assert href.scheme=='mailto' and href.path=='contact@lityfied.com' and parse_qs(href.query)['body'][0]==draft and 'rights review' in draft
  with page.expect_download() as event:page.get_by_role('button',name='Download text brief').click()
  assert event.value.suggested_filename=='lityfied-creator-introduction.txt'
  assert 'Example Studio' in open(event.value.path()).read()
  page.locator('#creator-project').fill('Changed');expect(page.locator('#creator-result')).to_be_hidden()
  assert not outside and not writes and not errors,(outside,writes,errors)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  page.goto(base+'/watch/originals',wait_until='domcontentloaded')
  card=page.locator('#video-2ClE9mQVAMM')
  card.locator('.original-save').click();expect(page.locator('#original-favorites')).to_contain_text('CHOOSE YOURSELF 2027')
  assert page.evaluate("localStorage.getItem('lityfied.originals.v1')") is None
  page.locator('#remember-originals').check()
  card.get_by_role('button',name='Play on Lityfied').click()
  expect(page.locator('#original-recent')).to_contain_text('CHOOSE YOURSELF 2027')
  card.get_by_role('button',name='Close player').click()
  page.reload(wait_until='domcontentloaded')
  expect(page.locator('#remember-originals')).to_be_checked();expect(page.locator('#original-favorites')).to_contain_text('CHOOSE YOURSELF 2027');expect(page.locator('#original-recent')).to_contain_text('CHOOSE YOURSELF 2027')
  assert page.locator('iframe').count()==0
  page.locator('#original-search').fill('nonexistent');expect(card).to_be_hidden()
  page.locator('#original-favorites a').click();expect(card).to_be_visible()
  page.locator('#remember-originals').uncheck();assert page.evaluate("localStorage.getItem('lityfied.originals.v1')") is None
  page.locator('#clear-originals').click();expect(page.locator('#original-favorites')).to_contain_text('No saved favorites')
  assert all(u.startswith('https://www.youtube-nocookie.com/embed/2ClE9mQVAMM') for u in outside),outside
  assert not writes and not errors,(writes,errors)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  context.close();print(f'PASS {width}x{height}: creator mail/download/validation/no writes, private favorites/recent persistence and clearing',flush=True)
 b.close()
