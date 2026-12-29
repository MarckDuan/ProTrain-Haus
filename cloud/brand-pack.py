"""Generate delivery-only asset copies from the unchanged Astro dist for the Worker.

No originals are changed. Original PNG URLs may serve WebP with the correct MIME.
Only original brand/catalogue pages and CSS/images, never local demo scripts/pages.
"""
from pathlib import Path
from io import BytesIO
import base64, gzip, json, re, sys
from PIL import Image
root=Path(sys.argv[1]); out=Path(sys.argv[2]); cloud=Path(__file__).resolve().parent
assets={}
def add(url,raw,mime,compress=False):
 if url in assets: raise ValueError(f'duplicate {url}')
 if compress: raw=gzip.compress(raw,compresslevel=9,mtime=0)
 assets[url]=[mime,'gzip' if compress else 'raw',base64.b64encode(raw).decode()]
bar='<aside class="cloud-staging-bar" aria-label="Private test navigation"><div class="page-shell cloud-staging-inner"><a href="/">ProTrain Haus · 官网预览</a><span>Private test only · 非正式官网</span><a class="cloud-staging-cta" href="/classes/">Book a class · 预约课程</a></div></aside>'
for p in sorted(root.rglob('index.html')):
 path=p.relative_to(root).as_posix()
 if path.startswith('preview/'): continue
 route='/' if path=='index.html' else '/'+path.removesuffix('index.html')
 s=p.read_text()
 if 'href="https://' in s or 'href="http://' in s: raise ValueError(f'Unexpected external link in {path}; keep hosted test isolated')
 s=s.replace('</head>','<link rel="stylesheet" href="/brand/staging.css"></head>',1)
 s=s.replace('<body>','<body>'+bar,1)
 # Original local mock pages are never exposed. Keep customer and staff destinations separate.
 for old,destination in [('account','/classes/?view=account'),('certificates','/classes/?view=certificates'),('admin','/review/start/?task=manager')]:
  s=s.replace('/preview/'+old+'/',destination)
 if route=='/courses/pricing/':
  s=s.replace('<div class="pricing-enquiry">','<div class="pricing-enquiry"><p class="cloud-calendar-actions"><a class="digital-primary" href="/classes/?view=packages">Try simulated purchase · 模拟购买体验</a><a class="digital-secondary" href="/calendar/">View test calendar · 查看测试日历</a></p>',1)
 if route=='/calendar/':
  s=s.replace('Development preview · 2027计划排期，非正式预约；名额和付款尚未开放','Private test calendar · 正在读取隔离测试名额；不是正式预约')
  s=s.replace('Dates shown are from the 2027 planning calendar. Availability and fees will be confirmed before booking opens. 以上为年度计划日期，实际名额及收费以正式开放为准。','Dates are from the approved planning calendar. Only explicitly opened synthetic classes can be booked in this preview. 以上为计划日期；仅明确开放的测试课程可预约，不代表正式名额或收费。')
  s,n=re.subn(r'<script[^>]*src="/_astro/[^"]+\.js"[^>]*>\s*</script>','<script defer src="/brand/calendar.js"></script>',s)
  if n!=1:raise ValueError('Unexpected calendar script structure')
  # Remove the inactive local-demo modal; no alternative browser-mock workflow.
  s=re.sub(r'<dialog id="booking-dialog".*?</dialog>','',s,flags=re.S)
 add(route,s.encode(),'text/html; charset=utf-8',True)
for p in sorted((root/'_astro').glob('*.css')):
 add('/'+p.relative_to(root).as_posix(),p.read_bytes(),'text/css; charset=utf-8',True)
image_before=image_after=0
for p in sorted((root/'images').rglob('*')):
 if not p.is_file(): continue
 url='/'+p.relative_to(root).as_posix();raw=p.read_bytes();image_before+=len(raw)
 if p.suffix=='.svg':add(url,raw,'image/svg+xml',True);image_after+=len(raw);continue
 if p.suffix not in ('.png','.webp'):raise ValueError(f'Unexpected asset {p}')
 mime='image/png' if p.suffix=='.png' else 'image/webp'
 if 'brand' not in p.relative_to(root).parts:
  with Image.open(p) as original:
   im=original.convert('RGB')
   # Preserve entire composition/aspect ratio; a high quality test delivery copy.
   im.thumbnail((960,960),Image.Resampling.LANCZOS)
   b=BytesIO();im.save(b,'WEBP',quality=76,method=6)
   if len(b.getvalue())<len(raw):raw=b.getvalue();mime='image/webp'
 add(url,raw,mime);image_after+=len(raw)
for filename,url,mime in [('brand-staging.css','/brand/staging.css','text/css; charset=utf-8'),('brand-calendar.js','/brand/calendar.js','text/javascript; charset=utf-8')]:
 add(url,(cloud/filename).read_bytes(),mime,True)
out.parent.mkdir(parents=True,exist_ok=True)
out.write_text('export default '+json.dumps(assets,separators=(',',':'))+';\n')
print(f'Brand delivery: {sum(k.endswith("/") for k in assets)} Astro pages, {len(assets)} total routes/assets, image bytes {image_before} -> {image_after}')
