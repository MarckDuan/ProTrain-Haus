"""Synthetic member-only activity registration, desktop/mobile, real SQLite."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, tempfile, secrets, re
with sync_playwright() as pw:
 chromium=os.getenv('CHROMIUM_PATH')
 browser=pw.chromium.launch(**({'executable_path':chromium} if chromium else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for width in [1440,390]:
  with tempfile.TemporaryDirectory() as tmp:
   token=secrets.token_hex(24)
   proc=subprocess.Popen(['node','server/staging-server.mjs'],env={**os.environ,'PROTRAIN_STAGING_DB':str(Path(tmp)/'test.sqlite'),'PROTRAIN_STAGING_STAFF_TOKEN':token,'PORT':'0'},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
   match=re.search(r'127\.0\.0\.1:(\d+)',proc.stdout.readline());assert match
   url='http://127.0.0.1:'+match.group(1)
   contexts=[browser.new_context(viewport={'width':width,'height':950}) for _ in range(3)]
   try:
    staff,guest,other=[c.new_page() for c in contexts];errors=[]
    for page in [staff,guest,other]:page.on('pageerror',lambda e:errors.append(str(e)))
    staff.goto(url+'/preview/admin/');staff.locator('#staff-token').fill(token);staff.locator('#staff-login button').click();staff.locator('#staff-workspace').wait_for(state='visible');staff.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    staff.locator('#staff-enable-member-event').click();staff.locator('#staff-member-event-state').get_by_text('Annual member activity',exact=False).wait_for()
    staff.locator('#staff-capacity').fill('1');staff.locator('#staff-open-form button').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='1'")
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    first=guest.locator('.digital-session').first;first.get_by_role('link',name='Member access 会员报名').wait_for();assert not first.get_by_role('button',name='Book 预约').count()
    def issue(learner,product,reference):
     staff.locator('#entitlement-product').select_option(product);staff.locator('#entitlement-owner').fill(learner);staff.locator('#entitlement-ref').fill(reference)
     staff.locator('#entitlement-issue button').click();staff.locator('#entitlement-list').get_by_text(learner,exact=False).first.wait_for()
     staff.locator('#guest-access-learner').fill(learner);staff.locator('#guest-access-form button[type=submit]').click();staff.locator('#guest-access-result').wait_for(state='visible')
     return staff.locator('#guest-access-code').input_value()
    code=issue('demo-annual-owner','annual','demo-annual-payment')
    first.get_by_role('link',name='Member access 会员报名').click();guest.locator('#guest-code').fill(code);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible')
    events=guest.locator('#guest-member-events');events.get_by_role('heading',name='Reunion Dinner Special · 年夜饭专场').wait_for()
    out=os.getenv('QA_SHOTS')
    if out:events.screenshot(path=str(Path(out)/f'member-events-{width}.png'),animations='disabled')
    events.get_by_role('button',name='Register for activity 报名会员活动').click();guest.locator('#guest-member-feedback').get_by_text('Activity registration requested',exact=False).wait_for()
    guest.locator('#guest-bookings').get_by_text('Annual member activity · 年度会员活动（不扣课时）',exact=True).wait_for();guest.locator('#guest-bookings').get_by_text('Not required 无需付款',exact=True).wait_for()
    assert guest.locator('#guest-entitlements').get_by_text('Unused 未使用',exact=False).count()==12
    staff.locator('#staff-refresh').click();row=staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-annual-owner');row.get_by_text('Requested 待确认',exact=True).wait_for()
    row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    othercode=issue('demo-package-owner','four_class','demo-package-payment')
    other.goto(url+'/preview/account/');other.locator('#guest-code').fill(othercode);other.locator('#guest-login button').click();other.locator('#guest-records').wait_for(state='visible')
    other.locator('#guest-member-events').get_by_text('No eligible activities available',exact=False).wait_for()
    assert not other.locator('#guest-member-events button').count()
    row.get_by_role('button',name='Cancel 取消',exact=True).click();row.get_by_text('Cancelled 已取消',exact=True).wait_for()
    guest.locator('#guest-refresh').click();events.get_by_role('button',name='Register for activity 报名会员活动').wait_for();assert guest.locator('#guest-entitlements').get_by_text('Unused 未使用',exact=False).count()==12
    for page in [staff,guest,other]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print(f'{width}px: explicit designation, public member link, eligible annual registration, no fees/credits, four-class exclusion, cancellation release PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
