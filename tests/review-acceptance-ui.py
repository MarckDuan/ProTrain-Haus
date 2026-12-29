"""Run the exact fresh local review launcher, inspect actual pages at both sizes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, re
with sync_playwright() as pw:
 chromium=os.getenv('CHROMIUM_PATH')
 browser=pw.chromium.launch(**({'executable_path':chromium} if chromium else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for width in [1440,390]:
  proc=subprocess.Popen(['node','server/start-review.mjs'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  lines=[]
  try:
   for _ in range(30):
    line=proc.stdout.readline();lines.append(line)
    if 'Ctrl+C stops' in line:break
   config=''.join(lines);url=re.search(r'Website: (http://127\.0\.0\.1:\d+)/',config).group(1)
   password=re.search(r'demo-review-manager \(manager\) : (\w+)',config).group(1)
   branchpw=re.search(r'demo-review-branch-teacher \(instructor\) : (\w+)',config).group(1)
   code=re.search(r'Customer demo-review-family access code \(30 min\): (\S+)',config).group(1)
   cert=re.search(r'Test certificate code: (\S+)',config).group(1)
   contexts=[browser.new_context(viewport={'width':width,'height':950},device_scale_factor=1) for _ in range(4)]
   try:
    visitor,guest,manager,branch=[c.new_page() for c in contexts];errors=[]
    for page in [visitor,guest,manager,branch]:page.on('pageerror',lambda e:errors.append(str(e)))
    out=os.getenv('QA_SHOTS')
    def snap(page,key,selector=None):
     if not out:return
     page.evaluate('window.scrollTo(0,0)');page.wait_for_timeout(150)
     if selector:page.locator(selector).screenshot(path=str(Path(out)/f'{key}-{width}.png'),animations='disabled')
     else:page.screenshot(path=str(Path(out)/f'{key}-{width}.png'),animations='disabled',full_page=True)
    for index in Path('dist').rglob('index.html'):
     relative=str(index.relative_to('dist')).removesuffix('index.html');response=visitor.request.get(url+'/'+relative);assert response.status==200,relative
    visitor.goto(url+'/');visitor.wait_for_load_state('networkidle');snap(visitor,'01-home')
    visitor.goto(url+'/programmes/');visitor.wait_for_load_state('networkidle');snap(visitor,'02-programmes')
    visitor.goto(url+'/courses/pricing/');visitor.wait_for_load_state('networkidle');snap(visitor,'03-pricing')
    visitor.goto(url+'/calendar/');visitor.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')");snap(visitor,'04-calendar')
    visitor.locator('#view-calendar').click();snap(visitor,'05-calendar-month')
    guest.goto(url+'/preview/account/');guest.locator('#guest-code').fill(code);guest.locator('#guest-login button').click();guest.locator('#guest-records').wait_for(state='visible')
    guest.locator('#guest-entitlements').get_by_text('2 of 4 available',exact=False).wait_for()
    guest.locator('#guest-bookings').get_by_text('Paid 已付款',exact=True).wait_for();snap(guest,'06-guest-account','#guest-records')
    snap(guest,'07-credit-booking','#guest-credit-form')
    snap(guest,'08-member-event','#guest-member-events')
    guest.locator('#guest-member-events').get_by_role('button',name='Register for activity 报名会员活动').click();guest.locator('#guest-member-feedback').get_by_text('Activity registration requested',exact=False).wait_for()
    guest.locator('#guest-credit-select').select_option(index=0);guest.locator('#guest-credit-submit').click();guest.locator('#guest-credit-feedback').get_by_text('Reservation requested',exact=False).wait_for()
    def login(page,username,password):
     page.goto(url+'/preview/admin/');page.locator('#staff-account-login').wait_for(state='visible')
     page.locator('#staff-username').fill(username);page.locator('#staff-password').fill(password);page.locator('#staff-account-login button').click();page.locator('#staff-workspace').wait_for(state='visible');page.wait_for_function("document.querySelector('#staff-session-summary').textContent.length>5")
    login(manager,'demo-review-manager',password)
    manager.locator('#staff-bookings').get_by_text('demo-review-family',exact=True).wait_for();snap(manager,'09-manager-class','#staff-session-summary')
    snap(manager,'10-manager-bookings','#staff-bookings');snap(manager,'11-manager-membership','#staff-membership-section')
    manager.locator('#staff-session').select_option('2027-01-17-0930-healthy-ageing');manager.locator('#staff-bookings').get_by_text('Paid 已付款',exact=True).wait_for();snap(manager,'12-payment','#staff-bookings');snap(manager,'13-reminders','#staff-reminder-section')
    visitor.goto(url+'/preview/certificates/');visitor.locator('#certificate-code').fill(cert);visitor.locator('#certificate-form button').click();visitor.get_by_text('Verified test record · 测试记录有效',exact=True).wait_for();snap(visitor,'14-certificate')
    login(branch,'demo-review-branch-teacher',branchpw);branch.locator('#staff-bookings').get_by_text('demo-review-branch-learner',exact=True).wait_for();assert branch.locator('#staff-session option').count()==2;snap(branch,'15-branch-staff')
    for page in [visitor,guest,manager,branch]:assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    assert not errors,errors
    print(f'{width}px: launcher, 38 routes, home/programmes/pricing/calendar and connected guest, credits, event, payments, reminders, certificate, scoped centre PASS')
   finally:
    for c in contexts:c.close()
  finally:
   proc.terminate();proc.wait(timeout=10)
 browser.close()
