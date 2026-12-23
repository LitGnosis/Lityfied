#!/usr/bin/env python3
"""Exercise real quote brief download, no mail send, no storage, no network mutation."""
import json, os, urllib.parse
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4897")
host=urllib.parse.urlsplit(base).netloc
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
 for width in (390,1440):
  ctx=browser.new_context(viewport={"width":width,"height":900},accept_downloads=True)
  requests=[]; errors=[]
  def record(route):
   r=route.request
   requests.append((r.method,r.url))
   if r.method not in ('GET','HEAD') or urllib.parse.urlsplit(r.url).netloc!=host: route.abort()
   else: route.continue_()
  ctx.route("**/*",record)
  page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)))
  response=page.goto(base+"/commercial-studio.html?service=book&intent=quote",wait_until="networkidle"); assert response.status==200
  button=page.locator("#brief-download");assert button.is_visible() and not button.is_enabled()
  page.locator("#brief-project").fill("Example Publisher")
  page.locator("#brief-audience").fill("Launch announcement — readers, ES & EN")
  page.locator("#brief-region").fill("US / Mexico; English and Spanish")
  assert button.is_enabled()
  before=len(requests)
  with page.expect_download() as info:button.click()
  d=info.value; assert d.suggested_filename=="lityfied-project-brief.json"
  with open(d.path(),encoding="utf-8") as f: obj=json.load(f)
  assert obj["schema"]=="lityfied-commercial-brief/v1"
  assert obj["fields"]["project"]=="Example Publisher"
  assert obj["fields"]["audience"]=="Launch announcement — readers, ES & EN"
  assert obj["fields"]["region"]=="US / Mexico; English and Spanish"
  assert set(obj["fields"])==set("intent service industry project audience format targetDate budget region materials".split())
  assert "book trailer" in obj["fields"]["service"].lower()
  assert "Nothing has been sent" in page.locator("#brief-feedback").inner_text()
  assert len(requests)==before,requests[before:]
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert not errors, errors
  ctx.close()
  print(f"{width}px: actual JSON download, exact populated fields, no submission or retention.")
 browser.close()
