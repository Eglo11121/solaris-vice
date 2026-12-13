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
  ['title', `${base}/?shot=title`, 'title.png'],
  ['sunset', `${base}/?shot=sunset`, 'sunset-driving.png'],
  ['night', `${base}/?shot=night`, 'night-chase.png'],
  ['inspector', `${base}/?shot=inspector`, 'ai-inspector.png'],
];

const failures = [];
for (const [name, url, file] of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => {
    const api = window.__SOLARIS;
    return api && api.ready && api.frame > 24;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const path = `${outDir}/${file}`;
  await page.screenshot({ path, type: 'png' });
  const state = await page.evaluate(() => window.__SOLARIS);
  console.log(name, JSON.stringify({ frame: state.frame, mode: state.mode, time: state.time, post: state.post, quality: state.quality, stars: state.stars, vehicle: state.vehicle }));
  if (errors.length) {
    failures.push({ name, errors });
    console.error(name, errors.join('\n'));
  }
  await page.close();
}

await browser.close();
if (failures.length) {
  console.error('CAPTURE_ERRORS');
  process.exit(1);
}
console.log('CAPTURE_OK');
