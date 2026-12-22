"""Local 390/1440 browser journey using shared disposable Miniflare D1; no hosted auth."""
import os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
proc=subprocess.Popen(['node','tests/start-ui-fixture.mjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
 url=None
 for line in proc.stdout:
  if line.startswith('REVIEW_URL='):url=line.strip().split('=',1)[1];break
 assert url and url.startswith('http://127.0.0.1:')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  guest,staff=[browser.new_context(viewport={'width':w,'height':900},extra_http_headers={'oai-authenticated-user-id':'local-fixture-owner'}).new_page() for w in [390,1440]]
  errors=[]
  for p in [guest,staff]:
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(url+'review/start/')
  guest.get_by_role('button',name='Book a class',exact=False).click()
  guest.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  staff.get_by_role('button',name='Manage bookings',exact=False).click()
  staff.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  staff.get_by_role('button',name='Open example member activity',exact=False).click()
  staff.get_by_role('status').get_by_text('Member activity opened',exact=False).wait_for()
  event='2027-01-13-0930-special-events';regular='2027-01-29-0930-chinese-pastry'
  guest.locator('#refresh').click()
  guest.locator('#classes').select_option(event)
  guest.locator('#actions').get_by_text('Annual members only',exact=False).wait_for()
  guest.get_by_role('button',name='Simulate purchase · 模拟购买 998').click()
  guest.locator('#credits').get_by_text('12 available monthly credits',exact=False).wait_for()
  guest.goto(url+'classes/?class='+event)
  guest.get_by_role('dialog').get_by_role('button',name='Join member activity').click()
  guest.get_by_role('dialog').get_by_text('Pending confirmation',exact=False).wait_for()
  guest.goto(url+'review/start/?task=booking&class='+event)
  guest.get_by_role('button',name='Book a class',exact=False).click()
  guest.locator('#records').get_by_text('Member activity · 无需付费、不扣课时',exact=True).wait_for()
  assert guest.locator('#records').get_by_role('button',name='Simulate S$158 payment',exact=False).count()==0
  staff.locator('#refresh').click()
  staff.locator('#records').get_by_text('Pending confirmation',exact=False).wait_for()
  staff.get_by_role('button',name='Confirm · 确认').click()
  guest.locator('#refresh').click()
  guest.locator('#records').get_by_text('Confirmed · 已确认',exact=True).wait_for()
  guest.locator('#credits').get_by_text('12 available monthly credits',exact=False).wait_for()
  guest.locator('#classes').select_option(regular)
  guest.get_by_role('button',name='Use monthly credit',exact=False).click()
  guest.locator('#credits').get_by_text('11 available monthly credits',exact=False).wait_for()
  staff.locator('#classes').select_option(regular)
  staff.get_by_role('button',name='Enable test attendance records',exact=False).click()
  staff.get_by_role('status').get_by_text('Eligibility updated',exact=False).wait_for()
  staff.get_by_role('button',name='Confirm · 确认').click()
  staff.get_by_role('button',name='Check in · 签到').click()
  staff.get_by_role('button',name='Issue reviewed attendance record',exact=False).click()
  staff.locator('#records').get_by_text('Test attendance record issued',exact=False).wait_for()
  guest.locator('#refresh').click()
  guest.get_by_role('button',name='Verify my test record',exact=False).click()
  guest.locator('#cert-result').get_by_text('Verified synthetic attendance',exact=False).wait_for()
  code=guest.locator('.certificate-code').inner_text()
  staff.locator('#certificate-lookup summary').click()
  staff.locator('#cert-lookup').fill(code)
  staff.get_by_role('button',name='Verify record · 查询验证').click()
  staff.locator('#cert-result').get_by_text('Verified synthetic attendance',exact=False).wait_for()
  for p,w in [(guest,390),(staff,1440)]:
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   p.screenshot(path=f'/tmp/pth-cloud-members-{w}.png',full_page=True,animations='disabled')
  staff.get_by_role('button',name='Revoke test record',exact=False).click()
  staff.locator('#records').get_by_text('Test record revoked',exact=False).wait_for()
  guest.locator('#refresh').click()
  guest.get_by_role('button',name='Verify my test record',exact=False).click()
  guest.locator('#cert-result').get_by_text('Revoked · 已撤销',exact=True).wait_for()
  guest.goto(url+'classes/?view=certificates')
  guest.get_by_role('dialog').get_by_role('button',name='Verify record').click()
  guest.get_by_role('dialog').get_by_role('status').get_by_text('Revoked · 已撤销',exact=True).wait_for()
  staff.locator('#leave').click()
  staff.get_by_role('button',name='Record attendance',exact=False).click()
  staff.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  assert staff.locator('#certificates').is_hidden()
  assert staff.locator('#classes option').count()==1
  assert not errors,errors
  browser.close()
 print('PASS: two independent mobile/desktop browsers, annual activity no fee/credit, confirmation, regular attendance, explicit certificate issue/independent verification/revocation, branch scope.')
finally:
 proc.terminate();proc.wait(timeout=15)
