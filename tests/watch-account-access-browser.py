"""Real Next.js adult Watch guest-access route. No actual accounts, submissions or credentials."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ['LITYFIED_WATCH_APP_LOCAL'].rstrip('/')
endpoint=base+'/adult/api/account/status'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,args=['--no-sandbox','--disable-dev-shm-usage'])
 for width in (1440,390):
  context=b.new_context(viewport={'width':width,'height':900},is_mobile=width<500,has_touch=width<500)
  context.add_cookies([{'name':'synthetic_qa','value':'must_not_send','url':base+'/adult/api/account/status'}])
  page=context.new_page();status_requests=[];outside=[];writes=[];mock=[False];errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  def gate(r):
   req=r.request
   if req.method!='GET':writes.append(req.url);r.abort();return
   if not req.url.startswith(base+'/'):outside.append(req.url);r.abort();return
   if req.url==endpoint:
    status_requests.append(req.all_headers())
    if mock[0]:r.fulfill(status=200,content_type='application/json',body='{"enabled":true}');return
   r.continue_()
  page.route('**/*',gate)
  page.goto(base+'/watch',wait_until='domcontentloaded')
  nav=page.get_by_role('navigation',name='Watch navigation' if width>850 else 'Watch mobile navigation',exact=True)
  nav.get_by_role('button',name='Me',exact=True).click()
  drawer=page.locator('#watch-app-drawer');expect(drawer).to_be_visible()
  expect(drawer).to_contain_text('no account or cloud history is stored on this page')
  assert not status_requests
  assert not drawer.get_by_role('link',name='Open private adult account').count()
  check=drawer.get_by_role('button',name='Check invited-account access')
  with page.expect_response(lambda r:r.url==endpoint):check.click()
  expect(drawer).to_contain_text('currently unavailable')
  assert not drawer.get_by_role('link',name='Open private adult account').count()
  mock[0]=True
  with page.expect_response(lambda r:r.url==endpoint):check.click()
  expect(drawer.get_by_role('link',name='Open private adult account')).to_have_attribute('href','/adult/account/index.html')
  expect(drawer).to_contain_text('No public signup')
  assert len(status_requests)==2 and not any('cookie' in h for h in status_requests)
  assert not writes and not errors,(writes,errors)
  page.goto(base+'/watch/kids',wait_until='domcontentloaded')
  assert len(status_requests)==2 and not page.locator('#watch-account-check').count()
  assert not page.locator('a[href="/adult/account/index.html"]').count()
  assert not outside,outside
  context.close();print('PASS',width,'explicit capability only, no cookie/write, fail-closed, verified link, family isolation')
 b.close()
