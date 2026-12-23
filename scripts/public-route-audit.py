#!/usr/bin/env python3
"""Read-only local audit of public sitemap and internal links on major studio pages.

No POST, login, checkout, external-link traversal or side effect. Run against an
isolated Next build using LITYFIED_SMOKE_URL=http://127.0.0.1:port.
"""
import concurrent.futures, html.parser, json, os, sys, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
base=os.environ.get('LITYFIED_SMOKE_URL','http://127.0.0.1:4896').rstrip('/')
assert urllib.parse.urlsplit(base).hostname in ('127.0.0.1','localhost'), 'Use local isolated QA, not production'
ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
xml=ET.parse('public/sitemap.xml')
paths=[urllib.parse.urlsplit(x.text).path for x in xml.findall('.//s:loc',ns) if x.text and urllib.parse.urlsplit(x.text).hostname=='lityfied.com']
assert len(paths)==len(set(paths)), 'duplicate canonical sitemap'
KEYS={'/','/invest','/deals','/rights','/commercial-studio.html','/studio-licensing','/search','/newsroom','/divisions','/distribution','/acquisitions','/co-production','/universe/tv.html','/universe/arcade.html','/universe/arcade-partners.html','/universe/screening-slate.html','/books','/press','/guild','/creator-lab/landing.html'}
DENY=('/api/','/checkout','/cart','/studio-editor')
EXPECTED_EXTERNAL={'/glowville-game.html':'https://litgnosis.com/glowville-game.html'}
class SafeRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self, req, fp, code, msg, headers, newurl):
  dest=urllib.parse.urlsplit(newurl)
  # The public host may be emitted in a canonical redirect; rewrite only that
  # first-party path to our isolated process. Never follow external navigation.
  if dest.hostname=='lityfied.com':
   newurl=base+dest.path+('?' + dest.query if dest.query else '')
  elif dest.netloc!=urllib.parse.urlsplit(base).netloc:return None
  return super().redirect_request(req,fp,code,msg,headers,newurl)
opener=urllib.request.build_opener(SafeRedirect())
class Links(html.parser.HTMLParser):
 def __init__(self):super().__init__();self.links=[]
 def handle_starttag(self,tag,attrs):
  if tag=='a':
   d=dict(attrs)
   if d.get('href'): self.links.append(d['href'])
def get(path,parse=False):
 try:
  q=urllib.request.Request(base+path,headers={'Host':'lityfied.com','User-Agent':'Lityfied-local-QA'})
  with opener.open(q,timeout=20) as response:
   html=response.read(5000000).decode('utf-8','replace') if parse and 'html' in response.headers.get('Content-Type','') else ''
   return {'path':path,'status':response.status,'body':html}
 except urllib.error.HTTPError as e:
  return {'path':path,'status':e.code,'location':e.headers.get('Location'),'body':''}
 except Exception as e:return {'path':path,'status':0,'error':str(e),'body':''}
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: pages=list(pool.map(lambda p:get(p,True),paths))
seen={}
for p in pages:
 if p['path'] not in KEYS:continue
 parser=Links();parser.feed(p['body'])
 for raw in parser.links:
  parts=urllib.parse.urlsplit(urllib.parse.urljoin('https://lityfied.com'+p['path'],raw))
  if parts.hostname!='lityfied.com' or parts.scheme not in ('http','https') or not parts.path or parts.path.startswith(DENY):continue
  seen.setdefault(parts.path,set()).add(p['path'])
checks=sorted(set(seen)-set(paths))
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool: more=list(pool.map(get,checks))
fail=[{k:v for k,v in x.items() if k!='body'} for x in pages+more if x['status']!=200 and not (x['status'] in (301,302,307,308) and EXPECTED_EXTERNAL.get(x['path'])==x.get('location'))]
print(json.dumps({'sitemap':len(pages),'sitemap_ok':sum(x['status']==200 for x in pages),'additional_public_links':len(more),'additional_ok':sum(x['status']==200 or (x['status'] in (301,302,307,308) and EXPECTED_EXTERNAL.get(x['path'])==x.get('location')) for x in more),'failures':fail},indent=2))
sys.exit(bool(fail))
