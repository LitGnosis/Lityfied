#!/usr/bin/env python3
"""Actual browser playback of approved public media, available caption buttons, and no autoplay."""
import os, urllib.parse, time
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4899")
host=urllib.parse.urlsplit(base).netloc
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
 for width in (390,1440):
  ctx=browser.new_context(viewport={"width":width,"height":900},is_mobile=width==390,has_touch=width==390)
  req=[];errors=[]
  ctx.route("**/*",lambda route:route.continue_() if route.request.method in ("GET","HEAD") and urllib.parse.urlsplit(route.request.url).netloc==host else route.abort())
  page=ctx.new_page();page.on("request",lambda r:req.append(r.url));page.on("pageerror",lambda e:errors.append(str(e)))
  def await_media(video):
   for _ in range(60):
    if video.evaluate("(el)=>el.currentTime>0.2"):return
    time.sleep(.1)
   raise AssertionError("Video did not advance")
  for route,selector in [("/","section.episode-premiere"),("/watch","section.flagship-screening")]:
   assert page.goto(base+route,wait_until="domcontentloaded").status==200
   group=page.locator(selector+" [data-caption-group]")
   v=group.locator("video")
   assert v.evaluate("(el)=>el.paused && el.getAttribute('preload')==='none' && !el.autoplay")
   assert group.locator("button[data-caption-choice='en']").is_visible()
   assert group.locator("button[data-caption-choice='es']").count()==0
   group.locator("button[data-caption-choice='en']").click()
   assert v.evaluate("(el)=>el.textTracks[0].mode==='showing'")
   v.evaluate("(el)=>el.play()")
   await_media(v)
   assert v.evaluate("(el)=>el.readyState>=2 && el.error===null && Math.abs(el.duration-224.833)<.05")
   group.locator("button[data-caption-choice='off']").click()
   assert v.evaluate("(el)=>el.textTracks[0].mode==='disabled'")
   v.evaluate("(el)=>el.pause()")
   assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  queue=page.locator(".tv-monitor[data-caption-group]")
  v=queue.locator("video")
  assert queue.locator("button[data-caption-choice='es']").is_visible()
  queue.locator("button[data-caption-choice='es']").click()
  assert v.evaluate("(el)=>Array.from(el.textTracks).some(t=>t.language==='es' && t.mode==='showing')")
  page.locator("button[data-tv-program='1']").click()
  await_media(v)
  assert v.evaluate("(el)=>Array.from(el.textTracks).some(t=>t.language==='es' && t.mode==='showing')")
  assert v.evaluate("(el)=>el.error===null && Math.abs(el.duration-19.008)<.08")
  queue.locator("button[data-caption-choice='off']").click()
  assert v.evaluate("(el)=>Array.from(el.textTracks).every(t=>t.mode==='disabled')")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert not errors,errors
  ctx.close()
  print(width, 'inline approved media play, captions EN/off, actual TV queue ES preserved, no horizontal overflow.')
 browser.close()
