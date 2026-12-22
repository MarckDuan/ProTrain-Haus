"""Local mobile/desktop centre planning and role review against actual disposable D1."""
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
  guest,staff,teacher=[browser.new_context(viewport={'width':w,'height':900},extra_http_headers={'oai-authenticated-user-id':'local-fixture-owner'}).new_page() for w in [390,1440,390]]
  errors=[]
  for p in [guest,staff,teacher]:
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(url+'review/start/')
  def enter(p,label):
   p.get_by_role('button',name=label,exact=False).click();p.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  enter(guest,'Book a class');enter(staff,'Manage bookings')
  staff.get_by_role('link',name='Centres · 中心管理').click()
  staff.get_by_role('button',name='Register example centre',exact=False).click()
  staff.get_by_role('status').get_by_text('Example centre registered',exact=False).wait_for()
  draft='2027-01-22-0930-chinese-pastry'
  staff.locator('#draft-class').select_option(draft)
  staff.locator('#draft-centre').select_option('demo-satellite')
  staff.locator('#draft-capacity').fill('1')
  staff.get_by_role('button',name='Save draft',exact=False).click()
  staff.get_by_role('status').get_by_text('Draft saved',exact=False).wait_for()
  assert staff.locator('#draft-centre').input_value()=='demo-satellite'
  assert staff.locator('#draft-capacity').input_value()=='1'
  staff.get_by_role('button',name='Open test registration',exact=False).click()
  staff.get_by_role('status').get_by_text('Test class opened',exact=False).wait_for()
  staff.locator('#centre-filter').select_option('demo-satellite')
  staff.get_by_role('status').get_by_text('Centre filter updated',exact=False).wait_for()
  assert staff.locator('#classes option').count()==1
  guest.locator('#refresh').click();guest.locator('#classes').select_option(draft)
  guest.locator('#class-details').get_by_text('Satellite centre',exact=False).wait_for()
  guest.locator('#actions button').click()
  guest.locator('#records').get_by_text('Pending confirmation',exact=False).wait_for()
  assert guest.locator('#records').get_by_role('button',name='Simulate S$158 payment',exact=False).count()==0
  staff.locator('#refresh').click();staff.get_by_role('button',name='Confirm · 确认').click()
  teacher.locator('#extra-roles summary').click();enter(teacher,'Main centre attendance')
  assert teacher.locator('#classes option').count()==1
  assert teacher.locator('#classes option[value="'+draft+'"]').count()==0
  teacher.locator('#leave').click();enter(teacher,'Satellite attendance')
  assert teacher.locator('#classes option').count()==1
  assert teacher.locator('#classes').input_value()==draft
  teacher.get_by_role('button',name='Check in · 签到').click()
  guest.locator('#refresh').click();guest.locator('#records').get_by_text('Attended · 已签到',exact=True).wait_for()
  assert teacher.locator('#centres').is_hidden() and teacher.locator('#finance').is_hidden()
  for p,w in [(guest,390),(staff,1440),(teacher,390)]:
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  staff.locator('#centres').screenshot(path='/tmp/pth-cloud-centres-1440.png')
  teacher.screenshot(path='/tmp/pth-cloud-centres-390.png',full_page=True,animations='disabled')
  assert not errors,errors
  browser.close()
 print('PASS: 390/1440 centre registration/draft/publish, guest sees centre and capacity, manager filter, main/satellite staff isolated, attendance shared.')
finally:
 proc.terminate();proc.wait(timeout=15)
