"""Real Chromium UI proof. Run integrated checkout with all four anime modules."""
import http.server, json, os, pathlib, socketserver, subprocess, threading, base64
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent / "public"
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(ROOT),**kw)
    def do_GET(self):
        if self.path=="/watch/studio/create": self.path="/universe/anime-studio.html"
        super().do_GET()
    def end_headers(self):
        self.send_header("Content-Security-Policy","default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        super().end_headers()
with socketserver.ThreadingTCPServer(("127.0.0.1",0),Handler) as server:
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    url=f"http://127.0.0.1:{server.server_address[1]}/watch/studio/create"
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),headless=True,args=["--no-sandbox","--enable-unsafe-swiftshader"])
        for width,height in [(1440,1000),(390,844)]:
            page=browser.new_page(viewport={"width":width,"height":height},accept_downloads=True)
            errors=[];remote=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.on("request",lambda req: remote.append(req.url) if not(req.url.startswith(url.rsplit("/watch/",1)[0]) or req.url.startswith("blob:")) else None)
            page.on("dialog",lambda d:d.accept())
            page.goto(url);page.wait_for_function("() => document.querySelector('#status').textContent.startsWith('Ready.')")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.get_by_role("button",name="Signal on the rooftop").click()
            page.locator("#title").fill("QA scene")
            page.locator("#title").blur()
            page.locator("#duration").fill("1")
            page.locator("#duration").blur()
            page.locator("#dialogue").fill("A clear signal.")
            page.locator("#dialogue").blur()
            page.locator("#aspect").select_option("9:16")
            assert page.locator("#stage").evaluate("(c)=>c.width===540&&c.height===960")
            page.locator("#preset").select_option("clean")
            page.locator("#gallery").get_by_role("button",name="Lyra",exact=True).click()
            page.locator("#layout").select_option("split2")
            assert page.locator("#cast-list button").count()==2
            page.get_by_text("Import your character artwork",exact=True).click()
            png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAHUlEQVR4nGNk+M/wn4ECwESJ5lEDRg0YNWAwGQAAV24CHscrQb0AAAAASUVORK5CYII=")
            page.locator("#asset-file").set_input_files({"name":"qa-character.png","mimeType":"image/png","buffer":png})
            page.locator("#asset-name").fill("QA cutout")
            page.locator("#asset-key").select_option("chroma")
            page.locator("#asset-rights").check()
            page.locator("#asset-add").click()
            page.get_by_role("button",name="QA cutout",exact=True).wait_for()
            page.locator("#gallery").get_by_role("button",name="QA cutout",exact=True).click()
            assert page.locator("#cast-list button").count()==3
            page.locator("#save").click()
            page.wait_for_function("() => document.querySelector('#status').textContent.includes('saved on this device')")
            page.reload();page.wait_for_function("() => document.querySelector('#status').textContent.startsWith('Ready.')")
            assert page.locator("#title").input_value()=="QA scene"
            assert not page.locator("#autosave").is_checked()
            page.locator("#autosave").check()
            page.locator("#title").fill("Auto-saved QA scene")
            page.locator("#title").blur()
            page.wait_for_function("() => document.querySelector('#autosave-status').textContent==='Auto-saved on this device.'")
            page.reload();page.wait_for_function("() => document.querySelector('#status').textContent.startsWith('Ready.')")
            assert page.locator("#title").input_value()=="Auto-saved QA scene"
            assert not page.locator("#autosave").is_checked()

            assert page.locator("#cast-list button").count()==3
            page.locator("#voices-load").click()
            page.locator("#voice-preview").click()
            assert "Choose" in page.locator("#status").inner_text() or "choose" in page.locator("#status").inner_text()
            with page.expect_download() as d:page.locator("#vtt").click()
            assert "A clear signal." in pathlib.Path(d.value.path()).read_text()
            page.get_by_text("Project files & privacy",exact=True).click()
            with page.expect_download() as d:page.locator("#project-download").click()
            draft=pathlib.Path(d.value.path()).read_text()
            assert json.loads(draft)["title"]=="Auto-saved QA scene"
            page.locator("#play").click()
            page.wait_for_timeout(250)
            assert float(page.locator("#scrub").input_value())>0
            page.locator("#restart").click()
            page.locator("#render").click()
            assert "explicitly confirm" in page.locator("#export-status").inner_text()
            page.locator("#silent-confirm").check()
            page.locator("#render").click()
            page.wait_for_function("() => !document.querySelector('#video-download').hidden",timeout=30000)
            assert page.locator("#export-status").inner_text().startswith("Export ready")
            with page.expect_download() as d:page.locator("#video-download").click()
            output=pathlib.Path(d.value.path())
            assert output.stat().st_size>1024
            page.locator("#result").evaluate("(v)=>v.play()")
            page.wait_for_function("() => document.querySelector('#result').currentTime>0",timeout=10000)
            silent_bytes=output.stat().st_size
            streams=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","json",str(output)]))["streams"]
            assert [s["codec_type"] for s in streams]==["video"],streams
            page.locator("#silent-confirm").uncheck()
            page.locator("#effects").check()
            page.locator("#render").click()
            page.wait_for_function("() => !document.querySelector('#video-download').hidden",timeout=30000)
            assert "sound effects only" in page.locator("#export-status").inner_text()
            with page.expect_download() as sd:page.locator("#video-download").click()
            sfx=pathlib.Path(sd.value.path())
            streams=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_type","-of","json",str(sfx)]))["streams"]
            assert {"video","audio"}=={s["codec_type"] for s in streams},streams
            vol=subprocess.run(["ffmpeg","-hide_banner","-i",str(sfx),"-vn","-af","volumedetect","-f","null","-"],capture_output=True,text=True,check=True).stderr
            assert "max_volume:" in vol and "max_volume: -91.0 dB" not in vol and "max_volume: -inf" not in vol,vol
            page.locator("#wipe").click()
            page.wait_for_function("() => document.querySelector('#status').textContent.includes('deleted')")
            assert not errors,errors
            assert not remote,remote
            print(f"PASS {width}×{height}: templates, edit, cast, local reload, local voice gate, VTT/JSON, motion, render, playable silent export ({silent_bytes} bytes), SFX-only audio track ({sfx.stat().st_size} bytes), cutout storage, clear, privacy")
            page.close()
        browser.close()
    server.shutdown()
