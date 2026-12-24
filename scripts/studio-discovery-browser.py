#!/usr/bin/env python3
"""Check the actual public adult directory and newsroom, without posting or recording data."""
import os, urllib.parse
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4879").rstrip("/")
host=urllib.parse.urlparse(base).netloc
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get("CHROMIUM_PATH") or None,args=["--no-sandbox"])
 for width in (390,768,1440):
  ctx=browser.new_context(viewport={"width":width,"height":900},is_mobile=width==390,has_touch=width==390,reduced_motion="reduce")
  req=[]; errs=[]
  ctx.route("**/*",lambda route: route.continue_() if route.request.method in ("GET","HEAD") and urllib.parse.urlparse(route.request.url).netloc==host else route.abort())
  page=ctx.new_page();page.on("request",lambda r:req.append(r.url));page.on("pageerror",lambda e:errs.append(str(e)))
  assert page.goto(base+"/search",wait_until="networkidle").status==200
  assert page.locator("h1").count()==1
  assert page.locator("#search-controls").is_visible()
  initial=len(page.locator("#results article:visible").all()); assert initial>=20
  captured=len(req)
  page.locator("#q").fill("Crystal Awakening")
  assert page.locator("#results article:visible").count()==1
  assert "Crystal Awakening" in page.locator("#results article:visible h2").inner_text()
  page.locator("#category").select_option("Partner")
  assert page.locator("#empty").is_visible()
  page.locator("#reset").click()
  assert page.locator("#results article:visible").count()==initial
  page.locator("#category").select_option("Partner")
  assert page.locator("#results article:visible").count()>=5
  page.locator("#q").fill("<img src=x onerror=alert(1)>")
  assert page.locator("#empty").is_visible()
  assert len(req)==captured,"Search made network requests"
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert page.goto(base+"/newsroom",wait_until="domcontentloaded").status==200
  assert page.locator("a[href='/universe/watch-programming-episode-one.html']").count()==0
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  for path in ("/","/es","/ar","/ja"):
   assert page.goto(base+path,wait_until="domcontentloaded").status==200
   assert page.locator("nav[aria-label='Main navigation'] a").count()==6
   assert page.locator("a[href='/search']").count()>=1
   assert page.locator("a[href='/newsroom']").count()>=1
   assert page.locator("[data-home-copy=tagline]").count()==1
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
   if path!="/":assert page.locator("[data-home-copy=tagline]").inner_text()!="Original Worlds. Limitless Possibilities."
  assert not errs, errs
  ctx.close()
  print(f"{width}px: search filters, safe input, zero network/storage, newsroom and localized navigation passed")
 browser.close()
