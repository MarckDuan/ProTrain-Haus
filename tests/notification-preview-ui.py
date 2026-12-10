"""Local course notification previews: no real external delivery."""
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
    guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill('demo-reminder-learner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    staff.locator('#staff-refresh').click();row=staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-reminder-learner')
    row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    notices=staff.locator('#staff-reminder-list');notices.get_by_role('heading',name='Booking confirmed · 预约已确认').wait_for()
    staff.locator('#staff-reminder-eve').click();assert staff.locator('#staff-reminder-time').input_value()=='2027-01-12T09:30'
    staff.locator('#staff-reminder-form button[type=submit]').click();notices.get_by_role('heading',name='Class reminder · 上课提醒').wait_for();assert notices.locator('.digital-admin-row').count()==2
    staff.locator('#staff-reminder-form button[type=submit]').click();staff.locator('#staff-reminder-feedback').get_by_text('0 new previews',exact=False).wait_for();assert notices.locator('.digital-admin-row').count()==2
    staff.locator('#guest-access-learner').fill('demo-reminder-learner');staff.locator('#guest-access-form button[type=submit]').click();staff.locator('#guest-access-result').wait_for(state='visible');code=staff.locator('#guest-access-code').input_value()
    guest.goto(url+'/preview/account/');guest.locator('#guest-code').fill(code);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible')
    guest.locator('#guest-bookings').get_by_text('Class reminder · 上课提醒 · Prepared 未发送',exact=True).wait_for()
    out=os.getenv('QA_SHOTS')
    if out:staff.locator('#staff-reminder-section').screenshot(path=str(Path(out)/f'reminder-panel-{width}.png'),animations='disabled')
    row.get_by_role('button',name='Cancel 取消',exact=True).click();row.get_by_text('Cancelled 已取消',exact=True).wait_for()
    notices.get_by_role('heading',name='Booking cancelled · 预约已取消').wait_for();assert notices.get_by_text('Withdrawn 已撤回',exact=False).count()==2
    guest.locator('#guest-refresh').click();guest.locator('#guest-bookings').get_by_text('Class reminder · 上课提醒 · Withdrawn 已撤回',exact=True).wait_for()
    guest.locator('#guest-bookings').get_by_text('Booking cancelled · 预约已取消 · Prepared 未发送',exact=True).wait_for()
    assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert staff.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert not errors,errors
    print(f'{width}px: confirmation, SGT 24h reminder, duplicate suppression and cancellation withdrawal synchronized PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
