"""Test actual named family entry, match input, and isolation on Next production."""
from os import environ
from playwright.sync_api import sync_playwright
origin=environ['VALLEY_ORIGIN']
relative='/family/lantern-valley-racers/'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=environ.get('CHROMIUM'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--single-process','--no-zygote'])
 ctx=b.new_context()
 page=ctx.new_page()
 errors=[];requests=[]
 page.on('pageerror',lambda err:errors.append(str(err)))
 page.on('request',lambda r:requests.append(r.url))
 page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 page.add_init_script("""window.calls=[]; for(const name of ['getItem','setItem','removeItem','clear'])Storage.prototype[name]=function(){window.calls.push('storage')}; Object.defineProperty(document,'cookie',{get(){window.calls.push('cookie read');return ''},set(){window.calls.push('cookie write');}});window.fetch=()=>{window.calls.push('fetch');throw Error('Unexpected fetch')};navigator.sendBeacon=()=>{window.calls.push('beacon');return false};if(navigator.serviceWorker)navigator.serviceWorker.register=()=>{window.calls.push('worker');return Promise.reject(Error('Unexpected worker'))};if(window.indexedDB)indexedDB.open=()=>{window.calls.push('database');throw Error('Unexpected database')};""")
 cdp=ctx.new_cdp_session(page)
 page.clock.install()
 def button(s):
  return page.locator('#'+s)
 def activate(s,touch=True):
  loc=button(s)
  if not touch:loc.press('Enter');return
  loc.scroll_into_view_if_needed()
  b=loc.bounding_box();pt={'x':b['x']+b['width']/2,'y':b['y']+b['height']/2}
  cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pt]})
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 for w,h in [(320,568),(390,844),(430,932),(768,1024),(844,390),(1024,768),(1366,768),(1440,900)]:
  page.set_viewport_size({'width':w,'height':h})
  response=page.goto(origin+relative+'index.html')
  assert response.status==200
  hd=response.headers
  assert "script-src 'sha256-" in hd['content-security-policy']
  assert all(k in hd['content-security-policy'] for k in ["connect-src 'none'","worker-src 'none'","frame-ancestors 'none'"])
  assert hd['cache-control']=='no-store' and hd['referrer-policy']=='no-referrer' and 'set-cookie' not in hd
  assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
  assert page.locator('a, iframe, form[action], script:not([src])').count()==0
  if w in [390,1440]:
   touch=w==390;cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':touch})
   if touch:
    activate('go');page.clock.run_for(600);activate('hop');activate('pause')
    page.clock.run_for(30);old=button('progress').text_content();page.clock.run_for(500);assert button('progress').text_content()==old
    activate('pause')
    lane=1
    line=[0,1,2,1,0,2,1,2,0,1,0,2,1,2,0,1]
    for _ in range(160):
     z=int(button('progress').text_content().split(' ')[0])
     if any(z<74+i*42<z+21 and l==lane for i,l in enumerate(line)):
      direction='right' if lane==0 else 'left';activate(direction);lane+=1 if direction=='right' else -1
     page.clock.run_for(255)
     if button('result').is_visible():break
    assert 'finished first' in button('result').text_content(),button('result').text_content()
    activate('go');assert button('result').is_hidden()
    print('390×844 full CDP touch first place; actual steering, hop, pause and retry.',flush=True)
   else:
    activate('view',False);page.locator('#view[aria-pressed=true]').wait_for(timeout=5000)
    activate('view',False);page.locator('#view[aria-pressed=false]').wait_for(timeout=5000)
    activate('sound',False);assert page.locator('#sound').get_attribute('aria-pressed')=='true'
    activate('sound',False);assert page.locator('#sound').get_attribute('aria-pressed')=='false'
    button('course').select_option('1')
    assert button('course-name').text_content()=='Peach Orchard'
    activate('go',False);page.keyboard.press('ArrowLeft');page.keyboard.press('ArrowRight');page.keyboard.press('ArrowUp')
    page.clock.run_for(46000)
    result=button('result').text_content();assert 'finished the trail' in result,result
    activate('go',False);assert button('result').is_hidden()
    page.clock.run_for(46000)
    result=button('result').text_content();assert 'Try steering or hopping' in result and 'first' not in result,result
    print('1440×900 full keyboard Peach Orchard race; deliberate lower place and unranked idle retry.',flush=True)
   cdp.send('Emulation.setTouchEmulationEnabled',{'enabled':False})
  if w==1366:
   activate('go',False)
   page.clock.run_for(46000)
   result=button('result').text_content();assert 'Try steering or hopping' in result and 'first' not in result,result
   print('1366×768 idle Daisy Lane reaches a helpful unranked finish, not a win.',flush=True)
  assert page.evaluate('window.calls')==[]
  assert not ctx.cookies()
  print(f'{w}×{h} clean isolated entry, no overflow or data access',flush=True)
 assert not errors,errors
 assert all(r.startswith(origin+relative) for r in requests),requests
 b.close()
