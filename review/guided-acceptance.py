"""Usability acceptance: first-use owner guide and normal business failure/recovery.
Runs only with the independent built review artifact and an isolated synthetic browser context."""
import os,mimetypes
from urllib.parse import urlparse,unquote
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(os.environ['REVIEW_DIST']).resolve()
base='http://localhost:4173'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    def context(width):
        ctx=browser.new_context(viewport={'width':width,'height':850},device_scale_factor=1)
        def serve(route):
            f=(root/unquote(urlparse(route.request.url).path).lstrip('/')).resolve()
            if root not in [f,*f.parents]:return route.abort()
            if f.is_dir():f=f/'index.html'
            if not f.is_file():return route.fulfill(status=404,body='Not found')
            mime='application/wasm' if f.suffix=='.wasm' else mimetypes.guess_type(f)[0] or 'application/octet-stream'
            return route.fulfill(status=200,path=str(f),content_type=mime)
        ctx.route(base+'/**',serve)
        return ctx
    for w in [360,390,430,1440]:
        ctx=context(w);page=ctx.new_page();page.goto(base+'/review/start/')
        page.get_by_role('heading',name='选一个身份，开始体验。').wait_for()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        if w==390:page.screenshot(path='/tmp/pth-v2-start-390.png',animations='disabled',full_page=True)
        ctx.close()
    ctx=context(390);page=ctx.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept()) # synthetic test confirmation only
    page.goto(base+'/review/start/')
    page.get_by_role('link',name='开始预约',exact=True).click()
    card=page.locator('article.digital-session').filter(has_text='Chinese Pastry #4')
    card.get_by_role('button',name='Book 预约',exact=True).click()
    assert page.locator('#demo-learner-id').input_value()=='demo-review-family'
    page.get_by_role('button',name='Submit test booking 提交测试预约').click()
    page.locator('#booking-body').get_by_text('Requested 待确认',exact=True).wait_for()
    page.locator('#close-booking').click()
    page.get_by_role('link',name='下一步：我的课程与课时',exact=True).click()
    page.locator('#guest-records').wait_for(state='visible',timeout=20000)
    assert not page.locator('#guest-code').is_visible()
    page.locator('#guest-bookings').get_by_text('Chinese Pastry #4',exact=False).wait_for()
    page.locator('#guest-entitlements').get_by_text('2 of 4 available',exact=False).wait_for()
    assert page.locator('#guest-records > section').first.locator('#guest-entitlements').count()==1
    assert not page.locator('#guest-entitlements .entitlement-detail').get_attribute('open')
    page.screenshot(path='/tmp/pth-v2-member-390.png',animations='disabled')
    page.locator('#guest-credit-submit').click()
    page.locator('#guest-credit-feedback').get_by_text('Reservation requested',exact=False).wait_for()
    page.locator('#guest-entitlements').get_by_text('1 of 4 available',exact=False).wait_for()
    page.get_by_role('link',name='返回体验首页',exact=True).click()
    page.get_by_role('link',name='进入管理后台',exact=True).click()
    page.locator('#staff-workspace').wait_for(state='visible',timeout=20000)
    page.locator('#staff-session-summary').get_by_text('Chinese Pastry #4',exact=False).wait_for()
    assert not page.locator('#staff-password').is_visible()
    row=page.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-review-family')
    row.get_by_text('Requested 待确认',exact=True).wait_for()
    row.get_by_role('button',name='Confirm 确认',exact=True).click()
    row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    row.get_by_role('button',name='Check in 签到',exact=True).click()
    row.get_by_text('Attended 已出勤',exact=True).wait_for()
    # Cancel a held credit booking, which returns the credit to the same shared package.
    page.locator('#staff-session').select_option('2027-01-22-0930-chinese-pastry')
    row=page.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-review-family')
    row.get_by_role('button',name='Cancel 取消',exact=True).click()
    row.get_by_text('Cancelled 已取消',exact=True).wait_for()
    page.goto(base+'/preview/account/?guide=member')
    page.locator('#guest-entitlements').get_by_text('2 of 4 available',exact=False).wait_for(timeout=20000)
    page.locator('#guest-bookings').get_by_text('Attended 已出勤',exact=True).first.wait_for()
    # Payment simulation using a separate synthetic customer.
    page.goto(base+'/calendar/?month=1&programme=healthy-ageing')
    card=page.locator('article.digital-session').filter(has_text='Healthy Ageing #1').first
    card.get_by_role('button',name='Book 预约',exact=True).click()
    page.locator('#demo-learner-id').fill('demo-review-friend')
    page.get_by_role('button',name='Submit test booking 提交测试预约').click()
    page.locator('#booking-body').get_by_text('Requested 待确认',exact=True).wait_for()
    page.goto(base+'/preview/account/')
    page.get_by_role('button',name='体验共享课包用户',exact=True).click()
    page.locator('#guest-records').wait_for(state='visible',timeout=20000)
    paid=page.locator('#guest-bookings .digital-admin-row').filter(has_text='Healthy Ageing #1')
    paid.get_by_role('button',name='Simulate failure 模拟失败',exact=True).click()
    page.locator('#guest-payment-feedback').get_by_text('Test payment failed',exact=False).wait_for()
    paid.get_by_text('Unpaid 未付款',exact=True).wait_for()
    paid.get_by_role('button',name='Simulate success 模拟成功',exact=True).click()
    page.locator('#guest-payment-feedback').get_by_text('Test payment completed',exact=False).wait_for()
    paid.get_by_text('Paid 已付款',exact=True).wait_for()
    # User-friendly certificate direct entry.
    page.goto(base+'/preview/certificates/?guide=certificate')
    page.get_by_text('Verified test record · 测试记录有效',exact=True).wait_for(timeout=20000)
    assert not page.locator('#certificate-code').is_visible()
    # Branch role auto-entry, same data and restricted centre selection.
    page.goto(base+'/preview/admin/?guide=branch')
    page.locator('#staff-workspace').wait_for(state='visible',timeout=20000)
    page.locator('#staff-bookings').get_by_text('demo-review-branch-learner',exact=True).wait_for()
    assert page.locator('#staff-session option').count()==2
    assert not page.locator('#staff-membership-section').is_visible()
    assert not errors,errors
    print('FIRST-USE GUIDE: 360/390/430/1440px rendered; normal reservation, automatic customer entry, balance, admin confirmation/check-in, cancellation restores credit, simulated payment failure/success, certificate and branch role PASS')
    ctx.close();browser.close()
