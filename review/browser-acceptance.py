"""Owner-only browser review regression. Works against an authorized running static preview."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
url=os.environ.get('REVIEW_URL','http://localhost:4173/')
local_fixture=not os.environ.get('REVIEW_URL')
base=url.rstrip('/')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    for width in [390,1440]:
        ctx=browser.new_context(viewport={'width':width,'height':900},device_scale_factor=1)
        if local_fixture:
            import mimetypes
            from urllib.parse import urlparse,unquote
            root=Path(os.environ.get('REVIEW_DIST','../private-review-site/dist')).resolve()
            def serve(route):
                rel=unquote(urlparse(route.request.url).path).lstrip('/')
                f=(root/rel).resolve()
                if root not in [f,*f.parents]:return route.abort()
                if f.is_dir():f=f/'index.html'
                if not f.is_file():return route.fulfill(status=404,body='Not found')
                mime='application/wasm' if f.suffix=='.wasm' else mimetypes.guess_type(f)[0] or 'application/octet-stream'
                return route.fulfill(status=200,path=str(f),content_type=mime)
            ctx.route(base+'/**',serve)
        page=ctx.new_page();errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        def goto(path):
            page.goto(base+path);page.locator('.review-guide').wait_for()
        def screen(name):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),f'overflow {name} {width}'
            page.screenshot(path=f'/tmp/pth-{name}-{width}.png',animations='disabled')
        routes=list(Path(os.environ.get('REVIEW_DIST','../private-review-site/dist')).rglob('index.html'))
        assert len(routes)==39,f'Expected 38 website routes plus one review start route, got {len(routes)}'
        for i in routes:
            rel=str(i.relative_to(Path(os.environ.get('REVIEW_DIST','../private-review-site/dist')))).removesuffix('index.html')
            assert page.goto(f'{base}/{rel}',wait_until='domcontentloaded').status==200,rel
        goto('/');page.get_by_role('link',name='Explore Cooking training / 查看料理培训培训').wait_for(state='attached',timeout=10000)
        screen('home');goto('/programmes/');screen('programmes');goto('/courses/pricing/');screen('prices')
        goto('/calendar/');page.get_by_text('Private browser review · 本浏览器虚拟数据库测试',exact=False).wait_for(timeout=20000)
        screen('calendar')
        # A fresh ordinary class in the shared browser database.
        card=page.locator('article.digital-session').filter(has_text='A Table for Three #1').first
        card.get_by_role('button',name='Book 预约',exact=True).click()
        assert page.locator('#demo-learner-id').input_value()=='demo-review-family'
        page.get_by_role('button',name='Submit test booking 提交测试预约').click()
        page.locator('#booking-body').get_by_text('Requested 待确认',exact=True).wait_for()
        page.locator('#close-booking').click()
        goto('/preview/account/')
        page.get_by_role('button',name='一键体验客户',exact=True).click()
        page.locator('#guest-records').wait_for(state='visible',timeout=20000)
        page.locator('#guest-bookings').get_by_text('A Table for Three #1',exact=False).wait_for()
        page.locator('#guest-entitlements').get_by_text('2 of 4 available',exact=False).wait_for()
        screen('customer')
        page.locator('#guest-credit-submit').click()
        page.locator('#guest-credit-feedback').get_by_text('Reservation requested',exact=False).wait_for()
        page.locator('#guest-entitlements').get_by_text('1 of 4 available',exact=False).wait_for()
        page.locator('#guest-member-events').get_by_role('button',name='Register for activity 报名会员活动').click()
        page.locator('#guest-member-feedback').get_by_text('Activity registration requested',exact=False).wait_for()
        goto('/preview/admin/')
        page.get_by_role('button',name='一键体验管理员',exact=True).click()
        page.locator('#staff-workspace').wait_for(state='visible',timeout=20000)
        page.locator('#staff-bookings').get_by_text('demo-review-family',exact=True).wait_for()
        page.locator('#staff-bookings').get_by_role('button',name='Confirm 确认',exact=True).click()
        page.locator('#staff-bookings').get_by_text('Confirmed 已确认',exact=True).wait_for()
        screen('admin')
        page.locator('#staff-session').select_option('2027-01-17-0930-healthy-ageing')
        page.locator('#staff-bookings').get_by_text('Paid 已付款',exact=True).wait_for()
        page.locator('#staff-reminder-section').get_by_text('Class reminder',exact=False).wait_for()
        page.locator('#staff-logout').click()
        page.get_by_role('button',name='体验分中心老师',exact=True).click()
        page.locator('#staff-workspace').wait_for(state='visible')
        page.locator('#staff-bookings').get_by_text('demo-review-branch-learner',exact=True).wait_for()
        assert page.locator('#staff-session option').count()==2
        assert not page.locator('#staff-membership-section').is_visible()
        goto('/preview/certificates/')
        page.get_by_role('button',name='一键验证测试证书',exact=True).click()
        page.get_by_text('Verified test record · 测试记录有效',exact=True).wait_for()
        screen('certificate')
        assert not errors, errors
        assert page.evaluate("document.documentElement.dataset.reviewStorageError !== 'true'")
        print(f'{width}px: 38 routes; ordinary booking -> account -> credit hold -> member event -> staff confirmation/payment/reminder -> scoped teacher -> certificate PASS',flush=True)
        ctx.close()
    browser.close()
