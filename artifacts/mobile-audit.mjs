import { mkdir, writeFile } from 'node:fs/promises';

const driver = 'http://127.0.0.1:4445';
const base = 'http://127.0.0.1:4323';
const routes = [
  ['/courses/', 'courses-390.png'],
  ['/courses/cooking/', 'cooking-390-full.png'],
  ['/courses/homecare/', 'home-care-390-full.png'],
  ['/courses/infantcare/', 'infant-care-390-full.png'],
  ['/courses/cooking/chinese-family-cooking/', 'cooking-chinese-family-390-full.png'],
  ['/courses/pricing/', 'pricing-390-full.png'],
];

async function request(path, method = 'GET', body) {
  const response = await fetch(`${driver}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  if (!response.ok || payload.value?.error) throw new Error(JSON.stringify(payload));
  return payload.value;
}

const session = await request('/session', 'POST', {
  capabilities: {
    alwaysMatch: {
      browserName: 'firefox',
      'moz:firefoxOptions': { args: ['-headless'] },
    },
  },
});
const sessionId = session.sessionId;
const endpoint = `/session/${sessionId}`;

async function execute(script, args = []) {
  return request(`${endpoint}/execute/sync`, 'POST', { script, args });
}

async function executeAsync(script, args = []) {
  return request(`${endpoint}/execute/async`, 'POST', { script, args });
}

async function loadMobileFrame(route, width) {
  await request(`${endpoint}/window/rect`, 'POST', { width: 500, height: 900, x: 0, y: 0 });
  await request(`${endpoint}/url`, 'POST', { url: `${base}/courses/` });
  await executeAsync(`
    const [url, width, done] = arguments;
    document.documentElement.style.background = '#fff';
    document.body.replaceChildren();
    document.body.style.margin = '0';
    const frame = document.createElement('iframe');
    frame.id = 'audit-frame';
    frame.src = url;
    frame.style.display = 'block';
    frame.style.width = width + 'px';
    frame.style.height = '900px';
    frame.style.border = '0';
    frame.onload = () => setTimeout(() => done(true), 350);
    document.body.append(frame);
  `, [`${base}${route}`, width]);
}

try {
  await mkdir('artifacts/mobile-review', { recursive: true });

  for (const width of [360, 390, 430]) {
    for (const [route] of routes) {
      await loadMobileFrame(route, width);
      const result = await execute(`
        const view = document.querySelector('#audit-frame').contentWindow;
        const doc = view.document;
        const overflow = [...doc.querySelectorAll('*')].filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.right > view.innerWidth + 1 || rect.left < -1;
        });
        return {
          innerWidth: view.innerWidth,
          clientWidth: doc.documentElement.clientWidth,
          scrollWidth: doc.documentElement.scrollWidth,
          overflowCount: overflow.length,
          brokenImages: [...doc.images].filter((image) => image.complete && image.naturalWidth === 0).length,
          whatsappLinks: doc.querySelectorAll('[data-whatsapp-link]').length,
          subcourseCards: doc.querySelectorAll('.subcourse-card').length,
        };
      `);
      console.log(JSON.stringify({ width, route, ...result }));
    }
  }

  await loadMobileFrame('/courses/cooking/chinese-family-cooking/', 390);
  const messages = await execute(`
    const doc = document.querySelector('#audit-frame').contentDocument;
    return [...doc.querySelectorAll('.subcourse-card[data-whatsapp-link]')].map((card) => {
      const expected = card.dataset.enquiryTopic;
      const actual = new URL(card.href).searchParams.get('text') || '';
      return { expected, containsTopic: actual.includes(expected), isSpecific: actual.includes("I'm interested in the") };
    });
  `);
  console.log(JSON.stringify({ subcourseMessageChecks: messages }));

  for (const [route, filename] of routes) {
    await loadMobileFrame(route, 390);
    const fullHeight = Math.min(5000, await execute(`
      const frame = document.querySelector('#audit-frame');
      const height = frame.contentDocument.documentElement.scrollHeight;
      frame.style.height = height + 'px';
      return height;
    `));
    await request(`${endpoint}/window/rect`, 'POST', { width: 500, height: fullHeight, x: 0, y: 0 });
    const element = await request(`${endpoint}/element`, 'POST', { using: 'css selector', value: '#audit-frame' });
    const elementId = element['element-6066-11e4-a52e-4f735466cecf'];
    const screenshot = await request(`${endpoint}/element/${elementId}/screenshot`);
    await writeFile(`artifacts/mobile-review/${filename}`, Buffer.from(screenshot, 'base64'));
  }
} finally {
  await request(endpoint, 'DELETE');
}
