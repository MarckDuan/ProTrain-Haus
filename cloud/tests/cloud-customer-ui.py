"""Customer catalogue and synthetic booking against local Miniflare/workerd D1."""
import os, subprocess
from pathlib import Path
from datetime import datetime, timezone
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
        def post(page,path,data):
            return page.request.post(url+'api/'+path,headers={'Origin':url.rstrip('/')},data=data)
        for width in (390,1440):
            context=browser.new_context(viewport={'width':width,'height':900},extra_http_headers=fixture)
            p=context.new_page()
            errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.clock.set_fixed_time(datetime(2026,12,23,tzinfo=timezone.utc))
            p.goto(url+'classes/')
            if width==390:
                expect(p.get_by_text('No classes are open',exact=False)).to_be_visible()
                expect(p.get_by_text('Not open · 尚未开放',exact=True)).to_have_count(3)
                expect(p.locator('.card button')).to_have_count(0)
            assert p.request.post(url+'api/seed',headers={'Origin':url.rstrip('/')},data={}).ok
            if width==1440:
                code=post(p,'review/issue',{'actorId':'demo-customer-desktop','kind':'guest'}).json()['code']
                assert post(p,'review/redeem',{'code':code}).ok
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
            p.get_by_role('button',name='Continue to test payment').click()
            if width==390:
                p.get_by_text('Test a payment failure',exact=False).click()
                p.get_by_role('button',name='Simulate failure').click()
                expect(p.get_by_text('Test payment failed',exact=False)).to_be_visible()
                p.get_by_role('button',name='Retry test payment').click()
            else:
                p.get_by_role('button',name='Simulate payment').click()
            expect(p.get_by_text('Test payment recorded: S$158',exact=False)).to_be_visible()
            expect(p.get_by_role('dialog').get_by_text('Pending confirmation',exact=False)).to_be_visible()
            p.get_by_role('dialog').get_by_role('button',name='My bookings').click()
            expect(p.get_by_role('dialog').get_by_text('Chinese Pastry',exact=False)).to_be_visible()
            p.get_by_role('button',name='Buy classes').click()
            p.get_by_role('button',name='Choose '+('4-class package' if width==390 else 'Annual membership')).click()
            p.get_by_role('button',name='Simulate payment').click()
            expect(p.get_by_text('Test payment recorded: '+('S$568' if width==390 else 'S$998'),exact=False)).to_be_visible()
            p.get_by_role('dialog').get_by_role('button',name='My bookings').click()
            expect(p.get_by_text('From 2027-01-01:',exact=False)).to_be_visible()
            p.get_by_role('button',name='Close').click()
            assert not errors,errors
            context.close()
        # Both seats were booked by independent synthetic customers; a
        # third scoped customer must see the waitlist only.
        owner=browser.new_context(extra_http_headers=fixture).new_page()
        owner.goto(url+'classes/')
        code=owner.request.post(url+'api/review/issue',headers={'Origin':url.rstrip('/')},
             data={'actorId':'demo-customer-wait-ui','kind':'guest'}).json()['code']
        assert owner.request.post(url+'api/review/redeem',headers={'Origin':url.rstrip('/')},data={'code':code}).ok
        owner.reload()
        owner.locator('.card').filter(has_text='Chinese Pastry').get_by_role('button',name='Join waitlist').click()
        owner.get_by_role('dialog').get_by_role('button',name='Join waitlist').click()
        expect(owner.get_by_role('dialog').get_by_text('On the waitlist',exact=False)).to_be_visible()
        owner.context.close()
        manager=browser.new_context(extra_http_headers=fixture).new_page()
        manager.goto(url+'classes/')
        # Free up the failed/succeeded new-customer seat, promoting the guest
        # on the waitlist. Cancel that promoted guest too so credit tests have room.
        roster=manager.request.get(url+'api/roster?sessionId='+test_class).json()['bookings']
        for learner in ['demo-review-ordinary','demo-customer-wait-ui']:
            roster=manager.request.get(url+'api/roster?sessionId='+test_class).json()['bookings']
            booking=next(b for b in roster if b['learner_id']==learner)
            assert post(manager,'status',{'bookingId':booking['id'],'version':booking['version'],'target':'cancelled'}).ok
        assert post(manager,'credits/designate',{'sessionId':test_class,'product':'four_class'}).ok
        for width in (390,1440):
            member=f'demo-customer-member-{width}'
            result=post(manager,'credits/issue',{'ownerId':member,'product':'four_class','reference':f'demo-customer-pack-{width}','startDate':'2026-12-01'})
            assert result.ok,result.text()
            p=browser.new_context(viewport={'width':width,'height':900},extra_http_headers=fixture).new_page()
            p.clock.set_fixed_time(datetime(2026,12,23,tzinfo=timezone.utc))
            p.goto(url+'classes/')
            code=post(p,'review/issue',{'actorId':member,'kind':'guest'}).json()['code']
            assert post(p,'review/redeem',{'code':code}).ok
            p.locator('.card').filter(has_text='Chinese Pastry').get_by_role('button',name='Book class').click()
            expect(p.get_by_text('4 available for this class',exact=False)).to_be_visible()
            p.get_by_role('button',name='Use 1 package credit').click()
            expect(p.get_by_text('1 class credit held',exact=False)).to_be_visible()
            p.get_by_role('dialog').get_by_role('button',name='My bookings').click()
            expect(p.get_by_text('3 available now',exact=False)).to_be_visible()
            expect(p.get_by_text('1 held',exact=False)).to_be_visible()
            booking=next(b for b in manager.request.get(url+'api/roster?sessionId='+test_class).json()['bookings'] if b['learner_id']==member and b['status']=='requested')
            assert post(manager,'status',{'bookingId':booking['id'],'version':booking['version'],'target':'confirmed'}).ok
            p.get_by_role('button',name='Close').click()
            p.get_by_role('button',name='My bookings').click()
            expect(p.get_by_text('Confirmed · 已确认',exact=True)).to_be_visible()
            p.screenshot(path=f'/tmp/pth-customer-account-{width}.png')
            p.get_by_role('button',name='Cancel booking').click()
            p.get_by_role('button',name='Confirm cancellation').click()
            expect(p.get_by_text('Booking cancelled. Credit returned.',exact=False)).to_be_visible()
            expect(p.get_by_text('4 available now',exact=False)).to_be_visible()
            expect(p.get_by_text('0 held',exact=False)).to_be_visible()
            p.context.close()
        browser.close()
    print('PASS: real local D1 at mobile 390 / desktop 1440; new guest test payment and retry, full waitlist, returning package guest hold, confirmation and cancellation release')
finally:
    proc.terminate()
    proc.wait(timeout=15)
