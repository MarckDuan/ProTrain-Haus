import { writeFile } from 'node:fs/promises';

const targetUrl = process.argv[2] ?? 'http://127.0.0.1:4321/courses/';
const viewportWidth = Number(process.argv[3] ?? 360);
const viewportHeight = Number(process.argv[4] ?? 800);
const screenshotPath = process.argv[5] && process.argv[5] !== '-' ? process.argv[5] : undefined;
const debugPort = Number(process.argv[6] ?? 9222);
const pages = await fetch(`http://127.0.0.1:${debugPort}/json`).then((response) => response.json());
const page = pages.find((item) => item.type === 'page');

if (!page) {
  throw new Error(`No Edge debugging page found for ${targetUrl}`);
}

const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));

let commandId = 0;
const pending = new Map();
socket.addEventListener('message', (event) => {
  const payload = JSON.parse(event.data);
  if (payload.id && pending.has(payload.id)) {
    pending.get(payload.id)(payload);
    pending.delete(payload.id);
  }
});

function command(method, params = {}) {
  const id = ++commandId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => pending.set(id, resolve));
}

await command('Emulation.setDeviceMetricsOverride', {
  width: viewportWidth,
  height: viewportHeight,
  deviceScaleFactor: 1,
  mobile: viewportWidth < 768,
  screenWidth: viewportWidth,
  screenHeight: viewportHeight,
});
await command('Page.navigate', { url: targetUrl });
await new Promise((resolve) => setTimeout(resolve, 1200));

const expression = `JSON.stringify({
  innerWidth,
  outerWidth,
  devicePixelRatio,
  clientWidth: document.documentElement.clientWidth,
  scrollWidth: document.documentElement.scrollWidth,
  bodyScrollWidth: document.body.scrollWidth,
  keyElements: ['.wordmark', '.header-courses-link', '.courses-hero h1', '.training-categories', '.category-card', '.process-list', '.enquiry-section', '.whatsapp-button--floating', '.category-detail-hero h1', '.category-detail-hero__visual', '.focus-list', '.category-enquiry', '.site-footer'].map((selector) => {
    const element = document.querySelector(selector);
    if (!element) return { selector, missing: true };
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      selector,
      text: element.textContent.trim().slice(0, 60),
      display: style.display,
      color: style.color,
      opacity: style.opacity,
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }),
  overflow: [...document.querySelectorAll('*')]
    .filter((element) => element.getBoundingClientRect().right > innerWidth + 1)
    .slice(0, 20)
    .map((element) => ({
      tag: element.tagName,
      className: typeof element.className === 'string' ? element.className : '',
      left: Math.round(element.getBoundingClientRect().left),
      right: Math.round(element.getBoundingClientRect().right),
      width: Math.round(element.getBoundingClientRect().width),
    })),
})`;

const message = await command('Runtime.evaluate', { expression, returnByValue: true });

console.log(message.result.result.value);

if (screenshotPath) {
  const metrics = await command('Page.getLayoutMetrics');
  const captureHeight = Math.min(5000, Math.ceil(metrics.result.cssContentSize.height));
  const screenshot = await command('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: viewportWidth, height: captureHeight, scale: 1 },
  });
  await writeFile(screenshotPath, Buffer.from(screenshot.result.data, 'base64'));
  console.log(`Screenshot: ${screenshotPath}`);
}

socket.close();
