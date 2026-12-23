from pathlib import Path
from playwright.sync_api import sync_playwright
import struct,json,os,tempfile
D=Path(tempfile.mkdtemp(prefix='lityfied-jingle-qa-'));PUBLIC=Path(__file__).resolve().parents[1]/'public'
host='http://127.0.0.1:38178'
html='<!doctype html><html><meta name="viewport" content="width=device-width, initial-scale=1"><main data-panel="audio"><div id="jingle"></div></main><script type="module" src="/entry.js"></script></html>'
entry="import {initJingle} from '/ai-studio/jingle.js'; initJingle(document.querySelector('#jingle'));"
rows=[]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
 for name,viewport in [('desktop',{'width':1280,'height':800}),('mobile',{'width':375,'height':812})]:
  context=browser.new_context(viewport=viewport,accept_downloads=True)
  page=context.new_page(); errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('request',lambda r:requests.append(r.url))
  def route(r):
   u=r.request.url
   if u==host+'/':r.fulfill(status=200,body=html,content_type='text/html',headers={'Content-Security-Policy':"default-src 'self'; script-src 'self'; media-src 'self' blob:; connect-src 'self'; style-src 'self'"})
   elif u==host+'/entry.js':r.fulfill(status=200,body=entry,content_type='text/javascript')
   elif u in [host+'/ai-studio/jingle.js',host+'/ai-studio/audio.js']:r.fulfill(status=200,path=str(PUBLIC/u.split(host+'/')[1]),content_type='text/javascript')
   else:r.abort()
  page.route('**/*',route);page.goto(host+'/')
  page.get_by_role('heading',name='Jingle composer').wait_for()
  page.locator('[data-input=mood]').select_option('calm' if name=='mobile' else 'uplift')
  page.locator('[data-input=seconds]').select_option('30' if name=='mobile' else '15')
  page.get_by_role('button',name='Compose').click()
  page.get_by_text('Ready:',exact=False).wait_for(timeout=30000)
  page.wait_for_function('document.querySelector("audio").readyState>=1')
  duration=page.locator('audio').evaluate('(x)=>x.duration')
  assert duration==(30 if name=='mobile' else 15)
  page.locator('audio').evaluate('(x)=>x.play()')
  page.wait_for_function('!document.querySelector("audio").paused')
  page.locator('[data-panel=audio]').evaluate('(x)=>x.hidden=true')
  page.wait_for_function('document.querySelector("audio").paused')
  page.locator('[data-panel=audio]').evaluate('(x)=>x.hidden=false')
  with page.expect_download() as downloaded:page.get_by_role('button',name='Download WAV').click()
  f=D/(name+'-browser.wav');downloaded.value.save_as(f)
  b=f.read_bytes();assert b[0:4]==b'RIFF' and struct.unpack('<I',b[40:44])[0]==duration*24000*4
  page.get_by_role('button',name='Clear preview').click()
  assert page.locator('audio').is_hidden() and page.get_by_role('button',name='Download WAV').is_disabled()
  assert not errors,errors
  assert all(u.startswith(host) or u.startswith('blob:'+host) for u in requests),requests
  rows.append({'viewport':name,'duration':duration,'download_bytes':len(b),'audio_play_pause':True,'hidden_panel_pauses':True,'reset_clears_preview':True,'requests':requests,'errors':errors})
  context.close()
 browser.close()
(D/'browser-qa.json').write_text(json.dumps(rows,indent=2));print(rows)
