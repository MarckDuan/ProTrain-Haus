"""Synthetic payment workflow in isolated local Chromium, no external provider."""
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
   contexts=[browser.new_context(viewport={'width':width,'height':950}) for _ in range(2)]
   try:
    staff,guest=[c.new_page() for c in contexts];errors=[]
    for page in [staff,guest]:page.on('pageerror',lambda e:errors.append(str(e)))
    staff.goto(url+'/preview/admin/');staff.locator('#staff-token').fill(token);staff.locator('#staff-login button').click();staff.locator('#staff-workspace').wait_for(state='visible');staff.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    staff.locator('#staff-capacity').fill('2');staff.locator('#staff-open-form button').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill('demo-payment-learner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    staff.locator('#guest-access-learner').fill('demo-payment-learner');staff.locator('#guest-access-form button[type=submit]').click();staff.locator('#guest-access-result').wait_for(state='visible');code=staff.locator('#guest-access-code').input_value()
    guest.goto(url+'/preview/account/');guest.locator('#guest-code').fill(code);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible')
    row=guest.locator('#guest-bookings .digital-admin-row').first;row.get_by_text('Unpaid 未付款',exact=True).wait_for();assert not row.get_by_role('button',name='Simulate success 模拟成功').count()
    staff.locator('#staff-enable-test-fee').click();staff.locator('#staff-test-fee-state').get_by_text('S$158 test checkout enabled',exact=False).wait_for()
    guest.locator('#guest-refresh').click();row.get_by_role('button',name='Simulate failure 模拟失败').click();guest.locator('#guest-payment-feedback').get_by_text('Test payment failed',exact=False).wait_for();row.get_by_text('Unpaid 未付款',exact=True).wait_for()
    out=os.getenv('QA_SHOTS')
    if out:guest.screenshot(path=str(Path(out)/f'test-payment-before-{width}.png'),animations='disabled',full_page=True)
    row.get_by_role('button',name='Simulate success 模拟成功').click();guest.locator('#guest-payment-feedback').get_by_text('Test payment completed',exact=False).wait_for();row.get_by_text('Paid 已付款',exact=True).wait_for();assert not row.get_by_role('button',name='Simulate success 模拟成功').count()
    staff.locator('#staff-refresh').click();managerrow=staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-payment-learner');managerrow.get_by_text('Paid 已付款',exact=True).wait_for();managerrow.get_by_text('TEST ONLY · 模拟付款',exact=False).wait_for()
    if out:guest.screenshot(path=str(Path(out)/f'test-payment-after-{width}.png'),animations='disabled',full_page=True)
    managerrow.get_by_role('button',name='Mark refunded 标记退款').click();managerrow.get_by_text('Refunded 已退款',exact=True).wait_for()
    guest.locator('#guest-refresh').click();row.get_by_text('Refunded 已退款',exact=True).wait_for()
    assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert staff.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert not errors,errors
    print(f'{width}px: fee disabled/enabled, simulated failure/success, manager sees receipt, refund and guest refresh PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
