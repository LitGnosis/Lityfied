"""Add an origin-constrained evaluation bridge to existing private game packages."""
import argparse, hashlib, html, importlib.util, json, re, subprocess
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parent.parent
SDK=ROOT/'scripts/arcade-embed-sdk'
spec=importlib.util.spec_from_file_location('arcade_builder',ROOT/'scripts/build-arcade-partner-packages.py')
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)
GAMES=('crystal-awakening','illusion-breaker-ascension','seven-gates-reborn')
VERSION='1.0.0'
def origin(value):
 u=urlsplit(value)
 if u.username or u.password or u.path or u.query or u.fragment or not u.hostname or not re.fullmatch(r'[a-zA-Z0-9.:-]+',u.netloc):raise ValueError('Exact origin without path, credentials, query or fragment required')
 if u.scheme!='https' and not(u.scheme=='http' and u.hostname in ('localhost','127.0.0.1')):raise ValueError('HTTPS required except local test origin')
 if u.port==None and u.netloc.endswith(':'):raise ValueError('Invalid port')
 if value!=u.scheme+'://'+u.netloc.lower():raise ValueError('Canonical lowercase origin required')
 if u.port in (80 if u.scheme=='http' else 443,):raise ValueError('Omit default port')
 return value
def jsconfig(name,data):
 return f'window.{name} = Object.freeze('+json.dumps(data,ensure_ascii=True)+');\n'
def replace_once(data,old,new):
 if data.count(old)!=1:raise ValueError('Expected one verified gameplay injection point: '+old)
 return data.replace(old,new,1)
def build(out,host,game,brand):
 if host==game:raise ValueError('Use distinct origins to preserve the sandbox boundary')
 out=out.resolve()
 if out==builder.PUBLIC.resolve() or builder.PUBLIC.resolve() in out.parents:raise ValueError('Private export directory must not be public')
 if out.exists() and any(out.iterdir()):raise ValueError('Use a new empty output directory')
 out.mkdir(parents=True,exist_ok=True,mode=0o700)
 revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 files={}
 for slug in GAMES:
  original=builder.bundle(slug,revision)
  # Keep the existing complete archive structure separate; copy its verified
  # allowlisted source payloads only, plus the versioned evaluation bridge.
  payload={k:v for k,v in original.items() if k not in ('manifest.json','SHA256SUMS','README.txt','INTEGRATION.md')}
  if slug=='crystal-awakening':
   target='game.mjs';old="record('moves');"
  elif slug=='illusion-breaker-ascension':
   target='index.html';old="function begin(i,d,r){"
  else:
   target='game.mjs';old="function begin(level){"
  script=payload[target].decode()
  payload[target]=replace_once(script,old,old+"window.dispatchEvent(new Event('lityfied-eval-play-start'));").encode()
  page=payload['index.html'].decode()
  tag='<script src="embed-config.js"></script><script src="embed-child.js"></script>'
  # Crystal and Seven have module scripts (deferred); Ascension game is inline.
  index=page.find('<script')
  if index<0:raise ValueError('Game script not present')
  # Insert before game's first script to ensure handshake listener is available.
  payload['index.html']=(page[:index]+tag+page[index:]).encode()
  payload['embed-config.js']=jsconfig('LITYFIED_EMBED_CONFIG',{'hostOrigin':host,'gameOrigin':game,'game':slug}).encode()
  payload['embed-child.js']=(SDK/'child.js').read_bytes()
  for name,data in payload.items():files['games/'+slug+'/'+name]=data
 options=''.join('<option value="'+s+'">'+html.escape(builder.CATALOG[s]['title'])+'</option>' for s in GAMES)
 shell=(SDK/'host.html').read_text().replace('__GAME_ORIGIN__',html.escape(game,quote=True)).replace('__OPTIONS__',options).replace('__BRAND__',html.escape(brand))
 files['host/index.html']=shell.encode()
 files['host/host.js']=(SDK/'host.js').read_bytes()
 files['host/host.css']=(SDK/'host.css').read_bytes()
 files['host/host-config.js']=jsconfig('LITYFIED_HOST_CONFIG',{'hostOrigin':host,'gameOrigin':game,'games':GAMES}).encode()
 files['README.txt']=f"""Private Lityfied Adult Embed SDK v{VERSION}
Source: {revision}
Host: {host}
Games: {game}
Serve host/ and games/ from these two distinct origins. The game host MUST set Content-Security-Policy: frame-ancestors {host}; for every game response and must not set a conflicting X-Frame-Options header. The host should itself disallow framing. HTTPS required outside localhost. Do not deploy public copies or enable broader framing on production.
No rights granted. Evaluation only with written approval. Never use child routes.
Bridge protocol: v1, exact origins and Window source, 128-bit per-load ephemeral challenge; ready + optional coarse play-start (once per load), no game state, identifiers or credentials. By default no analytics; host opt-in is explicit, counts are memory-only. No third-party requests and no external SDKs. Browser-local game saves are subject to origin and storage partitioning. Game pages require scripts and same-origin storage inside a cross-origin sandbox.
Brand label is plain escaped text. Studio credit remains. No ad or controller support, cloud sync, provider certification, public integration or redistribution permission is implied. Review platform/device requirements and written agreement first.
""".encode()
 manifest={'sdk_version':VERSION,'source_revision':revision,'host_origin':host,'game_origin':game,'games':GAMES,'files':{name:{'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()} for name,data in sorted(files.items())}}
 files['manifest.json']=(json.dumps(manifest,indent=2)+'\n').encode()
 for name,data in files.items():
  path=out/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
 return manifest
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output-dir',type=Path,required=True);p.add_argument('--host-origin',required=True);p.add_argument('--game-origin',required=True);p.add_argument('--brand',default='Evaluation partner')
 a=p.parse_args()
 if not a.brand.strip() or len(a.brand)>80:raise ValueError('Partner label must contain 1–80 characters')
 print(json.dumps(build(a.output_dir,origin(a.host_origin),origin(a.game_origin),a.brand),indent=2))
if __name__=='__main__':main()
