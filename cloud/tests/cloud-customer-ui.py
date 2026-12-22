"""Customer catalogue and synthetic booking against local Miniflare/workerd D1."""
import os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parents[1]
proc=subprocess.Popen(['node','tests/start-ui-fixture.mjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
    for line in proc.stdout:
        if line.startswith('REVIEW_URL='):
            url=line.strip().split('=',1)[1]
            break
    else:
        raise RuntimeError('Local D1 fixture did not start')
    assert url.startswith('http://127.0.0.1:')
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
        fixture={'oai-authenticated-user-id':'local-fixture-owner'}
        test_class='2027-01-29-0930-chinese-pastry'
        for width in (390,1440):
            context=browser.new_context(viewport={'width':width,'height':900},extra_http_headers=fixture)
            p=context.new_page()
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(url+'classes/')
            if width==390:
                expect(p.get_by_text('No classes are open',exact=False)).to_be_visible()
                expect(p.get_by_text('Not open · 尚未开放',exact=True)).to_have_count(3)
                expect(p.locator('.card button')).to_have_count(0)
            assert p.request.post(url+'api/seed',headers={'Origin':url.rstrip('/')},data={}).ok
            p.reload()
            expect(p.get_by_role('heading',name='Book a class')).to_be_visible()
            expect(p.locator('a[href*="/review/start"],a[href*="/review/engineering"],input')).to_have_count(0)
            pastry=p.locator('.card').filter(has_text='Chinese Pastry')
            expect(pastry.get_by_text('S$158',exact=True)).to_be_visible()
            assert pastry.locator('img').evaluate('async img=>{await img.decode(); return img.naturalWidth>0}')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert pastry.get_by_role('button').bounding_box()['height']>=44
            p.screenshot(path=f'/tmp/pth-customer-{width}.png',full_page=True)
            pastry.get_by_role('button',name='Book class').click()
            expect(p.get_by_role('dialog')).to_be_visible()
            p.get_by_role('button',name='Request booking').click()
            expect(p.get_by_role('dialog').get_by_text('Pending confirmation',exact=False)).to_be_visible()
            p.get_by_role('dialog').get_by_role('button',name='My bookings').click()
            expect(p.get_by_role('dialog').get_by_text('Chinese Pastry',exact=False)).to_be_visible()
            p.get_by_role('button',name='Close').click()
            assert not errors,errors
            context.close()
        # Fill the second seat with an independent synthetic person. Then use
        # another scoped customer to verify the UI does not promise a seat.
        owner=browser.new_context(extra_http_headers=fixture).new_page()
        owner.goto(url+'classes/')
        assert owner.request.post(url+'api/reserve',headers={'Origin':url.rstrip('/')},
             data={'sessionId':test_class,'learnerId':'demo-customer-fill','requestKey':'demo-customer-fill-key'}).ok
        code=owner.request.post(url+'api/review/issue',headers={'Origin':url.rstrip('/')},
             data={'actorId':'demo-customer-wait-ui','kind':'guest'}).json()['code']
        assert owner.request.post(url+'api/review/redeem',headers={'Origin':url.rstrip('/')},data={'code':code}).ok
        owner.reload()
        owner.locator('.card').filter(has_text='Chinese Pastry').get_by_role('button',name='Join waitlist').click()
        owner.get_by_role('dialog').get_by_role('button',name='Join waitlist').click()
        expect(owner.get_by_role('dialog').get_by_text('On the waitlist',exact=False)).to_be_visible()
        browser.close()
    print('PASS: real local D1 customer catalogue, mobile 390 / desktop 1440, imagery, reservation and account; full class waitlist')
finally:
    proc.terminate()
    proc.wait(timeout=15)
