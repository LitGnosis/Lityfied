"""Private channel builder browser QA; run with public directory served locally."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os, http.server, threading, functools
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
    def end_headers(self):
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; media-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        super().end_headers()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(Path(__file__).resolve().parents[1]/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=os.getenv('CHANNEL_QA_BASE',f'http://127.0.0.1:{server.server_port}')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
    for width,height in [(1440,900),(375,812)]:
        context=browser.new_context(viewport={'width':width,'height':height},accept_downloads=True)
        page=context.new_page(); errors=[]; unexpected=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(BASE+'/') else (unexpected.append(route.request.url),route.abort()))
        page.goto(BASE+'/universe/creator-channels.html')
        page.locator('#channel-name').fill('Private pilot')
        page.locator('#source-title').fill('Public playlist')
        page.locator('#source-url').fill('https://www.youtube.com/playlist?list=PL1234567890')
        page.locator('#source-form button').click()
        assert page.locator('#count').inner_text()=='1 source'
        page.locator('#source-file').set_input_files({'name':'feed.xml','mimeType':'application/xml','buffer':b'<rss version="2.0"><channel><item><title>My episode</title><enclosure url="https://media.public-site.com/episode.mp4"/></item><item><title>&lt;img src="https://bad.example/"&gt;</title><enclosure url="https://media.public-site.com/clip.mp3"/></item><item><title>Bad</title><enclosure url="http://127.0.0.1/a.mp4"/></item></channel></rss>'})
        page.locator('#import-file').click()
        page.wait_for_function("document.querySelector('#count').textContent==='3 sources'")
        assert page.locator('#lineup img').count()==0
        page.get_by_role('button',name='Move up My episode').click()
        assert 'My episode' in page.locator('#lineup li').first.inner_text()
        assert page.locator('#export').is_disabled()
        page.locator('#rights').check()
        with page.expect_download() as event:
            page.locator('#export').click()
        output=json.loads(Path(event.value.path()).read_text())
        assert output['status']=='private-draft' and output['entries'][0]['kind']=='video'
        page.reload()
        assert page.locator('#count').inner_text()=='0 sources'
        # Opening a new tab (even in same user/browser context) reveals no draft.
        other=context.new_page();other.goto(BASE+'/universe/creator-channels.html');assert other.locator('#count').inner_text()=='0 sources'
        page.locator('#source-file').set_input_files({'name':'draft.json','mimeType':'application/json','buffer':json.dumps(output).encode()})
        page.locator('#import-file').click()
        page.wait_for_function("document.querySelector('#count').textContent==='3 sources'")
        assert page.locator('#channel-name').input_value()=='Private pilot'
        assert page.locator('#export').is_disabled()
        page.locator('#clear').click();assert page.locator('#count').inner_text()=='0 sources'
        assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not unexpected,unexpected
        assert not errors,errors
        print(width,height,'PASS import/reorder/export/reload/new tab/reimport/clear/offline/no overflow')
        context.close()
    browser.close()
