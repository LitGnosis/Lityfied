"""No-download Chromium smoke for public technical partner pages."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser()
p.add_argument('--executable', required=True)
args = p.parse_args()
root = Path(__file__).resolve().parent.parent / 'public'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(root), **kw)
    def do_GET(self):
        path = urlparse(self.path).path
        self.path = {'/gaming':'/corporate/gaming.html','/developers':'/corporate/developers.html'}.get(path,self.path)
        super().do_GET()
    def log_message(self, *a):
        pass
server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.executable, args=['--no-sandbox'])
        for width,height,touch in [(1440,900,False),(390,844,True)]:
            ctx = browser.new_context(viewport={'width':width,'height':height}, has_touch=touch, accept_downloads=True)
            page = ctx.new_page()
            errors, external = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(base) else (external.append(route.request.url), route.abort()))
            assert page.goto(base + '/gaming').ok
            assert page.locator('article.tile').count() == 5
            assert not page.locator('a[href$=".zip"]').count()
            for link in page.get_by_role('link',name='Play public demo').all():
                url=link.get_attribute('href')
                assert ctx.request.get(base + url).ok, url
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_role('link',name='Request evaluation').first.click()
            assert page.locator('select[name=title]').input_value() == 'crystal-awakening'
            assert not page.locator('#prepared').is_visible()
            page.get_by_role('button',name='Prepare brief').click()
            assert not page.locator('#prepared').is_visible()
            page.locator('input[name=organization]').fill('Example evaluation')
            page.locator('input[name=origin]').fill('https://example.org')
            page.locator('select[name=purpose]').select_option(label='Private sandbox evaluation')
            page.locator('input[name=markets]').fill('US / English')
            page.locator('textarea[name=scope]').fill('<script>not executable</script>')
            page.locator('input[name=adult]').check()
            page.get_by_role('button',name='Prepare brief').click()
            assert page.locator('#prepared').is_visible()
            assert 'Crystal Awakening' in page.locator('#preview').inner_text()
            assert '<script>not executable</script>' in page.locator('#preview').inner_text()
            assert not page.locator('#preview script').count()
            href=page.locator('#email').get_attribute('href')
            assert href.startswith('mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com')
            assert 'Example evaluation' in unquote(href)
            with page.expect_download() as event:
                page.get_by_role('button',name='Download brief').click()
            download=event.value
            assert download.suggested_filename=='lityfied-technical-evaluation-brief.txt'
            assert 'US / English' in Path(download.path()).read_text()
            page.locator('input[name=markets]').fill('Changed')
            assert not page.locator('#prepared').is_visible()
            assert not page.locator('#email').get_attribute('href')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.evaluate('localStorage.length + sessionStorage.length') == 0
            assert not errors and not external and not ctx.cookies(), (errors, external, ctx.cookies())
            print(f'PASS {width}×{height}: all 5 live-source demo files resolve; no public ZIPs; selected title, required validation, literal preview, draft address, actual downloaded brief, edit invalidation, no horizontal overflow, no storage/cookies/external requests or page errors.')
            ctx.close()
        browser.close()
finally:
    server.shutdown()
