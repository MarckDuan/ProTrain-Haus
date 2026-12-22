"""Actual browser UI against an isolated local Miniflare D1 fixture, not the hosted site."""
import os,subprocess,re
from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parents[1]
proc=subprocess.Popen(['node','tests/start-ui-fixture.mjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
 url=None
 for i in range(80):
  line=proc.stdout.readline()
  if not line:break
  if line.startswith('REVIEW_URL='):url=line.strip().split('=',1)[1];break
 if not url or not url.startswith('http://127.0.0.1:'):raise RuntimeError('Expected isolated loopback test fixture')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  errors=[]
  a=browser.new_context(viewport={'width':390,'height':850},extra_http_headers={'oai-authenticated-user-id':'local-fixture-owner'})
  b=browser.new_context(viewport={'width':1440,'height':900},extra_http_headers={'oai-authenticated-user-id':'local-fixture-owner'})
  first,second=a.new_page(),b.new_page()
  for page in [first,second]:page.on('pageerror',lambda e:errors.append(str(e)))
  first.goto(url+"review/engineering/");first.locator('#overview').get_by_text('计划场次').wait_for()
  first.locator('#seed').click();first.locator('#overview').get_by_text('151',exact=True).wait_for()
  first.locator('#sessions').select_option('2027-01-29-0930-chinese-pastry')
  for i in range(3):
   first.locator('#reserve').click();first.locator('#roster .row').nth(i).wait_for()
  first.locator('#class-info').get_by_text('候补 1',exact=False).wait_for()
  assert first.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  first.screenshot(path='/tmp/pth-cloud-console-390.png',animations='disabled')
  second.goto(url+"review/engineering/");second.locator('#overview').get_by_text('151',exact=True).wait_for()
  second.locator('#sessions').select_option('2027-01-29-0930-chinese-pastry')
  second.locator('#roster .row').nth(2).get_by_text('候补',exact=False).wait_for()
  second.locator('#roster .row').first.get_by_role('button',name='取消',exact=True).click()
  second.locator('#roster .row').nth(2).get_by_text('待确认',exact=False).wait_for()
  first.locator('#refresh').click();first.locator('#roster .row').first.get_by_text('已取消',exact=False).wait_for()
  assert second.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
  assert not errors,errors
  second.screenshot(path='/tmp/pth-cloud-console-1440.png',animations='disabled')
  browser.close()
  print('390px / 1440px separate browser contexts, shared D1 records, capacity and automatic FIFO promotion, refresh consistency PASS')
finally:
 proc.terminate();proc.wait(timeout=15)
