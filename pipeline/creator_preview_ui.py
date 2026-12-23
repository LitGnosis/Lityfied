#!/usr/bin/env python3
"""A loopback-only, no-account UI for the private creator preview pipeline.

Access is deliberately not a hosted invite system. Start it only on a trusted
creator's computer. A fresh random path is required, outputs are private, and
nothing is uploaded. Use a real authenticated invite gate before hosted release.
"""
import argparse
from html import escape
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
from urllib.parse import parse_qs
from creator_preview import ROOT, draft, validate

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for flag in ('model','voices','rights','output-root'):
        p.add_argument('--'+flag,required=True)
    p.add_argument('--voice',default='am_michael')
    p.add_argument('--port',type=int,default=8791)
    args=p.parse_args()
    root=Path(args.output_root).expanduser()
    if root.is_symlink(): p.error('Output root cannot be a symlink.')
    root=root.resolve()
    if ROOT.resolve() in (root,*root.parents) or 'public' in {v.lower() for v in root.parts}:
        p.error('Private output root must remain outside repository and public/.')
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    if root.stat().st_mode & 0o077: p.error('Output root must be private (chmod 700).')
    base='/'+secrets.token_urlsafe(32)
    results={}
    outputs={'creator-preview.mp4':'video/mp4','captions.vtt':'text/vtt; charset=utf-8',
             'script.json':'application/json','review.json':'application/json'}
    css='''body{background:#100d1d;color:#f5efff;font:16px/1.5 system-ui;max-width:850px;margin:auto;padding:24px}
    *{box-sizing:border-box}label{display:block;margin:12px 0}input,textarea{display:block;width:100%;font:inherit;border:1px solid #aa8ec8;border-radius:7px;background:#201832;color:#fff;padding:10px}
    button,a.button{display:inline-block;background:#f5d58b;color:#21182b;font:inherit;font-weight:bold;padding:10px 14px;border-radius:8px;border:0;text-decoration:none;margin:.4rem 0;cursor:pointer}
    a{color:#f5d58b}a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid #a98de4;outline-offset:3px}
    .inline{display:flex;align-items:start;gap:.5rem}.inline input{width:auto;margin-top:.35rem}video{width:100%;max-width:720px}pre{overflow-wrap:anywhere;white-space:pre-wrap}
    .notice{background:#241b36;border-left:3px solid #f5d58b;padding:10px}'''
    def page(body):
        return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lityfied Private Creator Preview</title><style>{css}</style></head><body><header><small>PRIVATE · LOCAL · NO UPLOAD</small><h1>Lityfied Creator Preview</h1></header><main>{body}</main></body></html>'
    def form():
        return f'''<p class="notice">Write an idea, edit the deterministic draft, then locally render synthetic narration and caption cards into a 720p MP4. This is for private review, not public animation generation. No external credits or uploads.</p>
        <form action="{base}/draft" method="post"><label>Working title<input name="title" required maxlength="80"></label>
        <label>Idea / first spoken beat<textarea name="idea" maxlength="160" required></textarea></label>
        <label>Closing action or takeaway<textarea name="action" required maxlength="120"></textarea></label>
        <button type="submit">Draft script</button></form>'''
    def editable(doc):
        return f'''<p>Edit the generated script (one to six beats). Keep each heading under 40 characters and spoken text under 180. Rendering may take a few minutes.</p>
        <form action="{base}/render" method="post"><label>Editable script JSON<textarea rows="17" name="script" required maxlength="12000">{escape(json.dumps(doc,ensure_ascii=False,indent=2))}</textarea></label>
        <label class="inline"><input type="checkbox" name="review" value="yes" required> I have permission to use this text for private synthetic voice review. I understand that export does not imply publication or commercial clearance.</label>
        <button type="submit">Generate narrated video</button></form><a href="{base}">Start another idea</a>'''
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*a): pass
        def valid(self):
            return self.headers.get('Host') == f'127.0.0.1:{server.server_port}' and self.client_address[0]=='127.0.0.1'
        def send_preview_headers(self,code,display_type,length):
            self.send_response(code)
            self.send_header('Content-Type',display_type)
            self.send_header('Content-Length',str(length))
            self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('X-Frame-Options','DENY')
            self.send_header('Referrer-Policy','same-origin')
            self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; media-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
            self.end_headers()
        def html(self,body,code=200):
            f=page(body).encode('utf8')
            self.send_preview_headers(code,'text/html; charset=utf-8',len(f)); self.wfile.write(f)
        def do_GET(self):
            if not self.valid(): self.html('Not found.',404);return
            if self.path == base:
                self.html(form());return
            chunks=self.path.split('/')
            if len(chunks)==5 and chunks[1]==base[1:] and chunks[2]=='output' and chunks[3] in results and chunks[4] in outputs:
                item=results[chunks[3]]/chunks[4]
                if item.is_file() and not item.is_symlink():
                    data=item.read_bytes()
                    self.send_preview_headers(200,outputs[chunks[4]],len(data));self.wfile.write(data);return
            self.html('Not found.',404)
        def do_POST(self):
            if not self.valid() or self.headers.get('Origin') != f'http://127.0.0.1:{server.server_port}' or self.path not in {base+'/draft',base+'/render'}:
                self.html('Not found.',404);return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0 < size <= 48000 or not self.headers.get('Content-Type','').startswith('application/x-www-form-urlencoded'):
                    raise ValueError('Invalid input format.')
                fields=parse_qs(self.rfile.read(size).decode('utf8'),keep_blank_values=True,max_num_fields=8)
                field=lambda key: fields.get(key,[''])[0]
                if self.path.endswith('/draft'):
                    self.html(editable(draft(field('title'),field('idea'),field('action')))); return
                if field('review')!='yes': raise ValueError('Private review confirmation is required.')
                doc=validate(json.loads(field('script')))
                run_id=secrets.token_hex(12); target=root/run_id
                with tempfile.TemporaryDirectory(prefix='creator-input-',dir=root) as tmp:
                    source=Path(tmp)/'script.json'
                    source.write_text(json.dumps(doc,ensure_ascii=False),encoding='utf8')
                    cmd=[sys.executable,str(Path(__file__).with_name('creator_preview.py')),'--script',str(source),'--output',str(target),
                         '--review-only','--model',args.model,'--voices',args.voices,'--rights',args.rights,'--voice',args.voice]
                    done=subprocess.run(cmd,capture_output=True,timeout=600)
                if done.returncode or not (target/'creator-preview.mp4').is_file():
                    self.html('<p>Rendering did not finish. Check the local model, rights registry and FFmpeg installation.</p>'+editable(doc),422);return
                results[run_id]=target
                link=f'{base}/output/{run_id}'
                self.html(f'<h2>Review your rendered preview</h2><p>Locally generated video. Check the narration, captions and all rights before publication.</p><video controls playsinline preload="metadata"><source src="{link}/creator-preview.mp4" type="video/mp4"><track kind="captions" src="{link}/captions.vtt" srclang="en" label="English"></video><p><a class="button" download href="{link}/creator-preview.mp4">Export MP4</a> <a download href="{link}/captions.vtt">Export captions</a> · <a download href="{link}/script.json">Export script</a> · <a download href="{link}/review.json">Verification receipt</a></p><a href="{base}">Start another idea</a>')
            except (ValueError,UnicodeError,subprocess.SubprocessError,OSError):
                self.html('<p>Invalid input or local rendering failure. No media was published.</p><a href="'+base+'">Start again</a>',422)
    server=HTTPServer(('127.0.0.1',args.port),Handler)
    print(f'Private local creator preview: http://127.0.0.1:{server.server_port}{base}',flush=True)
    print('Keep this URL private. Ctrl+C stops access. Output remains on this computer.',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()

if __name__=='__main__':main()
