import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const outDir = process.env.SHOT_DIR ?? '/opt/cursor/artifacts';
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--use-gl=angle',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
  ],
});

const shots = [
  ['title-desktop', `${base}/?shot=title`, 'title-desktop.png', 1280, 720],
  ['levels-desktop', `${base}/?shot=levels`, 'levels-desktop.png', 1280, 720],
  ['garage-desktop', `${base}/?shot=garage`, 'garage-desktop.png', 1280, 720],
  ['play-desktop', `${base}/?shot=play`, 'play-desktop.png', 1280, 720],
  ['title-mobile', `${base}/?shot=title`, 'title-mobile-landscape.png', 800, 360],
  ['play-mobile', `${base}/?shot=play`, 'play-mobile-landscape.png', 800, 360],
  ['levels-mobile', `${base}/?shot=levels`, 'levels-mobile-landscape.png', 800, 360],
  ['garage-mobile', `${base}/?shot=garage`, 'garage-mobile-landscape.png', 800, 360],
];

const failures = [];
for (const [name, url, file, width, height] of shots) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/WebSocket/.test(msg.text())) errors.push(`console: ${msg.text()}`);
  });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => {
    const api = window.__SOLARIS;
    return api && api.ready && api.frame > 20;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(700);
  const path = `${outDir}/${file}`;
  await page.screenshot({ path, type: 'png' });
  const state = await page.evaluate(() => window.__SOLARIS);
  console.log(name, JSON.stringify(state));
  if (errors.length) {
    failures.push({ name, errors });
    console.error(name, errors.join('\n'));
  }
  await page.close();
}

await browser.close();
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exit(1);
}
