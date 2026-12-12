"""Two real local browser contexts on disposable Miniflare D1, no hosted identity."""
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
  guest.locator('#actions button').click()
  guest.get_by_role('button',name='Test failed payment',exact=False).click()
  guest.locator('#finance').get_by_text('Failed · 模拟失败',exact=True).wait_for()
  guest.get_by_role('button',name='Simulate S$158 payment',exact=False).click()
  guest.locator('#finance').get_by_text('Paid · 模拟已付',exact=True).wait_for()
  staff.get_by_role('button',name='Manage bookings',exact=False).click()
  staff.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  staff.get_by_role('button',name='Confirm · 确认').click()
  staff.get_by_role('button',name='Prepare 24-hour reminder',exact=False).click()
  staff.locator('#finance').get_by_text('Class reminder · 课程提醒',exact=True).wait_for()
  guest.locator('#refresh').click()
  guest.locator('#finance').get_by_text('Class reminder · 课程提醒',exact=True).wait_for()
  staff.get_by_role('button',name='Cancel · 取消').click()
  staff.get_by_role('button',name='Review full refund',exact=False).click()
  staff.locator('#finance').get_by_text('Refunded · 模拟已退',exact=True).wait_for()
  guest.locator('#refresh').click()
  guest.locator('#finance').get_by_text('Refunded · 模拟已退',exact=True).wait_for()
  assert guest.locator('#finance').get_by_text('Withdrawn · 已撤回',exact=True).count()==2
  guest.get_by_role('button',name='Simulate purchase · 模拟购买 568').click()
  guest.locator('.balance').get_by_text('4 classes left').wait_for()
  guest.get_by_role('button',name='Simulate purchase · 模拟购买 998').click()
  guest.locator('#credits').get_by_text('12 available monthly credits',exact=False).wait_for()
  staff.locator('#refresh').click()
  staff.locator('#finance').get_by_text('Annual membership · 年度会员 · S$998',exact=True).wait_for()
  for product in ['4-class package · 四课包 · S$568','Annual membership · 年度会员 · S$998']:
   staff.locator('#finance .row').filter(has_text=product).get_by_role('button',name='Review full refund',exact=False).click()
   staff.locator('#finance .row').filter(has_text=product).get_by_text('Refunded',exact=False).wait_for()
  guest.locator('#refresh').click()
  guest.locator('#finance').get_by_text('Refunded · 模拟已退',exact=True).nth(2).wait_for()
  assert guest.locator('#credits').inner_text()==''
  for p,w in [(guest,390),(staff,1440)]:
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   p.screenshot(path=f'/tmp/pth-cloud-finance-{w}.png',full_page=True,animations='disabled')
  staff.locator('#leave').click();staff.get_by_role('button',name='Record attendance',exact=False).click()
  staff.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  assert staff.locator('#finance').is_hidden()
  assert not errors,errors
  browser.close()
 print('PASS: mobile and desktop payment failure/retry, receipt, manager confirmation/reminder withdrawal/refund, paid four-class and annual credits, refund deactivation, instructor no finance UI.')
finally:
 proc.terminate();proc.wait(timeout=15)
