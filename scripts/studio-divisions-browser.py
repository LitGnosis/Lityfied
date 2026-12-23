#!/usr/bin/env python3
import os
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4897")
expected=["Lityfied Motion Pictures","Lityfied Animation","Lityfied Interactive","Lityfied Gaming","Lityfied Creative Labs","Lityfied Commercial Studio","Lityfied Television & Media","Lityfied Distribution","Lityfied Publishing","Lityfied Consumer Products","Lityfied Enterprise Solutions","Lityfied Ventures & Strategic Partnerships","Lil Lit Family Entertainment"]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
 for width in (390,768,1440):
  context=browser.new_context(viewport={"width":width,"height":900},is_mobile=width==390,has_touch=width==390)
  page=context.new_page(); err=[];page.on("pageerror",lambda e:err.append(str(e)))
  assert page.goto(base+"/divisions",wait_until="domcontentloaded").status==200
  assert page.locator("article.tile h3").all_inner_texts()==expected
  assert page.get_by_role("region",name="Choose your journey").locator("a").count()==5
  assert "not separate legal entities" in page.locator("main").inner_text()
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert not err,err
  context.close()
  print(f"{width}px: 13 real divisions, five distinct journeys, honest status and responsive layout")
 browser.close()
