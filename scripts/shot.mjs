// Ad-hoc screenshot helper: node scripts/shot.mjs <boxId> <steps,csv> <theta> <phi> <radius> <outfile>
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const [boxId = 'musicbox', stepsCsv = '', theta = '0.4', phi = '1.15', radius = '2.6', out = 'verify/shot.png'] = process.argv.slice(2);
mkdirSync('verify', { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--autoplay-policy=no-user-gesture-required', '--window-size=1440,900'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
try {
  await page.goto('http://localhost:4173/');
  await page.evaluate(() => localStorage.clear());
  await page.click('#btn-begin');
  await page.waitForTimeout(1800);
  if (boxId !== 'shelf') {
    await page.evaluate((id) => window.__curio.enterBox(id), boxId);
    await page.waitForTimeout(2200);
    if (stepsCsv) {
      await page.evaluate((csv) => {
        const rt = window.__curio.runtime;
        for (const id of csv.split(',')) rt._doNode(rt.graph.node(id));
      }, stepsCsv);
    }
  }
  await page.evaluate(([t, p, r]) => {
    const rig = window.__curio.rig;
    rig.theta = t;
    rig.phi = p;
    rig.radius = r;
  }, [Number(theta), Number(phi), Number(radius)]);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: out });
  console.log('saved', out, 'errors:', errors);
} finally {
  await browser.close();
  server.kill();
}
