from pathlib import Path
from playwright.sync_api import sync_playwright
import json,time,os
D=Path(__file__).resolve().parent
G=D.parent/'public/universe/games/boundary-blitz'
host='http://127.0.0.1:38676'
base=host+'/universe/games/boundary-blitz/'
result=[]
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  for name,viewport in [('desktop',{'width':1280,'height':920}),('mobile',{'width':375,'height':812})]:
    context=browser.new_context(viewport=viewport,has_touch=name=='mobile',is_mobile=name=='mobile')
    page=context.new_page();requests=[];errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.on('request',lambda req:requests.append(req.url))
    def route(r):
      u=r.request.url
      shared=host+'/universe/games/shared/'
      if u in [shared+'arcade-share.css',shared+'arcade-share.js']:
        name=u[len(shared):];r.fulfill(status=200,path=str(G.parent/'shared'/name),content_type='text/css' if name.endswith('.css') else 'text/javascript');return
      if not u.startswith(base):r.abort();return
      name=u[len(base):] or 'index.html'
      if name not in ['index.html','game.css','game.js','game-core.js']:r.abort();return
      mime={'html':'text/html','css':'text/css','js':'text/javascript'}[name.rsplit('.',1)[-1]]
      r.fulfill(status=200,path=str(G/name),content_type=mime,headers={'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'"})
    page.route('**/*',route);page.goto(base+'index.html')
    page.get_by_role('heading',name='Boundary Blitz').wait_for()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    page.get_by_role('button',name='Begin duel').click()
    assert page.locator('#round').text_content().startswith('Round 1')
    if name=='mobile':
      page.wait_for_timeout(120);assert page.evaluate('window.scrollY')<2
      assert page.locator('#tactic').evaluate('(e)=>e.getBoundingClientRect().top>=0 && e.getBoundingClientRect().bottom<innerHeight')
      assert page.locator('#cards').evaluate('(e)=>e.getBoundingClientRect().top<innerHeight')
    if name=='desktop':
      page.keyboard.press('p');assert page.locator('#tactic').inner_text()=='Paused'
      t=page.locator('#timer').inner_text();page.wait_for_timeout(1100);assert page.locator('#timer').inner_text()==t
      page.keyboard.press('p')
      page.keyboard.press('m');assert page.locator('#mute').inner_text()=='Sound on'
      page.keyboard.press('m')
    else:
      page.get_by_role('button',name='Pause',exact=True).tap();assert page.locator('#tactic').inner_text()=='Paused'
      page.get_by_role('button',name='Resume',exact=True).tap()
    key_for={'Guilt gambit':('clarify','1'),'False urgency':('verify','2'),'Scope expansion':('limit','3'),'Dismissive interruption':('redirect','4')}
    counts=0
    while page.locator('body').get_attribute('data-phase')=='playing':
      deadline=time.monotonic()+9
      while page.locator('body').get_attribute('data-phase')=='playing' and 'Incoming tactic' not in page.locator('#round').text_content():
        assert time.monotonic()<deadline
        page.wait_for_timeout(100)
      if page.locator('body').get_attribute('data-phase')!='playing':break
      tactic=page.locator('#tactic').inner_text();card,key=key_for[tactic];button=page.locator('[data-card='+card+']')
      assert button.is_enabled()
      if name=='mobile':button.tap()
      elif counts%2==0:page.keyboard.press(key)
      else:button.click()
      counts+=1
      assert counts<=10
    assert page.locator('body').get_attribute('data-phase')=='won';assert page.locator('#shield').inner_text()=='0 / 150';assert int(page.locator('#score').inner_text())>1000
    page.screenshot(path=str(D/(name+'-win.png')),full_page=True)
    old=page.locator('#opponent').inner_text()
    if name=='desktop':page.keyboard.press('r')
    else:page.get_by_role('button',name='Restart').tap()
    assert page.locator('body').get_attribute('data-phase')=='playing';assert page.locator('#score').inner_text()=='0';assert page.locator('#shield').inner_text()=='150 / 150';assert page.locator('#opponent').inner_text()!=old
    page.screenshot(path=str(D/(name+'-restart.png')),full_page=True)
    assert not errors,errors;assert all(u.startswith(base) or u in [host+'/universe/games/shared/arcade-share.css',host+'/universe/games/shared/arcade-share.js'] for u in requests),requests
    result.append({'viewport':name,'click_keyboard_touch_win':True,'rounds_to_win':counts,'restart_new_opponent':True,'pause_resume':True,'no_horizontal_overflow':True,'requests':requests,'errors':errors})
    context.close()
  browser.close()
(D/'browser-qa.json').write_text(json.dumps(result,indent=2));print(result)

