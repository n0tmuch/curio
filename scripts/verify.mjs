// Smoke verification: drives the built game in real Chrome, screenshots the
// Music Box mid-puzzle and the shelf, reports fps and console errors.
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

mkdirSync('verify', { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 1800));

const errors = [];
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--window-size=1440,900'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto('http://localhost:4173/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-begin');
  await page.waitForTimeout(2500); // shelf ease-in

  // ---- shelf screenshot
  await page.screenshot({ path: 'verify/shelf.png' });

  // ---- enter the music box and play it to mid-puzzle
  await page.evaluate(() => window.__curio.enterBox('musicbox'));
  await page.waitForTimeout(2300);
  await page.evaluate(() => {
    const rt = window.__curio.runtime;
    for (const id of ['side_panel', 'winding_key', 'winding_socket', 'lid_engraving', 'drum_pins', 'front_flap']) {
      rt._doNode(rt.graph.node(id));
    }
    const rig = window.__curio.rig;
    rig.theta = 0.18;
    rig.phi = 1.18;
    rig.radius = 2.2;
  });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: 'verify/musicbox-midpuzzle.png' });

  // ---- finish the box via graph to validate the full completion flow fires
  await page.evaluate(() => {
    const rt = window.__curio.runtime;
    for (const id of ['tumbler_dials', 'silver_crank', 'split_rose', 'ebony_grip', 'crank_assembly', 'final_winder']) {
      rt._doNode(rt.graph.node(id));
    }
  });
  await page.waitForTimeout(5500); // open animation + story card
  const storyVisible = await page.evaluate(() => !!document.querySelector('.card-wrap'));
  await page.screenshot({ path: 'verify/musicbox-opened.png' });

  // ---- fps after everything is live
  await page.waitForTimeout(2200);
  const fps = await page.evaluate(() => window.__curio.fps);

  // ---- alignment detector sanity in-browser
  const complete = await page.evaluate(() => window.__curio.runtime.graph.complete);

  console.log(JSON.stringify({ fps, storyVisible, complete, consoleErrors: errors }, null, 2));
  if (!complete) throw new Error('musicbox did not complete');
  if (errors.length) throw new Error('console errors found');
  if (fps < 55) console.warn(`fps below target: ${fps}`);
} finally {
  await browser.close();
  server.kill();
}
console.log('VERIFY OK');
