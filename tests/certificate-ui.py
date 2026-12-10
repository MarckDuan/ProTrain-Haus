"""Test attendance certificate issuer and private/public verifier in Chromium."""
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
    staff,guest,verify=[c.new_page() for c in contexts];errors=[]
    for page in [staff,guest,verify]:page.on('pageerror',lambda e:errors.append(str(e)))
    staff.on('dialog',lambda dialog:dialog.accept())
    staff.goto(url+'/preview/admin/');staff.locator('#staff-token').fill(token);staff.locator('#staff-login button').click();staff.locator('#staff-workspace').wait_for(state='visible');staff.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    staff.locator('#staff-enable-certificate').click();staff.locator('#staff-certificate-state').get_by_text('Test attendance certificates enabled',exact=False).wait_for()
    staff.locator('#staff-capacity').fill('2');staff.locator('#staff-open-form button').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill('demo-certificate-learner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    staff.locator('#staff-refresh').click();row=staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-certificate-learner');row.get_by_text('Requested 待确认',exact=True).wait_for();assert not row.get_by_role('button',name='Issue test attendance certificate 发放测试出勤证书').count()
    row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    row.get_by_role('button',name='Check in 签到',exact=True).click();row.get_by_text('Attended 已出勤',exact=True).wait_for()
    row.get_by_role('button',name='Issue test attendance certificate 发放测试出勤证书').click();row.get_by_text('TEST CERTIFICATE · Issued 已发放',exact=False).wait_for()
    staff.locator('#guest-access-learner').fill('demo-certificate-learner');staff.locator('#guest-access-form button[type=submit]').click();staff.locator('#guest-access-result').wait_for(state='visible');access=staff.locator('#guest-access-code').input_value()
    guest.goto(url+'/preview/account/');guest.locator('#guest-code').fill(access);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible')
    cert=guest.locator('#guest-bookings .certificate-code');cert.wait_for();code=cert.inner_text();assert re.fullmatch(r'PTH-TEST-[0-9A-F]{24}',code)
    verify.goto(url+'/preview/certificates/');verify.locator('#certificate-code').fill('PTH-TEST-000000000000000000000000');verify.locator('#certificate-form button').click();verify.get_by_text('No matching test record',exact=False).wait_for()
    verify.locator('#certificate-code').fill(code);verify.locator('#certificate-form button').click();verify.get_by_text('Verified test record · 测试记录有效',exact=True).wait_for()
    result=verify.locator('#certificate-result');assert 'demo-certificate-learner' not in result.inner_text();assert 'not a professional qualification' in result.inner_text()
    out=os.getenv('QA_SHOTS')
    if out:verify.screenshot(path=str(Path(out)/f'certificate-verify-{width}.png'),animations='disabled',full_page=True)
    row.get_by_role('button',name='Revoke test certificate 撤销测试证书').click();row.get_by_text('TEST CERTIFICATE · Revoked 已撤销',exact=False).wait_for()
    verify.locator('#certificate-form button').click();verify.get_by_text('Revoked test record · 测试记录已撤销',exact=True).wait_for()
    guest.locator('#guest-refresh').click();guest.locator('#guest-bookings').get_by_text('Revoked 已撤销',exact=True).wait_for()
    for page in [staff,guest,verify]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print(f'{width}px: reviewed attendance issue, private code, minimal public verification, missing/revoked status, synchronized guest record PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
