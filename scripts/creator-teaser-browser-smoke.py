"""Verify a browser-local authored script + imported narration -> exported video."""
import functools
import os
import http.server
import json
import pathlib
import re
import subprocess
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
SCRIPT='Every story begins with a choice. Take the next step.'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

with tempfile.TemporaryDirectory() as td:
    work=pathlib.Path(td)
    voice=work/'voice.wav'; output=work/'teaser.webm'
    # Local, synthetic test fixture only; no voice clone, provider or release claim.
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f"flite=text='{SCRIPT}':voice=slt",'-y',str(voice)],check=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'public')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
            page=browser.new_page(accept_downloads=True)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            base=f'http://127.0.0.1:{server.server_port}'
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
            page.goto(base+'/creator-lab/index.html')
            page.locator('#topNew').click()
            page.locator('#newProjectName').fill('Local Narrated Motion QA')
            page.locator('#newProjectConcept').fill(SCRIPT)
            page.locator('#projectForm button[type=submit]').click()
            page.locator('[data-view=teaser]').click()
            page.locator('#teaserMusic').set_input_files(str(voice))
            page.locator('#teaserDuration').select_option('audio')
            page.locator('#teaserRender').click()
            page.locator('#teaserDownloadArea button').wait_for(timeout=45000)
            assert 'successfully' in page.locator('#teaserStatus').text_content()
            with page.expect_download() as info: page.locator('#teaserDownloadArea button').click()
            dl=info.value
            assert dl.suggested_filename.endswith(('.webm','.mp4'))
            dl.save_as(output)
            assert not errors, errors
            browser.close()
    finally: server.shutdown()
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(output)]))
    video=next(x for x in data['streams'] if x['codec_type']=='video')
    audio=next(x for x in data['streams'] if x['codec_type']=='audio')
    assert video['width']>0 and video['height']>0
    assert audio['channels']>0 and output.stat().st_size>10000
    subprocess.run(['ffmpeg','-v','error','-xerror','-i',str(output),'-map','0:v:0','-map','0:a:0','-f','null','-'],check=True)
    measure=subprocess.run(['ffmpeg','-hide_banner','-i',str(output),'-vn','-af','volumedetect','-f','null','-'],capture_output=True,text=True,check=True)
    max_vol=float(re.search(r'max_volume: ([-.0-9]+) dB',measure.stderr).group(1))
    assert max_vol>-35, max_vol
    print(f'PASS: real local browser export {video["codec_name"]} {video["width"]}x{video["height"]} + {audio["codec_name"]}; {output.stat().st_size} bytes; max audio {max_vol} dB; full FFmpeg picture/audio decode succeeded.')
