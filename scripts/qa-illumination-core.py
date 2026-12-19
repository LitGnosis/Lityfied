"""Playwright browser smoke: use production-equivalent local base with Scouter script."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ.get('BASE_URL','http://127.0.0.1:8463')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_BINARY','/usr/bin/chromium'),
        args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-sandbox'])
    desktop=b.new_context(viewport={'width':1100,'height':900})
    page=desktop.new_page()
    page.goto(base+'/universe/illumination-core.html')
    view=page.locator('#core-view')
    expect(view).to_have_attribute('data-renderer','webgl',timeout=15000)
    expect(view.locator('canvas')).to_be_visible()
    before=view.screenshot()
    view.focus();page.keyboard.press('ArrowRight')
    assert before!=view.screenshot()
    before=view.screenshot()
    view.hover();page.mouse.down();page.mouse.move(600,410,steps=5);page.mouse.up()
    assert before!=view.screenshot()
    page.locator('#surge').click(); expect(page.get_by_role('status')).to_contain_text('Surge complete')
    page.wait_for_timeout(960)
    page.locator('#surge').click()
    assert page.evaluate("LityfiedScouter.read().ids") == ['core:first-surge']
    page.reload()
    assert page.evaluate("LityfiedScouter.read().score") == 30
    expect(view).to_have_attribute('data-renderer','webgl',timeout=15000)
    page.evaluate("""() => {
      const gl=document.querySelector('#core-view canvas').getContext('webgl2');
      gl.getExtension('WEBGL_lose_context').loseContext();
    }""")
    expect(view).to_have_attribute('data-renderer','fallback')
    print('PASS WebGL/SwiftShader, keyboard, drag, surge, context loss, dedupe and persistence')
    mobile=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
    mobile.route('**/three.module.min.js',lambda route:route.abort())
    page=mobile.new_page()
    page.goto(base+'/universe/illumination-core.html')
    expect(page.locator('#core-view')).to_have_attribute('data-renderer','fallback')
    expect(page.locator('#fallback')).to_be_visible()
    page.locator('#left').tap()
    assert page.locator('#fallback').evaluate("(e)=>e.style.getPropertyValue('--turn')") != ''
    page.locator('#surge').tap()
    expect(page.get_by_role('status')).to_contain_text('Surge complete')
    assert page.evaluate("getComputedStyle(document.querySelector('#fallback span')).animationName") == 'none'
    assert page.evaluate("LityfiedScouter.read().score") == 30
    print('PASS unavailable module fallback, 390px touch and reduced motion')
