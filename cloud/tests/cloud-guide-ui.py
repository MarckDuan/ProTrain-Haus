"""Synthetic customer / staff journey against real local Miniflare D1; never hosted auth."""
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
  contexts=[browser.new_context(viewport={'width':w,'height':900},extra_http_headers={'oai-authenticated-user-id':'local-fixture-owner'}) for w in [390,1440]]
  guest,staff=[c.new_page() for c in contexts];errors=[]
  for p in [guest,staff]:
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.goto(url+'review/start/')
   assert p.locator('img').evaluate_all("(els)=>els.every(e=>e.complete&&e.naturalWidth>0)")
   assert p.locator('input').count()==0
  def enter(p,label):
   p.get_by_role('button',name=label,exact=False).click()
   p.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  def leave(p):
   p.locator('#leave').click()
   p.locator('#home').wait_for()
  enter(guest,'Book a class')
  guest.locator('#actions button').click()
  guest.locator('#records').get_by_text('Pending confirmation',exact=False).wait_for()
  enter(staff,'Manage bookings')
  staff.locator('#records').get_by_text('Example customer',exact=False).wait_for()
  staff.get_by_role('button',name='Confirm · 确认').click()
  staff.get_by_role('button',name='Check in · 签到').click()
  guest.locator('#refresh').click()
  guest.locator('#records').get_by_text('Attended',exact=False).wait_for()
  leave(guest)
  enter(guest,'Use my class package')
  guest.locator('.balance').get_by_text('4 classes left').wait_for()
  guest.locator('#actions button').click()
  guest.locator('.balance').get_by_text('3 classes left').wait_for()
  guest.locator('#records').get_by_text('Credit reserved',exact=False).wait_for()
  staff.locator('#refresh').click()
  row=staff.locator('.row').filter(has_text='Example member')
  row.get_by_role('button',name='Confirm · 确认').click()
  row.get_by_role('button',name='Check in · 签到').click()
  guest.locator('#refresh').click()
  guest.locator('#records').get_by_text('Credit used',exact=False).wait_for()
  guest.locator('.balance').get_by_text('3 classes left').wait_for()
  for p,w in [(guest,390),(staff,1440)]:
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   p.screenshot(path=f'/tmp/pth-cloud-guide-{w}.png',animations='disabled',full_page=True)
  leave(staff)
  enter(staff,'Record attendance')
  assert staff.locator('#classes option').count()==1
  assert 'Branch centre' in staff.locator('#classes option').inner_text()
  assert not errors,errors
  browser.close()
 print('PASS: 390/1440 independent browsers; customer booking -> manager confirm/check-in -> customer sees attendance; package 4->3 -> redeemed; instructor centre scope; images, no code inputs, no overflow.')
finally:
 proc.terminate();proc.wait(timeout=15)
