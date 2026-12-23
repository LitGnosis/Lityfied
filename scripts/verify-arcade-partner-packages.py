#!/usr/bin/env python3
"""Validate reproducible archive integrity, extract into nested routes, and exercise real games.

Require installed Playwright and browser executable (no install/download attempted).
This is a local smoke test; desktop + mobile touch emulation are not certification
or a physical device/controller interoperability test.
"""
import argparse, functools, hashlib, importlib.util, json, os, re, stat, tempfile, threading
from pathlib import Path, PurePosixPath
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('arcade_builder',ROOT/'scripts/build-arcade-partner-packages.py')
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
def sha(data):return hashlib.sha256(data).hexdigest()
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 # Disable avoidable favicon 404s without making a mock game response.
 def do_GET(self):
  if self.path.endswith('/favicon.ico'):
   self.send_response(204);self.end_headers();return
  super().do_GET()
def validate_zip(archive,dest,slug,expected_hash):
 assert sha(archive.read_bytes())==expected_hash
 with ZipFile(archive) as pack:
  assert pack.testzip() is None
  infos=pack.infolist(); names=[f.filename for f in infos]
  assert len(names)==len(set(names))
  for f in infos:
   path=PurePosixPath(f.filename)
   assert path.as_posix()==f.filename and len(path.parts)==1 and not path.is_absolute() and '..' not in path.parts
   assert not stat.S_ISLNK(f.external_attr>>16) and f.file_size<2000000 and not f.is_dir()
  checks=dict((line.split('  ',1)[1],line.split('  ',1)[0]) for line in pack.read('SHA256SUMS').decode().splitlines())
  assert set(checks)==set(names)-{'SHA256SUMS'}
  assert all(sha(pack.read(name))==checksum for name,checksum in checks.items())
  manifest=json.loads(pack.read('manifest.json'));assert manifest['slug']==slug and manifest['entry']=='index.html'
  allowed={'README.txt','INTEGRATION.md','manifest.json','SHA256SUMS',*(item['path'] for item in manifest['files'])}
  assert allowed==set(names)
  expected_meta=builder.CATALOG[slug]
  expected={'index.html':expected_meta['source'],**{x:str(PurePosixPath(expected_meta['source']).parent/x) for x in expected_meta['assets']},**expected_meta.get('locales',{}),**expected_meta.get('shared',{})}
  assert {item['path']:item['source'] for item in manifest['files']}=={key:'public/'+val for key,val in expected.items()}
  for item in manifest['files']:
   data=pack.read(item['path']);original=builder.source_bytes(item['source'].removeprefix('public/'))
   assert len(data)==item['size_bytes'] and sha(data)==item['sha256'] and sha(original)==item['source_sha256']
   expected_data=builder.adapt_html(original,slug) if item['path'].endswith('.html') else original
   assert data==expected_data
  dest.mkdir(parents=True)
  for name in names:(dest/name).write_bytes(pack.read(name))
 return manifest
def run_case(page,slug,base,mobile,engine):
 def click(loc):
  loc=page.locator(loc) if isinstance(loc,str) else loc
  if mobile:loc.tap()
  else:loc.click()
  page.wait_for_timeout(100)
 assert page.goto(base+'index.html').status==200
 if slug=='crystal-awakening':
  page.locator('#board .tile').first.wait_for()
  before=int(page.locator('#moves').inner_text())
  click('#hint');ids=page.locator('.tile.suggest').evaluate_all('(els)=>els.map(x=>x.dataset.pos)')
  assert len(ids)==2
  for i in ids:click('[data-pos="'+i+'"]')
  assert int(page.locator('#moves').inner_text())==before-1
  page.reload();assert int(page.locator('#moves').inner_text())==before-1
  evidence='Valid hinted swap; exact move count survives reload.'
 elif slug=='illusion-breaker-ascension':
  click('#start');page.wait_for_function("!document.querySelector('#objective').hidden")
  assert 'Glass Market' in page.locator('#hud').inner_text()
  page.reload();assert page.locator('#resume').is_enabled()
  click('#resume');assert 'Glass Market' in page.locator('#hud').inner_text()
  click('#pause');assert page.locator('#pause').inner_text()=='Continue'
  evidence='Story started, saved room resumes after reload, pause works.'
 elif slug=='shadow-runner':
  click('#start');assert page.locator('#pause').is_enabled()
  if mobile:click('#left');click('#jump')
  else:page.keyboard.press('ArrowLeft');page.keyboard.press('ArrowUp')
  click('#shield');assert 'Shield (0)' in page.locator('#shield').inner_text()
  click('#pause');assert page.locator('#pause').inner_text()=='Resume'
  evidence='Run started; lane/jump action, shield consumption and pause verified. Optional 3D not certified.'
 elif slug=='seven-gates-reborn':
  click('#play');page.wait_for_function("document.querySelector('#stage').dataset.state==='playing'")
  before=int(page.locator('#stage').get_attribute('data-player-x'))
  if mobile:
   # Real tap sends a movement pulse; no fabricated gamepad input.
   click('[data-input=right]')
  else:
   page.locator('#view').focus();page.keyboard.down('ArrowRight');page.wait_for_timeout(140);page.keyboard.up('ArrowRight')
  assert int(page.locator('#stage').get_attribute('data-player-x'))>before
  click('#pause');assert page.locator('#stage').get_attribute('data-state')=='paused'
  evidence='Awakened, actual movement and pause verified.'
 else:
  for name,language in [('index.html','en'),('es.html','es'),('pt-br.html','pt-br')]:
   if not page.url.endswith(name):
    link=page.locator('nav a[href="./'+name+'"]')
    assert link.count()==1
    click(link)
   assert page.evaluate('document.documentElement.lang.toLowerCase()')==language
   plan=page.evaluate("()=>[...tiles.values()].filter(t=>t.type==='wire').map(t=>({r:t.r,c:t.c,mask:t.mask,answer:t.answer,size:LEVELS[levelIndex].size}))")
   for t in plan:
    value=t['mask']
    for _ in range(4):
     if value==t['answer']:break
     click(page.locator('#board').locator(':scope > *').nth(t['r']*t['size']+t['c']))
     value=((value<<1)&15)|(value>>3)
   assert 'good' in page.locator('#status').get_attribute('class') and page.locator('#next').is_visible()
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
  click('#next');assert page.evaluate('levelIndex')==1
  evidence='Actual first puzzle solved in all three languages using local package navigation; next puzzle opens.'
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
 return evidence
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('--packages-dir',type=Path,required=True);p.add_argument('--engine',choices=['chromium','firefox','webkit'],default='chromium')
 p.add_argument('--executable');p.add_argument('--report',type=Path)
 a=p.parse_args();source=a.packages_dir.resolve();register=json.loads((source/'bundle-checksums.json').read_text());rows=register['packages']
 assert rows and len({row['game'] for row in rows})==len(rows)
 report={'source_revision':register['source_revision'],'archives':[],'browser_cases':[],'notes':['Actual extracted archive tests; no public publication or rights granted.','No physical mobile hardware or gamepad/controller mapping verified.']}
 with tempfile.TemporaryDirectory(prefix='lityfied-exports-qa-') as tmp:
  workspace=Path(tmp);extract=workspace/'portal'/'evaluation';second=workspace/'repeat'
  repeated={r['game']:r for r in builder.build(second,[r['game'] for r in rows])}
  for row in rows:
   slug=row['game'];assert slug in builder.CATALOG and row['archive']==slug+'-evaluation.zip'
   assert repeated[slug]['sha256']==row['sha256'],('Non-deterministic ZIP or changed source revision',slug)
   m=validate_zip(source/row['archive'],extract/slug,slug,row['sha256'])
   assert m['source_revision']==register['source_revision']
   report['archives'].append({**row,'integrity':'PASS','reproducibility':'PASS','allowlisted_assets':len(m['files'])})
  server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=tmp))
  threading.Thread(target=server.serve_forever,daemon=True).start()
  prefix=f'http://127.0.0.1:{server.server_port}/portal/evaluation/'
  with sync_playwright() as pw:
   options={'headless':True}
   if a.executable:options['executable_path']=a.executable
   elif a.engine=='chromium' and os.environ.get('CHROMIUM'):options['executable_path']=os.environ['CHROMIUM']
   if a.engine=='chromium':options['args']=['--no-sandbox']
   browser=getattr(pw,a.engine).launch(**options);report['engine']=a.engine;report['browser_version']=browser.version
   for mobile in (False,True):
    for row in rows:
     slug=row['game'];base=prefix+slug+'/'
     settings={'viewport':{'width':390,'height':844} if mobile else {'width':1440,'height':900},'has_touch':mobile,'device_scale_factor':1}
     if a.engine!='firefox':settings['is_mobile']=mobile
     context=browser.new_context(**settings);outbound=[];errors=[];bad=[];requests=[]
     def route(r):
      requests.append(r.request.url)
      if r.request.url.startswith(base):r.continue_()
      else:outbound.append(r.request.url);r.abort()
     context.route('**/*',route)
     page=context.new_page();page.on('pageerror',lambda error:errors.append(str(error)))
     page.on('response',lambda response: bad.append((response.status,response.url)) if response.status>=400 else None)
     evidence=run_case(page,slug,base,mobile,a.engine)
     assert not outbound and not errors and not bad,(slug,outbound,errors,bad)
     assert context.cookies()==[]
     case={'game':slug,'view':'390×844 touch emulation' if mobile else '1440×900 desktop','result':'PASS','evidence':evidence,'network':'Only nested archive URL requests; no external requests','request_count':len(requests),'cookies':0}
     report['browser_cases'].append(case);print(json.dumps(case),flush=True);context.close()
   browser.close()
  server.shutdown()
 if a.report:
  out=a.report.resolve()
  if out==builder.PUBLIC.resolve() or builder.PUBLIC.resolve() in out.parents:raise ValueError('Private report cannot be written to public/')
  out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
 print(json.dumps({'archives_verified':len(report['archives']),'browser_cases_passed':len(report['browser_cases']),'engine':report['engine'],'version':report['browser_version']},indent=2))
if __name__=='__main__':main()
