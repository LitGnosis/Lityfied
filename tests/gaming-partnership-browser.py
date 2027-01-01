"""Check investor and gaming evaluation paths over the actual built public app."""
import os,re
from pathlib import Path
from urllib.parse import urlsplit,unquote
from playwright.sync_api import sync_playwright,expect
base=os.environ.get('LITYFIED_WATCH_APP_LOCAL','http://127.0.0.1:4261').rstrip('/')
assert urlsplit(base).hostname in ('127.0.0.1','localhost')
routes={slug:'/arcade/play/'+slug for slug in ['fog-drift','sovereign-aura','tower-of-illusions','boundary-blitz']}
routes['signal-runner']='/universe/signal-runner.html'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'])
 for mobile in (False,True):
  c=b.new_context(viewport={'width':390 if mobile else 1440,'height':844 if mobile else 900},has_touch=mobile,is_mobile=mobile,reduced_motion='reduce',accept_downloads=True)
  q=c.new_page();errors=[];outside=[]
  q.on('pageerror',lambda e:errors.append(str(e)))
  q.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') or r.request.url.startswith('blob:') else (outside.append(r.request.url),r.abort()))
  r=q.goto(base+'/gaming',wait_until='domcontentloaded');assert r.status==200
  expect(q.locator('.game-feature-card')).to_have_count(5)
  expect(q.locator('.game-roadmap-grid article')).to_have_count(3)
  expect(q.locator('article.tile')).to_have_count(5)
  assert not q.locator('a[href$=".zip"]').count()
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  for slug,path in routes.items():
   a=q.locator(f'.game-feature-card a[href="{path}"]')
   assert a.count()==1 and c.request.get(base+a.get_attribute('href')).ok
   img=q.locator(f'.game-feature-card:has(a[href="{path}"]) img')
   img.scroll_into_view_if_needed()
   expect(img).to_be_visible()
   q.wait_for_function('(el)=>el.naturalWidth>0',arg=img.element_handle())
   link=q.locator(f'.game-feature-card a[href="/developers?title={slug}#brief"]')
   assert link.count()==1
   assert c.request.get(base+link.get_attribute('href')).ok
  if os.getenv('GAMING_PARTNER_SCREENSHOTS'):
   q.evaluate('window.scrollTo(0,0)');q.screenshot(path=os.getenv('GAMING_PARTNER_SCREENSHOTS')+('/mobile.png' if mobile else '/desktop.png'))
  q.locator('a[href="/developers?title=fog-drift#brief"]').click()
  expect(q.locator('select[name=title]')).to_have_value('fog-drift')
  q.locator('input[name=organization]').fill('Example Studio')
  q.locator('input[name=origin]').fill('https://example.org')
  q.locator('select[name=purpose]').select_option(label='Nonexclusive portal distribution')
  q.locator('input[name=markets]').fill('US / English')
  q.locator('textarea[name=scope]').fill('Existing-title evaluation; scope, rights, and funding to agree.')
  q.locator('input[name=adult]').check()
  q.get_by_role('button',name='Prepare brief').click()
  expect(q.locator('#prepared')).to_be_visible()
  assert 'Fog Drift: Sector 9' in q.locator('#preview').inner_text()
  assert q.locator('#email').get_attribute('href').startswith('mailto:contact@lityfied.com')
  assert q.evaluate('localStorage.length===0 && sessionStorage.length===0')
  # The new verified Watch title has its own buyer path, not a generic mailto.
  q.goto(base+'/gaming');signal=q.locator('.game-feature-card a[href="/developers?title=signal-runner#brief"]')
  (signal.tap if mobile else signal.click)()
  expect(q.locator('select[name=title]')).to_have_value('signal-runner')
  q.locator('input[name=organization]').fill('Synthetic buyer QA')
  q.locator('input[name=origin]').fill('https://example.org')
  q.locator('select[name=purpose]').select_option(label='Nonexclusive portal distribution')
  q.locator('input[name=markets]').fill('Global / English')
  q.locator('input[name=terms]').fill('Propose minimum guarantee; scope and term to agree')
  q.locator('input[name=adult]').check()
  q.get_by_role('button',name='Prepare brief').click();expect(q.locator('#prepared')).to_be_visible()
  brief=q.locator('#preview').inner_text();assert 'Signal Runner' in brief and 'minimum guarantee' in brief
  with q.expect_download() as downloaded:
   button=q.locator('#download');(button.tap if mobile else button.click)()
  assert Path(downloaded.value.path()).read_text().rstrip()==brief.rstrip()
  draft=q.locator('#email').get_attribute('href');assert 'Signal Runner' in unquote(draft) and 'contact@lityfied.com' in draft
  q.locator('input[name=organization]').fill('Edited synthetic buyer QA');expect(q.locator('#prepared')).to_be_hidden();assert q.locator('#email').get_attribute('href') is None
  assert q.evaluate('localStorage.length===0 && sessionStorage.length===0 && document.cookie===""')
  press_kit=c.request.get(base+'/universe/assets/gameplay/arcade-press-kit.txt');assert press_kit.ok and all('/developers?title='+slug+'#brief' in press_kit.text() for slug in routes)
  q.goto(base+'/invest');expect(q.get_by_role('link',name='Play & review gaming portfolio')).to_be_visible()
  expect(q.locator('#thesis')).to_be_visible();expect(q.locator('#milestones')).to_be_visible()
  expect(q.get_by_role('link',name='Request a strategic conversation')).to_have_attribute('href',re.compile('^mailto:contact@lityfied.com'))
  expect(q.get_by_role('link',name='Request a paid pilot')).to_have_attribute('href','mailto:contact@lityfied.com?subject=Lityfied%20%7C%202027%20paid%20pilot')
  assert c.request.get(base+'/commercial-studio.html').ok
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  q.goto(base+'/corporate/partner-evaluation.html');expect(q.get_by_role('link',name='Six recent Lit Gnosis parent-brand releases')).to_be_visible()
  assert q.evaluate('document.documentElement.scrollWidth<=innerWidth+1');q.goto(base+'/invest')
  assert 'Earlier motion-comic samples are withheld' in q.locator('body').inner_text()
  assert 'The Programming is a released short' not in q.locator('body').inner_text()
  q.get_by_role('link',name='Play & review gaming portfolio').click()
  expect(q.locator('.game-feature-grid')).to_be_visible()
  assert not outside,outside
  assert not errors,errors
  print('PASS', 'mobile' if mobile else 'desktop','5 actual captures, 5 demo and title links, 5 historical evaluation titles, 3 roadmap steps, Signal Runner brief download, investor link and no external requests')
  c.close()
 b.close()
