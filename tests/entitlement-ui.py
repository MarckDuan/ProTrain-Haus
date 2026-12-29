"""Optional Chromium QA for the isolated local staging interface.
Requires Python Playwright and an installed Chromium. Set CHROMIUM_PATH if needed.
Run from repository root after npm run build.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, subprocess, tempfile, secrets, re
def start(db,token):
 proc=subprocess.Popen(['node','server/staging-server.mjs'],env={**os.environ,'PROTRAIN_STAGING_DB':str(db),'PROTRAIN_STAGING_STAFF_TOKEN':token,'PORT':'0'},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
 line=proc.stdout.readline()
 match=re.search(r'127\.0\.0\.1:(\d+)',line)
 assert match, line+proc.stderr.read()
 return proc,'http://127.0.0.1:'+match.group(1)
def stop(proc):
 proc.terminate();proc.wait(timeout=10)
def login(page,url,token):
 page.goto(url+'/preview/admin/')
 page.locator('#staff-token').fill(token)
 page.get_by_role('button',name='Connect 连接后台').click()
 page.locator('#staff-workspace').wait_for(state='visible')
 page.locator('#staff-session-summary').wait_for()
 page.wait_for_function("document.querySelector('#staff-session-summary').textContent.length > 5")
with sync_playwright() as pw:
 chromium=os.getenv('CHROMIUM_PATH')
 browser=pw.chromium.launch(**({'executable_path':chromium} if chromium else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 for width in [1440,390]:
  with tempfile.TemporaryDirectory() as tmp:
   token=secrets.token_hex(24);db=Path(tmp)/'test.sqlite';proc,url=start(db,token)
   ctx=browser.new_context(viewport={'width':width,'height':950});errors=[]
   def makepage():
    p=ctx.new_page();p.on('pageerror',lambda e:errors.append(str(e)));return p
   try:
    staff=makepage();staff.goto(url+'/preview/admin/')
    staff.locator('#staff-token').fill('wrong-token');staff.get_by_role('button',name='Connect 连接后台').click();staff.get_by_text('权限码无效或数据库未连接',exact=False).wait_for();assert not staff.locator('#staff-workspace').is_visible()
    customer=makepage();customer.goto(url+'/calendar/');customer.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')");assert customer.locator('.digital-session button').first.is_disabled()
    login(staff,url,token);staff.locator('#staff-capacity').fill('2');staff.get_by_role('button',name='Set capacity and open 设置并开放').click();staff.wait_for_function("document.querySelector('#staff-remaining').textContent==='2'")
    def book(name,expected):
     guest=makepage();guest.goto(url+'/calendar/');guest.wait_for_function("document.querySelector('#calendar-mode-note').textContent.includes('Connected local staging')")
     guest.locator('.digital-session button').first.click();guest.locator('#demo-learner-id').fill(name);guest.get_by_role('button',name='Submit test booking 提交测试预约').click();guest.get_by_text(expected,exact=True).wait_for();assert guest.locator('#booking-body').get_by_text('Receipt 回执：',exact=False).count()==1;assert guest.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
     if width==390 and name=='demo-guest-c':
      out=os.getenv('QA_SHOTS')
      if out:guest.screenshot(path=str(Path(out)/'membership-customer-390.png'),animations='disabled')
     return guest
    a=book('demo-guest-a','Requested 待确认');b=book('demo-guest-b','Requested 待确认');c=book('demo-guest-c','Waitlisted 候补')
    staff.locator('#staff-refresh').click();staff.wait_for_function("document.querySelector('#staff-occupied').textContent==='2' && document.querySelector('#staff-waiting').textContent==='1'")
    staff.locator('#entitlement-owner').fill('demo-guest-a');staff.locator('#entitlement-ref').fill('demo-payment-a');staff.get_by_role('button',name='Issue test entitlement 发放测试权益').click();staff.locator('#entitlement-list').get_by_text('4 available 可用',exact=False).wait_for()
    staff.locator('#eligible-four').click();staff.wait_for_timeout(150)
    row=staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-guest-a');row.get_by_role('button',name='Hold package credit 锁定套餐课时',exact=False).click();row.get_by_text('Credit 课时：held',exact=True).wait_for()
    staff.locator('#entitlement-list').get_by_text('3 available 可用',exact=False).wait_for()
    row.get_by_role('button',name='Confirm 确认',exact=True).click();row.get_by_text('Confirmed 已确认',exact=True).wait_for()
    row.get_by_role('button',name='Check in 签到').click();row.get_by_text('Attended 已出勤',exact=True).wait_for();row.get_by_text('Credit 课时：redeemed',exact=True).wait_for();staff.locator('#entitlement-list').get_by_text('1 redeemed 核销',exact=False).wait_for()
    staff.locator('.digital-admin-row').filter(has_text='demo-guest-b').get_by_role('button',name='Cancel 取消',exact=True).click()
    staff.locator('.digital-admin-row').filter(has_text='demo-guest-c').get_by_text('Requested 待确认',exact=True).wait_for()
    assert staff.locator('#staff-occupied').inner_text()=='2';assert staff.locator('#staff-waiting').inner_text()=='0';assert staff.locator('#staff-attended').inner_text()=='1'
    assert staff.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    out=os.getenv('QA_SHOTS')
    if out:staff.evaluate('scrollTo(0,0)');staff.screenshot(path=str(Path(out)/f'membership-admin-{width}.png'),animations='disabled',full_page=True)
    assert not errors,errors
    ctx.close();stop(proc);proc,url=start(db,token);ctx=browser.new_context(viewport={'width':width,'height':950});staff=ctx.new_page();login(staff,url,token)
    staff.locator('.digital-admin-row').filter(has_text='demo-guest-a').get_by_text('Attended 已出勤',exact=True).wait_for();assert staff.locator('#staff-bookings .digital-admin-row').filter(has_text='demo-guest-a').get_by_text('Credit 课时：redeemed',exact=True).count()==1
    print(f'{width}px: authorization, open class, 3 independent browser bookings, entitlement issue/hold/redeem, confirm/check-in/cancel, FIFO promotion, persisted after server restart PASS')
   finally:
    ctx.close();stop(proc)
 browser.close()
