"""Local synthetic staff account/role acceptance in real Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, tempfile, secrets, re, json
with sync_playwright() as pw:
 chromium=os.getenv('CHROMIUM_PATH')
 browser=pw.chromium.launch(**({'executable_path':chromium} if chromium else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for width in [1440,390]:
  with tempfile.TemporaryDirectory() as tmp:
   accounts=[{'username':'demo-'+role,'role':role,'password':secrets.token_hex(24)} for role in ['manager','instructor']]
   env={**os.environ,'PROTRAIN_STAGING_DB':str(Path(tmp)/'test.sqlite'),'PROTRAIN_STAGING_STAFF_ACCOUNTS':json.dumps(accounts),'PORT':'0'}
   env.pop('PROTRAIN_STAGING_STAFF_TOKEN',None)
   proc=subprocess.Popen(['node','server/staging-server.mjs'],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
   match=re.search(r'127\.0\.0\.1:(\d+)',proc.stdout.readline());assert match
   url='http://127.0.0.1:'+match.group(1)
   contexts=[browser.new_context(viewport={'width':width,'height':950}) for _ in range(3)]
   try:
    manager,instructor,guest=[c.new_page() for c in contexts];errors=[]
    for page in [manager,instructor,guest]:page.on('pageerror',lambda e:errors.append(str(e)))
    def login(page,account):
     page.goto(url+'/preview/admin/');page.locator('#staff-account-login').wait_for(state='visible')
     assert not page.locator('#staff-login').is_visible()
     page.locator('#staff-username').fill(account['username']);page.locator('#staff-password').fill(account['password']);page.locator('#staff-account-login button').click()
     page.locator('#staff-workspace').wait_for(state='visible');page.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    login(manager,accounts[0]);assert manager.locator('#staff-identity').inner_text().startswith('demo-manager')
    manager.locator('#staff-capacity').fill('2');manager.locator('#staff-open-form button').click();manager.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill('demo-role-learner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    manager.locator('#staff-refresh').click();row=manager.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-role-learner')
    row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    login(instructor,accounts[1]);assert instructor.locator('#staff-identity').inner_text().startswith('demo-instructor')
    for id in ['staff-open-form','staff-test-fee','staff-member-event-config','staff-certificate-config','staff-membership-section','staff-guest-section','staff-reminder-section','staff-audit-section']:assert not instructor.locator('#'+id).is_visible()
    roster=instructor.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-role-learner')
    roster.get_by_text('Confirmed 已确认',exact=True).wait_for();assert not roster.get_by_text('Unpaid 未付款',exact=True).count();assert not roster.get_by_role('button',name='Cancel 取消',exact=True).count()
    out=os.getenv('QA_SHOTS')
    if out:instructor.screenshot(path=str(Path(out)/f'instructor-{width}.png'),animations='disabled',full_page=True)
    roster.get_by_role('button',name='Check in 签到').click();roster.get_by_text('Attended 已出勤',exact=True).wait_for()
    manager.locator('#staff-refresh').click();row.get_by_text('Attended 已出勤',exact=True).wait_for();manager.locator('#staff-audit').get_by_text('demo-instructor',exact=False).wait_for()
    for page in [manager,instructor]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    instructor.locator('#staff-logout').click();instructor.locator('#staff-account-login').wait_for(state='visible');assert not instructor.locator('#staff-workspace').is_visible()
    print(f'{width}px: separate manager/instructor sign-in, restricted roster, check-in, named activity, logout PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
