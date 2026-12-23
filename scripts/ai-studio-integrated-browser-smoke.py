"""Actual local or deployed browser smoke; no payment, hosted generation, or outbound submission."""
import argparse,json,os,tempfile,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser();ap.add_argument('--origin',default='http://127.0.0.1:24437');ap.add_argument('--screenshot-dir',default='/tmp/lity-ai-qa');ap.add_argument('--render',action='store_true');args=ap.parse_args()
origin=args.origin.rstrip('/');out=Path(args.screenshot_dir);out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/lityfied-release-20261222/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for name,viewport,touch in [('desktop',{'width':1280,'height':900},False),('phone',{'width':390,'height':844},True)]:
  cx=b.new_context(viewport=viewport,has_touch=touch,is_mobile=touch,accept_downloads=True);p=cx.new_page();errs=[];egress=[]
  p.on('pageerror',lambda err:errs.append(str(err)))
  p.on('request',lambda req:egress.append(req.url) if req.url.startswith(('http://','https://')) and not req.url.startswith(origin+'/') else None)
  response=p.goto(origin+'/ai-studio',wait_until='domcontentloaded');assert response.status==200,response.status
  csp=response.headers.get('content-security-policy','');assert "connect-src 'self'" in csp and 'unsafe-eval' not in csp and 'frame-ancestors' in csp,csp
  p.get_by_role('heading',name='Writing & showrunner planning').wait_for()
  p.get_by_label('Project title').fill('QA synthetic story');p.get_by_label('Draft text').fill('A lantern lights the path home.')
  p.get_by_role('button',name='Save local checkpoint').click();p.get_by_text('Saved on this device. Up to 12 checkpoints retained.').wait_for()
  p.get_by_label('Draft text').fill('Temporary changed draft');p.once('dialog',lambda d:d.accept());p.get_by_role('button',name='Restore selected checkpoint').click();assert p.get_by_label('Draft text').input_value()=='A lantern lights the path home.'
  with p.expect_download() as dl:p.get_by_role('button',name='Export Showrunner reference kit').click()
  path=out/(name+'-kit.json');dl.value.save_as(path);d=json.loads(path.read_text());assert d['schema']=='lityfied-showrunner-kit' and d['brief']['name']=='QA synthetic story'
  p.once('dialog',lambda d:d.accept());p.get_by_role('button',name='Clear saved writing checkpoints').click();assert p.evaluate("localStorage.getItem('lityfied.ai-studio.writing.v1')") is None
  p.locator('[data-workspace=audio]').click();p.get_by_role('heading',name='Audio workshop').wait_for()
  p.locator('[data-audio=caption]').fill('0.000\t1.000\tA lantern.\n1.000\t2.000\tA choice.')
  with p.expect_download() as dl:p.locator('[data-audio=caption-vtt]').click()
  path=out/(name+'.vtt');dl.value.save_as(path);assert 'WEBVTT' in path.read_text()
  p.locator('[data-workspace=image]').click();p.get_by_role('heading',name='Artwork composition').wait_for()
  p.get_by_label('Canvas format').select_option('square');p.get_by_label('Title',exact=True).fill('Lityfied QA')
  with p.expect_download() as dl:p.get_by_role('button',name='Download PNG').click()
  path=out/(name+'.png');dl.value.save_as(path)
  import struct
  data=path.read_bytes();assert data[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',data[16:24])==(1080,1080)
  p.locator('[data-workspace=animation]').click();p.get_by_role('heading',name='Local animation studio').wait_for()
  with p.expect_download() as dl:p.get_by_role('button',name='Download SRT captions').click()
  pth=out/(name+'.srt');dl.value.save_as(pth);assert '-->' in pth.read_text()
  if args.render and not touch:
   p.get_by_label('I confirm the selected media and text').check()
   p.get_by_role('button',name='Render real WebM video').click()
   p.get_by_role('link',name='Download recorded WebM').wait_for(timeout=45000)
   with p.expect_download() as dl:p.get_by_role('link',name='Download recorded WebM').click()
   dest=out/'lityfied-browser-12s-review.webm';dl.value.save_as(dest)
   probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(dest)]));assert any(s['codec_type']=='video' and s['width']==1280 for s in probe['streams']);print('actual desktop browser WebM',dest,dest.stat().st_size)
  p.locator('[data-workspace=lore]').click();p.get_by_role('heading',name='Lore & continuity workspace').wait_for()
  p.get_by_role('searchbox',name='Search public lore').fill('Cipher-9');assert p.locator('.lore-result').count()>=1
  p.locator('[data-workspace=commercial]').click();p.get_by_role('heading',name='Commercial proposal & milestone planner').wait_for()
  p.locator('#commercial-plan-project').fill('Fictional QA brief');p.locator('#commercial-plan-audience').fill('Adults; introduce a fictional book')
  p.get_by_role('button',name='Build local proposal plan').click();assert p.locator('#commercial-plan-output').input_value()
  with p.expect_download() as dl:p.get_by_role('button',name='Download plan JSON').click()
  pth=out/(name+'-plan.json');dl.value.save_as(pth);assert pth.stat().st_size>100
  # Test localized navigation and RTL without assuming translation of all controls.
  for lang in ['es','pt','fr','hi','ja','ar','de','ko','id','it','zh','en']:
   p.locator('#language').select_option(lang);assert p.locator('html').get_attribute('dir')==('rtl' if lang=='ar' else 'ltr')
   assert p.evaluate('document.documentElement.scrollWidth')<=viewport['width']+2,(lang,p.evaluate('document.documentElement.scrollWidth'))
  p.locator('[data-workspace=writing]').click();p.screenshot(path=str(out/(name+'-workspace.png')),full_page=False)
  assert not errs and not egress,(errs,egress)
  assert cx.cookies()==[],cx.cookies()
  print(name,'PASS: route/CSP, all six workspace entrypoints, writing save/restore/delete, real exports, 12 nav languages, no external requests or cookies, viewport')
  cx.close()
 b.close()
