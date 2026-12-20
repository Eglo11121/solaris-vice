import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const base = process.env.SHOT_BASE ?? 'http://127.0.0.1:4173';
const outDir = process.env.SHOT_DIR ?? '/opt/cursor/artifacts';
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});

async function boot(viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, hasTouch: viewport.width < 900 });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto(base, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => window.__SOLARIS?.ready && window.__SOLARIS.frame > 12, null, { timeout: 60000 });
  return { page, errors };
}

const desktop = await boot({ width: 1280, height: 720 });
await desktop.page.click('#play');
await desktop.page.waitForTimeout(600);
await desktop.page.screenshot({ path: `${outDir}/desktop-drive.png` });
await desktop.page.keyboard.down('KeyW');
await desktop.page.waitForFunction(() => window.__SOLARIS.speed > 12, null, { timeout: 20000 });
const before = await desktop.page.evaluate(() => window.__SOLARIS.heading);
const speedBefore = await desktop.page.evaluate(() => window.__SOLARIS.speed);
await desktop.page.keyboard.down('ArrowRight');
await desktop.page.waitForFunction((start) => window.__SOLARIS.heading < start - 0.12, before, { timeout: 20000 });
await desktop.page.keyboard.up('ArrowRight');
await desktop.page.keyboard.up('KeyW');
const afterRight = await desktop.page.evaluate(() => window.__SOLARIS.heading);
console.log('desktop-turn', { before, afterRight, speedBefore });
await desktop.page.screenshot({ path: `${outDir}/desktop-right-turn.png` });
if (!(afterRight < before - 0.05)) {
  console.error('RIGHT_TURN_FAIL', { before, afterRight });
  process.exit(1);
}
await desktop.page.close();

const mobile = await boot({ width: 390, height: 844 });
await mobile.page.click('#play');
await mobile.page.waitForTimeout(500);
const left = mobile.page.locator('[data-hold="ArrowLeft"]');
const right = mobile.page.locator('[data-hold="ArrowRight"]');
if (!(await left.isVisible()) || !(await right.isVisible())) {
  console.error('TOUCH_BUTTONS_MISSING');
  process.exit(1);
}
await mobile.page.screenshot({ path: `${outDir}/mobile-portrait.png` });
await mobile.page.keyboard.down('KeyW');
await mobile.page.waitForFunction(() => window.__SOLARIS.speed > 8, null, { timeout: 40000 });
const mobileBefore = await mobile.page.evaluate(() => window.__SOLARIS.heading);
const box = await right.boundingBox();
if (!box) {
  console.error('RIGHT_BOX_MISSING');
  process.exit(1);
}
await mobile.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await mobile.page.mouse.down();
await mobile.page.waitForFunction((start) => window.__SOLARIS.heading < start - 0.1, mobileBefore, { timeout: 30000 });
await mobile.page.mouse.up();
await mobile.page.keyboard.up('KeyW');
const mobileAfter = await mobile.page.evaluate(() => window.__SOLARIS.heading);
console.log('mobile-turn', { mobileBefore, mobileAfter });
await mobile.page.screenshot({ path: `${outDir}/mobile-right-turn.png` });
if (!(mobileAfter < mobileBefore - 0.04)) {
  console.error('MOBILE_RIGHT_FAIL', { mobileBefore, mobileAfter });
  process.exit(1);
}

await mobile.page.setViewportSize({ width: 844, height: 390 });
await mobile.page.waitForTimeout(300);
await mobile.page.screenshot({ path: `${outDir}/mobile-landscape.png` });

const roadSample = await mobile.page.evaluate(() => {
  const canvas = document.querySelector('#view');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  return { w: canvas.width, h: canvas.height, gl: !!gl };
});

const errors = [...desktop.errors, ...mobile.errors];
await browser.close();
if (errors.length) {
  console.error('PAGE_ERRORS', errors);
  process.exit(1);
}
console.log('VERIFY_OK', { before, afterRight, mobileBefore, mobileAfter, roadSample });
