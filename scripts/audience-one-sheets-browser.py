import os, io
from playwright.sync_api import sync_playwright
from pypdf import PdfReader
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4899")
cases=[('/invest','strategic-partner','/invest','Build original worlds'),('/rights','licensee','/rights','Bring stories'),('/sponsors','sponsor','/sponsors','Support original entertainment')]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox'])
 for width in (390,1440):
  context=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
  page=context.new_page()
  for route,slug,destination,title in cases:
   response=page.goto(base+route,wait_until='domcontentloaded',timeout=90000)
   assert response.status==200
   link=page.locator('a[href="/studio-licensing/'+slug+'-one-sheet.pdf"]')
   assert link.is_visible()
   with page.expect_download() as download:link.click()
   file=download.value.path()
   reader=PdfReader(file)
   assert len(reader.pages)==1 and title in reader.pages[0].extract_text()
   uris=[a.get_object()['/A']['/URI'] for a in reader.pages[0]['/Annots']]
   assert 'https://lityfied.com'+destination in uris
   assert any(u.startswith('mailto:hello@litgnosis.com') for u in uris)
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
   print(width,route,'real PDF downloaded, 1 page, valid links')
  context.close()
 browser.close()
