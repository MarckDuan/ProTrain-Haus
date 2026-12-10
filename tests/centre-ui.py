"""Two isolated test centres and staff role scoping in Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, tempfile, secrets, re, json
with sync_playwright() as pw:
 chromium=os.getenv('CHROMIUM_PATH')
 browser=pw.chromium.launch(**({'executable_path':chromium} if chromium else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for width in [1440,390]:
  with tempfile.TemporaryDirectory() as tmp:
   accounts=[{'username':'demo-manager','role':'manager'},{'username':'demo-main-teacher','role':'instructor','centreIds':['demo-main']},{'username':'demo-branch-teacher','role':'instructor','centreIds':['demo-branch']}]
   for a in accounts:a['password']=secrets.token_hex(24)
   env={**os.environ,'PROTRAIN_STAGING_DB':str(Path(tmp)/'test.sqlite'),'PROTRAIN_STAGING_STAFF_ACCOUNTS':json.dumps(accounts),'PORT':'0'};env.pop('PROTRAIN_STAGING_STAFF_TOKEN',None)
   proc=subprocess.Popen(['node','server/staging-server.mjs'],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
   match=re.search(r'127\.0\.0\.1:(\d+)',proc.stdout.readline());assert match
   url='http://127.0.0.1:'+match.group(1)
   contexts=[browser.new_context(viewport={'width':width,'height':950}) for _ in range(4)]
   try:
    manager,main,branch,guest=[c.new_page() for c in contexts];errors=[]
    for page in [manager,main,branch,guest]:page.on('pageerror',lambda e:errors.append(str(e)))
    def login(page,account):
     page.goto(url+'/preview/admin/');page.locator('#staff-account-login').wait_for(state='visible')
     page.locator('#staff-username').fill(account['username']);page.locator('#staff-password').fill(account['password']);page.locator('#staff-account-login button').click()
     page.locator('#staff-workspace').wait_for(state='visible');page.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    login(manager,accounts[0]);assert manager.locator('#staff-centre-filter option').count()==3
    manager.locator('#staff-session').select_option(index=1);manager.locator('#staff-session-summary').get_by_text('A Table for Three #1',exact=False).wait_for()
    manager.locator('#staff-centre-assignment').select_option('demo-branch');manager.locator('#staff-centre-form button').click();manager.locator('#staff-session-summary').get_by_text('Branch test centre',exact=False).wait_for()
    manager.locator('#staff-centre-filter').select_option('demo-branch');assert manager.locator('#staff-session option').count()==1
    manager.locator('#staff-capacity').fill('2');manager.locator('#staff-open-form button').click();manager.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    assert manager.locator('#staff-centre-assignment').is_disabled()
    guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
    card=guest.locator('.digital-session').filter(has_text='A Table for Three #1').first;card.get_by_text('Branch test centre',exact=False).wait_for()
    card.locator('button').click();guest.locator('#demo-learner-id').fill('demo-branch-learner');guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text('Requested 待确认',exact=True).wait_for()
    manager.locator('#staff-refresh').click();row=manager.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-branch-learner');row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    login(main,accounts[1]);assert main.locator('#staff-centre-filter option').count()==2;assert main.locator('#staff-session option').count()==150;assert not main.locator('#staff-session option').filter(has_text='Branch test centre').count()
    login(branch,accounts[2]);assert branch.locator('#staff-centre-filter option').count()==2;assert branch.locator('#staff-session option').count()==1;assert not branch.locator('#staff-centre-form').is_visible()
    branchrow=branch.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-branch-learner');branchrow.get_by_text('Confirmed 已确认',exact=True).wait_for()
    out=os.getenv('QA_SHOTS')
    if out:branch.screenshot(path=str(Path(out)/f'centre-branch-{width}.png'),animations='disabled',full_page=True)
    branchrow.get_by_role('button',name='Check in 签到').click();branchrow.get_by_text('Attended 已出勤',exact=True).wait_for()
    manager.locator('#staff-refresh').click();row.get_by_text('Attended 已出勤',exact=True).wait_for();manager.locator('#staff-audit').get_by_text('demo-branch-teacher',exact=False).wait_for()
    for page in [manager,main,branch,guest]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print(f'{width}px: centre assignment/filter, branch-only roster, independent instructor check-in, central audit PASS')
   finally:
    for c in contexts:c.close()
    proc.terminate();proc.wait(timeout=10)
 browser.close()
