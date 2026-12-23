#!/usr/bin/env python3
"""Exercise planner as deployed by Next with restrictive local-only response headers."""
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
   r=route.request;requests.append((r.method,r.url))
   if r.method not in ("GET","HEAD") or urllib.parse.urlsplit(r.url).netloc!=host:route.abort()
   else:route.continue_()
  ctx.route("**/*",record)
  page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)))
  response=page.goto(base+"/creator-lab/production.html",wait_until="networkidle")
  assert response.status==200
  headers=response.headers
  assert "connect-src 'none'" in headers["content-security-policy"]
  assert "form-action 'none'" in headers["content-security-policy"]
  assert "noindex" in headers["x-robots-tag"]
  before=len(requests)
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  page.locator("#project-title").fill("Synthetic QA — original scene")
  page.locator("#project-target").fill("40")
  page.locator("#project-form button[type=submit]").click()
  page.locator("#add-scene").click()
  page.locator("#scene-title").fill("Opening shot")
  page.locator("#scene-seconds").fill("40")
  page.locator("#scene-form button[type=submit]").click()
  page.locator("#add-shot").click()
  page.locator("#shot-title").fill("Wideshot")
  page.locator("#shot-seconds").fill("10")
  page.locator("#shot-form button[type=submit]").click()
  with page.expect_download() as down:page.locator("#export").click()
  with open(down.value.path(),encoding="utf-8") as f:plan=json.load(f)
  assert plan["schema"]=="lityfied-production-plan"
  assert plan["project"]["title"]=="Synthetic QA — original scene"
  assert plan["project"]["targetSeconds"]==40
  assert plan["scenes"][0]["title"]=="Opening shot" and plan["scenes"][0]["shots"][0]["title"]=="Wideshot"
  assert len(requests)==before,requests[before:]
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert not errors, errors
  ctx.close()
  print(f"{width}px: local production workflow and downloaded plan work with no-connect/no-form CSP; no network/storage.")
 browser.close()
