#!/usr/bin/env python3
"""Build private, deterministic evaluation ZIPs from allowlisted published adult games.

No network, external dependencies, API secrets, private manuscripts, paid services,
portal submissions or license grants. Export outside public webroot.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path, PurePosixPath
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import json, subprocess, re
ROOT=Path(__file__).resolve().parents[1]
PUBLIC=ROOT/'public'
BASE_URL='https://lityfied.com'
PARTNER='https://lityfied.com/universe/arcade-partners.html'
CONTACT='hello@litgnosis.com (copy litgnosisllc@gmail.com)'
CATALOG={
 'crystal-awakening':{
  'title':'Crystal Awakening','status':'Playable public build','source':'games/crystal-awakening/index.html',
  'assets':['game.css','game.mjs','engine.mjs','save.mjs','arcade-runtime.js'],
  'controls':'Mouse/touch tap or swipe; keyboard arrows, Enter/Space/Shift+arrow',
  'storage':'lityfied.crystal-awakening.v1 and lityfied.crystal-awakening.stats.v1: private local checkpoints and optional play totals. Not synced or sent.',
  'languages':['en'],'runtime':'DOM, ES modules; Web Audio optional, fullscreen optional'},
 'illusion-breaker-ascension':{
  'title':'Illusion Breaker: Ascension','status':'Playable beta','source':'lityfied-gaming-arcade/illusion-breaker-ascension.html',
  'assets':[],'shared':{'adult-play-totals.js':'universe/adult-play-totals.js','arcade-runtime.js':'games/crystal-awakening/arcade-runtime.js'},'controls':'A/D or arrows; Space, J/K, L, Shift, Q, E, R and on-screen touch controls',
  'storage':'Local story and Custody room checkpoints, optional private totals and rewards; not exact player position.',
  'languages':['en'],'runtime':'Canvas 2D; Web Audio optional, fullscreen optional'},
 'shadow-runner':{
  'title':'Shadow Runner','status':'Playable public build','source':'universe/shadow-runner.html',
  'assets':['shadow-runner.css','shadow-runner-generation.js','shadow-runner-spatial.js','shadow-runner.js'],
  'controls':'Keyboard arrows, on-screen buttons and touch gestures',
  'storage':'Local high scores and daily challenge progress.',
  'languages':['en'],'runtime':'Canvas 2D; WebGL 3D view optional; Web Audio and fullscreen optional'},
 'lantern-signal':{
  'title':'Lantern Signal','status':'Playable public build','source':'universe/lantern-signal.html',
  'assets':[],'locales':{'es.html':'universe/lantern-signal-es.html','pt-br.html':'universe/lantern-signal-pt-br.html'},
  'controls':'Tap, pointer or Enter rotates relay; arrows navigate; Reverse rotation toggle',
  'storage':'Session only; no stored game history.',
  'languages':['en','es','pt-BR'],'runtime':'DOM, inline script/style, SVG drawn in browser'},
 'seven-gates-reborn':{
  'title':'Seven Gates: Reborn','status':'Playable public build','source':'games/seven-gates-reborn/index.html',
  'assets':['engine.mjs','game.mjs','game.css'],'shared':{'adult-play-totals.js':'universe/adult-play-totals.js'},
  'controls':'A/D or arrows; Space/W jump, F strike, E use, P pause; on-screen touch controls',
  'storage':'Local unlocked gates, shards, upgrades and optional private totals; not exact player position.',
  'languages':['en'],'runtime':'Canvas 2D, ES modules; Web Audio optional, fullscreen optional'}
}
def digest(data):return sha256(data).hexdigest()
def source_bytes(path):
 file=(PUBLIC/path)
 if file.is_symlink() or not file.is_file() or PUBLIC.resolve() not in file.resolve().parents:
  raise ValueError('Missing or unsafe allowlisted asset: '+path)
 return file.read_bytes()
def adapt_html(data,slug):
 text=data.decode('utf-8')
 if slug in ('illusion-breaker-ascension','seven-gates-reborn'):text=text.replace('src="/universe/adult-play-totals.js"','src="adult-play-totals.js"')
 if slug=='illusion-breaker-ascension':text=text.replace('src="/games/crystal-awakening/arcade-runtime.js"','src="arcade-runtime.js"')
 # Only navigation hrefs are rewritten: the original canonical/hreflang site
 # metadata is retained. External studio links require an explicit user click.
 if slug=='lantern-signal':
  paths={'/universe/lantern-signal.html':'./index.html','/universe/lantern-signal-es.html':'./es.html','/universe/lantern-signal-pt-br.html':'./pt-br.html'}
  for a,b in paths.items():
   # Rewrite actual anchors only, including absolute localized site links;
   # preserve the public canonical and alternate metadata in <link> tags.
   pattern=r'(<a\b[^>]*?\bhref=")(?:https://lityfied\.com)?'+re.escape(a)+r'"'
   text=re.sub(pattern,lambda match:match.group(1)+b+'"',text)
 text=re.sub(r'href="(/(?:play|universe/arcade\.html|universe/arcade-partners\.html))"',lambda m:'href="'+BASE_URL+m[1]+'"',text)
 return text.encode('utf-8')
def readme(meta):
 return (f"""{meta['title']} — PRIVATE TECHNICAL EVALUATION CANDIDATE
Build status: {meta['status']}. No portal certification, commercial license or acceptance is implied.

START LOCALLY
1. Extract all files into a private folder.
2. From that folder run: python3 -m http.server 8080 --bind 127.0.0.1
3. Open http://127.0.0.1:8080/index.html. Opening the HTML with file:// can break ES modules.
4. Play with permitted local browser storage; gameplay content is included in this archive. Do not open the explicit outbound studio links if offline.
Languages: {', '.join(meta['languages'])}
Controls: {meta['controls']}
Runtime: {meta['runtime']}
Storage: {meta['storage']}
Controller: no dedicated gamepad mapping verified; do not advertise it.
Integration: see INTEGRATION.md, manifest.json and SHA256SUMS.

EVALUATION COPY ONLY.
Public source assets used for technical review do not imply a grant of distribution or commercial rights. Do not publish, submit to a portal, rebrand, modify, monetize, offer sublicenses or redistribute without written rights clearance and an accepted agreement from Lit Gnosis LLC. This package contains no child-facing title, ad SDK, payment integration, account flow or remote analytics implementation.
Official studio: {BASE_URL}
Partner inquiry: {PARTNER}
Business contact: {CONTACT}
""").encode()
def integration(meta):
 return (f"""# Technical integration and acceptance checklist

**Title:** {meta['title']}  
**Build:** {meta['status']}; private, not platform-certified.  
**Entry:** index.html (serve via HTTPS or a local HTTP server, not file://).
**Runtime:** {meta['runtime']}.
**Languages included:** {', '.join(meta['languages'])}. Do not claim other localization.
**Controls:** {meta['controls']}. Dedicated gamepad/controller mapping is not verified.
**Storage:** {meta['storage']}

- Preserve relative paths. The package is designed to run under a nested origin path without asset requests to the live production website.
- Serve .html as text/html, .mjs and .js as JavaScript MIME types, and .css as text/css. HTTPS is recommended for any future authorized hosting; fullscreen/audio APIs are browser-dependent.
- Preserve the existing CSP where present. Do not add trackers, third-party scripts or custom SDKs to an evaluation copy. No third-party monetization or portal ad integration has been enabled.
- Browser-local save behavior depends on origin and browser settings. An embedded iframe may partition or deny storage. Do not promise cloud sync, gamepad support, ad support, platform acceptance, cross-device saves or a particular frame rate.
- Canonical metadata points to the public original. Explicit outbound studio navigation links may require network access after a click; game operation does not depend on that navigation. No platform sharing rights are conveyed.
- Before any commercial release: verify rights, contract scope, actual target browser/device matrix, touch controls, responsive viewport, audio and pause behavior, storage isolation, partner SDK acceptance, asset/content policy, privacy policy, accessible onboarding, and any sponsor disclosure.
- A partner must identify platform, territories, term, budget/minimum guarantee, SDK/billing requirements, content ratings and any branding or exclusivity request. Require acceptance before delivery or publication.
- Use manifest.json to identify the source revision and original file digests; SHA256SUMS records the delivered bytes. The test verifier is a local browser smoke, not third-party certification.
- Business contact: {CONTACT}. No payment or license terms have been accepted by building this package.
""").encode()
def bundle(slug,source_revision):
 meta=CATALOG[slug];base=PurePosixPath(meta['source']).parent
 mappings={'index.html':meta['source'],**{x:str(base/x) for x in meta['assets']},**meta.get('locales',{}),**meta.get('shared',{})}
 files={};records=[]
 for dest,src in sorted(mappings.items()):
  original=source_bytes(src);data=adapt_html(original,slug) if dest.endswith('.html') else original
  files[dest]=data
  records.append({'source':'public/'+src,'source_sha256':digest(original),'path':dest,'sha256':digest(data),'size_bytes':len(data)})
 files['README.txt']=readme(meta);files['INTEGRATION.md']=integration(meta)
 files['manifest.json']=(json.dumps({'schema':1,'title':meta['title'],'slug':slug,'source_revision':source_revision,'entry':'index.html','status':meta['status'],'scope':'private technical evaluation candidate; no rights granted','languages':meta['languages'],'runtime':meta['runtime'],'controls':meta['controls'],'storage':meta['storage'],'files':records},sort_keys=True,indent=2,ensure_ascii=False)+'\n').encode()
 files['SHA256SUMS']=''.join(digest(data)+'  '+path+'\n' for path,data in sorted(files.items())).encode()
 return files
def zip_write(path,files):
 # Fixed date/mode/order and compression make the output reproducible for any
 # checkout with the same source revision and assets.
 with NamedTemporaryFile(dir=path.parent,prefix='.arcade-',suffix='.zip',delete=False) as tmp:temp=Path(tmp.name)
 try:
  with ZipFile(temp,'w',compression=ZIP_DEFLATED,compresslevel=9) as z:
   for name,data in sorted(files.items()):
    entry=ZipInfo(name,date_time=(1980,1,1,0,0,0));entry.create_system=3;entry.external_attr=0o100644<<16
    entry.compress_type=ZIP_DEFLATED
    z.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=9)
  temp.replace(path)
 finally:
  temp.unlink(missing_ok=True)
def build(output_dir,slugs=None):
 output_dir=Path(output_dir).resolve()
 if output_dir==PUBLIC.resolve() or PUBLIC.resolve() in output_dir.parents:
  raise ValueError('Private exports must not be written inside public/')
 output_dir.mkdir(parents=True,exist_ok=True,mode=0o700)
 revision=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
 out=[]
 for slug in slugs or CATALOG:
  target=output_dir/(slug+'-evaluation.zip')
  zip_write(target,bundle(slug,revision))
  out.append({'game':slug,'archive':target.name,'sha256':digest(target.read_bytes()),'bytes':target.stat().st_size})
 register=output_dir/'bundle-checksums.json'
 with NamedTemporaryFile(dir=output_dir,prefix='.manifest-',suffix='.json',mode='w',delete=False) as tmp:
  tmp.write(json.dumps({'source_revision':revision,'packages':out},indent=2)+'\n');temp=Path(tmp.name)
 temp.replace(register)
 return out
def main():
 p=ArgumentParser(description=__doc__);p.add_argument('--output-dir',type=Path,required=True);p.add_argument('--game',action='append',choices=sorted(CATALOG))
 a=p.parse_args();print(json.dumps(build(a.output_dir,a.game),indent=2))
if __name__=='__main__':main()
