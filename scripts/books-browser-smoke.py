from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch()
    for width,height in [(390,844),(1280,900)]:
        page=browser.new_page(viewport={'width':width,'height':height})
        errors=[]
        page.on('pageerror',lambda exc: errors.append(str(exc)))
        page.goto('http://127.0.0.1:3000/?reader=gnosis')
        expect(page.locator('#reader-status')).to_contain_text('+75 Architect Passport XP saved.')
        assert page.locator('#book-cards article').count()==4
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.reload()
        expect(page.locator('#reader-status')).to_contain_text('already saved')
        page.get_by_role('link',name='Open your 30-day digital tracker').click()
        page.get_by_role('checkbox',name='Day 1',exact=True).check()
        page.reload()
        assert page.get_by_role('checkbox',name='Day 1',exact=True).is_checked()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.goto('http://127.0.0.1:3000/universe/passport.html#architect-trials')
        expect(page.locator('#architect-trial-rank')).to_contain_text('75 XP')
        assert not errors, errors
        page.close()
    browser.close()
print('Desktop and mobile book funnel passed')
