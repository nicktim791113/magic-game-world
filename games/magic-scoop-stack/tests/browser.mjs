// 需可由 Node.js 載入的 Playwright 與 Chromium。先啟動根目錄的 Pages 子路徑預覽。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const portal = 'http://127.0.0.1:4278/magic-game-world/';
const game = new URL('games/magic-scoop-stack/', portal).href;
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  // 固定時鐘，不改變物理步長、放球動作、得分或座標。
  await page.addInitScript(url => {
    if (location.href === url) window.requestAnimationFrame = () => 0;
  }, game);
  const tick = ms => page.evaluate(dt => {
    window.advanceTime(dt);
    return JSON.parse(window.render_game_to_text());
  }, ms);
  const click = id => page.evaluate(key => document.getElementById(key).click(), id);

  await page.goto(portal);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.locator('a[href*="magic-scoop-stack"]').click();
  await page.waitForURL(game);
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/magic-scoop-stack/sw.js'),
    null, { polling: 100, timeout: 15000 });
  await page.evaluate(() => localStorage.setItem('mss_highscore', '312'));
  await context.setOffline(true);
  await page.reload({ waitUntil: 'load' });
  assert.equal((await tick(0)).high, 312);
  await click('sound');
  await page.keyboard.press('Enter');
  await page.keyboard.press('p');
  const paused = await tick(0);
  assert.equal(paused.mode, 'paused');
  assert.deepEqual(await tick(1000), paused);
  await page.keyboard.press('p');

  for (let layer = 1; layer <= 1000; layer++) {
    const aim = await page.evaluate(() => {
      const read = () => JSON.parse(window.render_game_to_text());
      let s = read();
      // 靠近中央前略過不可能命中的影格，進入落點附近後逐格判斷。
      for (let i = 0; i < 180 && Math.abs(s.landingX - 210) > 3.3; i++) {
        const frames = Math.max(1, Math.floor((Math.abs(s.landingX - 210) - 3.3) / 7));
        window.advanceTime(frames * 1000 / 60);
        s = read();
      }
      return s;
    });
    assert.ok(aim.armed && Math.abs(aim.landingX - 210) <= 3.3);
    await page.keyboard.press('Space');
    let s = await tick(840);
    if (s.mode !== 'playing') s = await tick(200);
    assert.equal(s.layers, layer);
    assert.equal(s.score, layer + 2 * s.perfects);
    assert.equal(s.mode, 'playing');
    assert.ok(s.supportMargin >= 0 && s.visible.length > 0);
  }

  const held = await tick(60000);
  assert.equal(held.layers, 1000);
  assert.equal(held.mode, 'playing');
  for (let i = 0; i < 120 && Math.abs((await tick(1000 / 30)).landingX - 210) <= 100; i++) {}
  await page.touchscreen.tap(195, 375);
  const final = await tick(4000);
  assert.equal(final.mode, 'over');
  assert.equal(final.reason, 'miss');
  assert.equal(final.score, held.score);
  await click('view-tower');
  const top = await tick(0);
  assert.equal(top.visible[0].layer, 977);
  assert.equal(top.visible.at(-1).layer, 1000);
  await page.evaluate(() => document.getElementById('tower-scroll').focus());
  await page.keyboard.press('Home');
  assert.equal((await tick(0)).visible[0].layer, 1);
  await click('back-results');
  await page.keyboard.press('Enter');
  const restarted = await tick(100);
  assert.equal(restarted.layers, 0);
  assert.equal(restarted.mode, 'playing');
  await page.reload({ waitUntil: 'load' });
  const saved = await tick(0);
  assert.equal(saved.high, held.score);
  assert.equal(saved.bestLayers, 1000);
  await page.evaluate(() => document.querySelector('[data-world-home]').click());
  await page.waitForURL(portal);
  assert.deepEqual(errors, []);
  console.log('離線放球、靜置 60 秒、結算回看、重玩、存檔與返回通過', held.layers, '層', held.score, '分');
} finally {
  await browser.close();
}
