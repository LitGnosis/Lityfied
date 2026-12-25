#!/usr/bin/env python3
"""Local real-browser comparison, editable storyboard and JSON export; no mail or storage."""
import json, os, urllib.parse
from playwright.sync_api import sync_playwright
base=os.environ.get("LITYFIED_SMOKE_URL","http://127.0.0.1:4898")
host=urllib.parse.urlsplit(base).netloc
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
 for width in (390,1440):
  ctx=browser.new_context(viewport={"width":width,"height":900},accept_downloads=True)
  requests=[]; errors=[]
  def record(route):
   req=route.request
   requests.append((req.method,req.url))
   if req.method not in ("GET","HEAD") or urllib.parse.urlsplit(req.url).netloc!=host: route.abort()
   else: route.continue_()
  ctx.route("**/*",record)
  page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)))
  assert page.goto(base+"/commercial-studio.html",wait_until="networkidle").status==200
  loc=page.locator
  assert loc("#studio-estimator-fields").is_visible()
  assert "Enter both cost assumptions" in loc("#scope-results").inner_text()
  loc("#scope-brand").fill("Example <script>Brand</script>")
  loc("#scope-offer").fill("Book launch")
  loc("#scope-audience").fill("New readers")
  loc("#scope-industry").select_option(label="Publishing / author")
  loc("#scope-service").select_option(label="$797 Anime / 3D Commercial")
  loc('.estimate-languages input[value="ES"]').check()
  for ident,value in [("other-cost","2000"),("studio-cost","800"),("other-days","20"),("studio-days","8")]:
   loc("#scope-"+ident).fill(value)
  assert "$1,200.00" in loc("#scope-results").inner_text()
  assert "$400.00" in loc("#scope-results").inner_text()
  assert "12 days" in loc("#scope-results").inner_text()
  loc("#scope-other-cost").fill("700")
  assert "exceeds alternative by: $100.00" in loc("#scope-results").inner_text()
  loc("#scope-other-days").fill("4")
  assert "exceeds alternative by 4 days" in loc("#scope-results").inner_text()
  loc("#scope-generate").click()
  assert "<script>Brand</script>" in loc("#scope-story").input_value()
  loc("#scope-story").fill("Hook: New story.\nStory: Original setting.\nCTA: Read the book.")
  before=len(requests)
  loc("#scope-apply").click()
  assert loc("#brief-project").input_value()=="Example <script>Brand</script>"
  assert "Original setting" in loc("#brief-audience").input_value()
  assert "EN, ES" in loc("#brief-region").input_value()
  assert "$800.00" in loc("#brief-budget").input_value()
  button=loc("#brief-download")
  assert button.is_visible() and button.is_enabled()
  with page.expect_download() as info: button.click()
  with open(info.value.path(),encoding="utf-8") as f: obj=json.load(f)
  assert obj["schema"]=="lityfied-commercial-brief/v1"
  assert "Original setting" in obj["fields"]["audience"] and obj["fields"]["region"]=="Requested versions: EN, ES"
  assert obj["fields"]["service"]=="$797 Anime / 3D Commercial"
  assert set(obj["fields"])==set("intent service industry project audience format targetDate budget region materials".split())
  assert "mailto:contact@lityfied.com?" in (loc("#brief-open-email").get_attribute("href") or "")
  assert len(requests)==before,requests[before:]
  assert page.evaluate("localStorage.length===0 && sessionStorage.length===0")
  assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
  assert not errors,errors
  print(f"{width}px: cost/time comparison, languages, editable storyboard, actual JSON and email draft, no send or retention")
  ctx.close()
 browser.close()
