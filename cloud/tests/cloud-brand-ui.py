"""Actual local D1 browser acceptance of the same Worker bundle and brand navigation."""
import os, subprocess, re, time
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
  errors=[];bad=[]
  for p in [guest,staff]:
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('response',lambda r:bad.append((r.status,r.url)) if r.status>=400 else None)
  routes=['/']+['/'+p.relative_to(root.parent/'dist').as_posix().removesuffix('index.html') for p in sorted((root.parent/'dist').rglob('index.html')) if p.relative_to(root.parent/'dist').as_posix()!='index.html' and not p.relative_to(root.parent/'dist').as_posix().startswith('preview/')]
  assert len(routes)==35
  for p in [guest,staff]:
   for path in routes:
    r=p.goto(url+path.lstrip('/'));assert r.status==200,(path,r.status)
    p.locator('.cloud-staging-bar').wait_for()
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(path,p.viewport_size)
    # Force lazy assets to load and confirm decode; compare against actual delivery paths.
    p.locator('img').evaluate_all("(imgs)=>imgs.forEach(i=>i.loading='eager')")
    for _ in range(30):
     if p.evaluate("()=>Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)"):break
     time.sleep(.15)
    else: raise AssertionError((path,p.evaluate("()=>Array.from(document.images).filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src)")))
    assert not p.locator('a[href^="/preview/"]').count()
    assert not p.locator('a[href^="https://"]').count()
  guest.goto(url);guest.screenshot(path='/tmp/pth-brand-home-390.png',full_page=True,animations='disabled')
  staff.goto(url);staff.screenshot(path='/tmp/pth-brand-home-1440.png',full_page=True,animations='disabled')
  guest.locator('a.site-nav__item[href="/calendar/"]').click()
  guest.locator('#calendar-mode-note').get_by_text('Planning calendar only',exact=False).wait_for()
  assert guest.get_by_role('link',name='Book test class',exact=False).count()==0
  guest.get_by_role('link',name='Browse classes',exact=False).click()
  guest.get_by_text('No classes are open',exact=False).wait_for()
  guest.goto(url+'review/customer-setup/')
  guest.get_by_role('button',name='Prepare examples',exact=False).click()
  guest.get_by_role('status').get_by_text('Ready.',exact=False).wait_for()
  guest.get_by_role('link',name='Open customer booking',exact=False).click()
  guest.get_by_role('heading',name='Book a class').wait_for()
  # Independent manager publishes a different planned class with 1 seat.
  staff.goto(url+'review/start/?task=manager')
  staff.get_by_role('button',name='Manage bookings',exact=False).click()
  staff.get_by_role('status').get_by_text('Experience ready.',exact=False).wait_for()
  draft='2027-01-22-0930-chinese-pastry'
  staff.locator('#draft-class').select_option(draft);staff.locator('#draft-centre').select_option('demo-branch');staff.locator('#draft-capacity').fill('1')
  staff.get_by_role('button',name='Open test registration',exact=False).click()
  staff.get_by_role('status').get_by_text('Test class opened',exact=False).wait_for()
  guest.goto(url+'calendar/')
  guest.locator('#calendar-mode-note').get_by_text('Shared cloud test calendar',exact=False).wait_for()
  guest.locator('#course-search').fill('Chinese Pastry #3')
  card=guest.locator('.digital-session').filter(has_text='Chinese Pastry #3')
  card.get_by_text('1 test seat',exact=False).wait_for()
  guest.screenshot(path='/tmp/pth-brand-calendar-390.png',full_page=True,animations='disabled')
  card.get_by_role('link',name='Book test class',exact=False).click()
  assert 'class='+draft in guest.url
  assert '/classes/' in guest.url
  guest.get_by_role('dialog').get_by_role('heading',name='Chinese Pastry #3').wait_for()
  guest.get_by_role('dialog').get_by_role('button',name='Request booking',exact=False).click()
  guest.get_by_role('dialog').get_by_text('Pending confirmation',exact=False).wait_for()
  staff.locator('#refresh').click();staff.get_by_role('button',name='Confirm · 确认').click()
  guest.goto(url+'classes/?view=account');guest.get_by_role('dialog').get_by_text('Confirmed · 已确认',exact=True).wait_for()
  guest.goto(url+'calendar/')
  guest.locator('#calendar-mode-note').get_by_text('Shared cloud test calendar',exact=False).wait_for()
  guest.locator('#course-search').fill('Chinese Pastry #3');guest.locator('.digital-session').filter(has_text='Chinese Pastry #3').get_by_role('link',name='Join test waitlist',exact=False).wait_for()
  guest.goto(url+'preview/account/');guest.get_by_role('dialog').get_by_text('Confirmed · 已确认',exact=True).wait_for()
  guest.goto(url+'preview/certificates/');guest.get_by_text('No attendance records yet',exact=False).wait_for()
  guest.goto(url+'courses/pricing/');guest.get_by_role('link',name='Try simulated purchase',exact=False).click()
  guest.get_by_role('dialog').get_by_role('heading',name='Buy classes',exact=False).wait_for()
  assert '/classes/?view=packages' in guest.url
  assert not guest.locator('a[href*="/review/"]').count()
  guest.screenshot(path='/tmp/pth-brand-pricing-390.png',full_page=True,animations='disabled')
  assert not errors,errors
  assert not bad,bad
  browser.close()
 print('PASS: 35 Astro brand routes at mobile 390 and desktop 1440, all rendered images decode, private same-origin calendar→selected class→D1 booking→manager confirms→calendar waitlist and account; legacy demo routes redirect, no external links or errors.')
finally:
 proc.terminate();proc.wait(timeout=15)
