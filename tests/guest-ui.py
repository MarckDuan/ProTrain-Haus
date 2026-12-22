"""Browser QA: private test account, staff issued temporary code, actual DB."""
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
   line=proc.stdout.readline();match=re.search(r'127\.0\.0\.1:(\d+)',line);assert match,line
   url='http://127.0.0.1:'+match.group(1)
   staffctx=browser.new_context(viewport={'width':width,'height':950});guestctx=browser.new_context(viewport={'width':width,'height':950})
   try:
    staff=staffctx.new_page();guest=guestctx.new_page();errors=[]
    for page in [staff,guest]:page.on('pageerror',lambda e:errors.append(str(e)))
    staff.goto(url+'/preview/admin/');staff.locator('#staff-token').fill(token);staff.locator('#staff-login button').click();staff.locator('#staff-workspace').wait_for(state='visible');staff.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    staff.locator('#staff-capacity').fill('2');staff.locator('#staff-open-form button').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill('demo-guest-owner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    staff.locator('#entitlement-owner').fill('demo-guest-owner');staff.locator('#entitlement-ref').fill('demo-guest-payment');staff.locator('#entitlement-issue button').click();staff.locator('#entitlement-list').get_by_text('4 available 可用',exact=False).wait_for()
    staff.locator('#staff-session').select_option(index=1);staff.wait_for_function("document.querySelector('#staff-capacity').value===''");
    staff.locator('#staff-capacity').fill('2');staff.locator('#staff-open-form button').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'");
    staff.locator('#eligible-four').click();staff.locator('#staff-feedback').get_by_text('Saved to test database',exact=False).wait_for()
    staff.locator('#guest-access-learner').fill('demo-guest-owner');staff.locator('#guest-access-form button[type=submit]').click();staff.locator('#guest-access-result').wait_for(state='visible');code=staff.locator('#guest-access-code').input_value();assert len(code)==32
    guest.goto(url+'/preview/account/');guest.locator('#guest-code').fill(code);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible');guest.locator('#guest-bookings').get_by_text('Requested 待确认',exact=True).wait_for();guest.locator('#guest-entitlements').get_by_text('4 of 4 available',exact=False).wait_for()
    guest.locator('#guest-credit-form').wait_for(state='visible');assert guest.locator('#guest-credit-select option').count()==1
    out=os.getenv('QA_SHOTS')
    if out:guest.screenshot(path=str(Path(out)/f'guest-credit-before-{width}.png'),full_page=True,animations='disabled')
    guest.locator('#guest-credit-submit').click();guest.locator('#guest-credit-feedback').get_by_text('Reservation requested',exact=False).wait_for()
    guest.locator('#guest-entitlements').get_by_text('3 of 4 available',exact=False).wait_for();guest.locator('#guest-bookings').get_by_text('Course credit 课时：Held 已锁定',exact=True).wait_for()
    staff.locator('#staff-refresh').click();staff.locator('#staff-bookings').get_by_text('Credit 课时：held',exact=True).wait_for();staff.locator('#staff-remaining').get_by_text('1',exact=True).wait_for();staff.locator('#entitlement-list').get_by_text('3 available 可用',exact=False).wait_for()
    assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert staff.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert not errors,errors
    out=os.getenv('QA_SHOTS')
    if out:guest.screenshot(path=str(Path(out)/f'guest-credit-after-{width}.png'),full_page=True)
    staff.locator('#staff-bookings').get_by_role('button',name='Cancel 取消',exact=True).click();staff.locator('#entitlement-list').get_by_text('4 available 可用',exact=False).wait_for()
    guest.locator('#guest-refresh').click();guest.locator('#guest-entitlements').get_by_text('4 of 4 available',exact=False).wait_for();guest.locator('#guest-bookings').get_by_text('Cancelled 已取消',exact=True).wait_for();guest.locator('#guest-credit-form').wait_for(state='visible')
    staff.locator('#guest-access-revoke').click();staff.locator('#guest-access-feedback').get_by_text('Access revoked',exact=False).wait_for();guest.locator('#guest-refresh').click();guest.locator('#guest-records').wait_for(state='hidden');assert guest.locator('#guest-bookings').inner_text()==''
    print(f'{width}px: staff issue, separate guest browser, actual records, credit booking and staff synchronization, revoke, no overflow PASS')
   finally:
    staffctx.close();guestctx.close();proc.terminate();proc.wait(timeout=10)
 browser.close()
