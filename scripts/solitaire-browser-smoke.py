import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
URL=os.environ.get('SOLITAIRE_TEST_URL','http://127.0.0.1:4184/games/lit-gnosis-solitaire/')
OUT=Path(os.environ.get('SOLITAIRE_QA_DIR') or tempfile.mkdtemp(prefix='solitaire-browser-'))
OUT.mkdir(parents=True,exist_ok=True)
def cent(rect):return (rect['x']+rect['width']/2,rect['y']+rect['height']/2)
def endpoint(p):return f"[data-zone={p['zone']}][data-pile='{p['pile']}']"
def drag_source(p):return endpoint(p)+f"[data-index='{p['index']}']"
def prove(p):
    proof=p.evaluate("async () => (await import('/games/lit-gnosis-solitaire/engine.mjs')).deal(1).proof")
    for step in proof:
        col,suit=step['source'],step['suit']
        if col==7:
            p.locator("[data-zone='stock']").click()
            p.locator("[data-zone='waste']").click()
        else:
            p.locator(f"[data-zone='tableau'][data-pile='{col}'].face").last.click()
        p.locator(f"[data-zone='foundation'][data-pile='{suit}']").click()
    p.get_by_text('You broke the pattern.').wait_for()
    assert p.locator('#score-label').inner_text()=='Score 625'
def get_first(p):
    # Use public engine to find a legal inter-column move, then exercise actual user routing and event handlers.
    return p.evaluate("""async () => { const e=await import('/games/lit-gnosis-solitaire/engine.mjs');
    for(let n=1;n<=64;n++){let s=e.deal(n).state;
      for(let a=0;a<7;a++)for(let b=0;b<7;b++){let f={zone:'tableau',pile:a,index:s.tableau[a].length-1},t={zone:'tableau',pile:b,index:-1};if(e.canMove(s,f,t))return {n,from:f,to:t};}
    } throw new Error('Missing legal drag'); }""")
def choose(p,n):
    p.select_option('#deal-number',str(n));p.locator('#new-deal').click()
def errors(p):
    msgs=[]
    p.on('pageerror',lambda e:msgs.append(str(e)))
    p.on('console',lambda e:msgs.append(e.text) if e.type=='error' else None)
    return msgs
with sync_playwright() as playwright:
 b=playwright.chromium.launch(executable_path=os.environ.get('SOLITAIRE_CHROMIUM') or None,headless=True,args=['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--disable-gpu','--single-process','--no-zygote'])
 desk=b.new_page(viewport={'width':1440,'height':1050})
 problems=errors(desk)
 reqs=[]
 desk.on('request',lambda r:reqs.append(r.url))
 assert desk.goto(URL,wait_until='networkidle').ok
 desk.locator('.card.face').first.wait_for()
 desk.locator('#hint').click()
 assert desk.locator('.hint-from').count()==1 and desk.locator('#status').inner_text().startswith('Hint:')
 desk.locator("[data-zone='stock']").focus()
 desk.keyboard.press('Enter')
 assert desk.locator("[data-zone='waste']").count()==1
 desk.locator('#undo').click()
 assert desk.locator("[data-zone='waste']").count()==0
 move=get_first(desk);choose(desk,move['n'])
 dest=desk.locator(endpoint(move['to'])+'.face').last
 prior=desk.locator(endpoint(move['to'])+'.face').count()
 desk.locator(drag_source(move['from'])).drag_to(dest)
 assert desk.locator(endpoint(move['to'])+'.face').count()==prior+1
 desk.locator('#undo').click()
 assert desk.locator(endpoint(move['to'])+'.face').count()==prior
 # Keyboard source and invalid self click/escape.
 desk.locator(drag_source(move['from'])).focus();desk.keyboard.press('Enter')
 assert desk.locator("[data-zone='tableau'][aria-pressed='true']").count()==1
 desk.keyboard.press('Escape');assert desk.locator("[data-zone='tableau'][aria-pressed='true']").count()==0
 choose(desk,1); desk.screenshot(path=str(OUT/'desktop-game.png'),full_page=True); prove(desk)
 desk.screenshot(path=str(OUT/'desktop-win.png'),full_page=True)
 assert {x.split('/')[2] for x in reqs if x.startswith(('http://','https://'))}=={URL.split('/')[2]},reqs
 assert not [x for x in problems if 'favicon.ico' not in x],problems

 mode=b.new_page(viewport={'width':1024,'height':880}); mode.clock.install()
 problems2=errors(mode);mode.goto(URL,wait_until='load');mode.locator('.settings summary').click();mode.select_option('#time-limit','5')
 mode.locator('[data-mode=timed]').click();mode.locator("[data-zone='stock']").click()
 mode.clock.fast_forward(61_000); assert mode.locator('#time-label').inner_text()=='3:59'
 mode.locator('#pause').click()
 mode.clock.fast_forward(10_000); assert mode.locator('#time-label').inner_text()=='3:59'
 mode.locator('#save').click();mode.reload(wait_until='load');mode.locator('.settings summary').click();mode.locator('#load').click()
 assert mode.locator('#pause').inner_text()=='Resume clock' and mode.locator('#time-label').inner_text()=='3:59'
 mode.locator('#pause').click();mode.clock.fast_forward(239_500)
 mode.get_by_text('This time the clock won.').wait_for()
 assert mode.locator('#time-label').inner_text()=='0:00'
 mode.locator('#loss-relaxed').click();assert not mode.locator('#time-label').is_visible()
 assert mode.locator("[data-zone='waste']").count()==1
 assert not [x for x in problems2 if 'favicon.ico' not in x],problems2

 mob=b.new_page(viewport={'width':320,'height':740},has_touch=True,is_mobile=True,device_scale_factor=1)
 mproblems=errors(mob);mob.goto(URL,wait_until='networkidle')
 assert mob.evaluate('document.documentElement.scrollWidth===innerWidth')
 mob.screenshot(path=str(OUT/'mobile-solitaire.png'),full_page=True)
 move=get_first(mob);choose(mob,move['n'])
 src=mob.locator(drag_source(move['from']))
 dest=mob.locator(endpoint(move['to'])+'.face').last
 count=mob.locator(endpoint(move['to'])+'.face').count()
 x,y=cent(src.bounding_box());dx,dy=cent(dest.bounding_box())
 cdp=mob.context.new_cdp_session(mob)
 cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
 cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':(x+dx)/2,'y':(y+dy)/2}]})
 cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':dx,'y':dy}]})
 cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 assert mob.locator(endpoint(move['to'])+'.face').count()==count+1
 assert not [x for x in mproblems if 'favicon.ico' not in x],mproblems
 mem=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
 mem.add_init_script('Math.random = () => .9999;') # unshuffled IDs, deterministic for testing
 mem.goto(URL,wait_until='networkidle')
 mem.locator('[data-view=memory]').tap()
 mem.locator('[data-memory="0"]').tap();mem.locator('[data-memory="1"]').tap()
 mem.get_by_text('Choose a new pair.').wait_for()
 for i in range(8):
    mem.locator(f'[data-memory="{i}"]').tap()
    mem.locator(f'[data-memory="{i+8}"]').tap()
 assert mem.locator('.memory-tile.matched').count()==16
 assert mem.locator('#memory-status').inner_text()=='You matched all eight pairs in 9 turns.'
 assert mem.evaluate('document.documentElement.scrollWidth===innerWidth')
 mem.screenshot(path=str(OUT/'mobile-memory-win.png'),full_page=True)
 print('Screenshots:',OUT); print('Browser verified: full 52-card win, keyboard/SR labels, hint, undo, mouse and 320px touch drag, 5-minute timed loss, pause, local save on reload, relaxed continuation, and all eight Oracle matches.')
 b.close()
