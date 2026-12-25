"""Decode rendered, dependency-free first-party QR SVGs; no network except loopback.
Optional QA decoder: zxing-cpp 2.3.0 (Apache-2.0); the deployed files need no library.
"""
import os,io,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from PIL import Image
from playwright.sync_api import sync_playwright
import zxingcpp
root=Path(__file__).resolve().parents[1]/'public'
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=b.new_page(viewport={'width':800,'height':800})
  for slug,url in [('books','https://lityfied.com/books'),('advertise','https://lityfied.com/studio-licensing/sponsor-one-sheet.pdf')]:
   page.goto(base+'/universe/watch-promos/qr-'+slug+'.svg')
   svg=page.locator('svg').first
   assert svg.get_attribute('aria-label')=='QR code for '+url
   for size in [1, .5]:
    width=int(svg.get_attribute('width'));svg.evaluate('(el,w)=>{el.style.width=w+"px";el.style.height=w+"px";}',int(width*size))
    image=Image.open(io.BytesIO(svg.screenshot())).convert('L')
    result=zxingcpp.read_barcode(image)
    assert result and result.text==url, (slug,size,result)
    print(f'PASS actual SVG rendered at {int(width*size)}px, decoded {result.text}')
  b.close()
finally:server.shutdown()
