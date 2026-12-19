// Run against the built Pages preview, with Playwright and Chromium available.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const portal = process.argv[2] || 'http://127.0.0.1:4286/magic-game-world/';
const game = new URL('games/sunny-fix/', portal).href;
const browser = await chromium.launch();
const errors = [];

async function exercise(touch) {
  const context = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: touch, hasTouch: touch,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const button = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
  await page.goto(portal);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await button('a[href*="games/sunny-fix/"]');
  await page.waitForURL(game);
  await page.waitForSelector('#room:visible');
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/sunny-fix/sw.js'));
  const box = await page.locator('canvas').boundingBox();
  const at = p => [box.x + p.x * box.width / 480, box.y + p.y * box.height / 854];
  const tap = point => touch ? page.touchscreen.tap(...at(point)) : page.mouse.click(...at(point));
  const cdp = touch && await context.newCDPSession(page);
  async function drag(a, b) {
    if (!touch) {
      await page.mouse.move(...at(a));
      await page.mouse.down();
      await page.mouse.move(...at(b), { steps: 8 });
      await page.mouse.up();
      return;
    }
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    for (let i = 0; i <= 6; i++) {
      const [x, y] = at({ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 });
      await send(i ? 'touchMove' : 'touchStart', [{ x, y }]);
    }
    await send('touchEnd', []);
  }
  async function advanceStep() {
    const first = await state();
    const step = first.step;
    assert(step > 0 && step < 5);
    let current = first;
    const washing = ['scrape', 'sponge'].includes(first.tool) ||
      (first.tool === 'brush' && first.object !== 'window');
    if (washing) {
      for (let y = 220; y <= 560 && current.step === step && !current.transition; y += 68) {
        await drag({ x: 64, y }, { x: 416, y });
        current = await state();
      }
    } else if (step === 4) {
      await drag(first.tray, { x: 243, y: 692 });
      assert.equal((await state()).progress, 0);
      await drag(first.tray, first.targets[0]);
      current = await state();
      assert(current.transition || current.progress > 0 || current.step !== step);
    }
    // Tap the remaining dirt, debris or parts using their current on-screen positions.
    for (let n = 0; n < 30 && current.step === step && !current.transition; n++) {
      await tap(current.targets[0]);
      current = await state();
    }
    await page.waitForFunction(n => JSON.parse(window.render_game_to_text()).step === n, step + 1);
  }

  await button('#help');
  assert.equal((await state()).help, true);
  await button('#tutorial button');
  await button('#sound');
  await button('[data-item="window"]');
  await advanceStep();
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('#room:visible');
  assert.equal((await state()).sound, false);
  await button('#sound');
  const rooms = touch ? 3 : 1;
  let stars = 0;
  for (let r = 0; r < rooms; r++) {
    await button('#rooms button:nth-child(' + (r + 1) + ')');
    const objects = (await state()).objects;
    assert.equal(objects.length, 4);
    for (const item of touch ? objects : objects.slice(0, 1)) {
      await button('[data-item="' + item.id + '"]');
      assert.equal((await state()).step, item.id === 'window' ? 2 : 1);
      while ((await state()).step < 5) await advanceStep();
      await button('#styles button:nth-child(' + ((stars + 1) % 3 + 1) + ')');
      await page.waitForSelector('#result:visible');
      assert.equal((await state()).stars, ++stars);
      await button('#compare');
      assert.equal((await state()).before, true);
      await button('#compare');
      await button('#return');
      assert.equal((await state()).mode, 'room');
    }
  }
  await page.reload();
  await page.waitForSelector('#room:visible');
  assert.equal((await state()).stars, touch ? 12 : 1);
  await button('#rooms button:first-child');
  await button('[data-item="window"]');
  await button('#replay');
  assert.equal((await state()).step, 1);
  await tap((await state()).targets[0]);
  assert((await state()).progress > 0);
  await button('#restart');
  assert.equal((await state()).progress, 0);
  await button('#back');
  assert.equal((await state()).stars, stars);
  await button('#exit');
  await page.waitForURL(portal);
  await page.waitForSelector('a[href*="games/sunny-fix/"]');
  assert.deepEqual(errors, []);
  console.log(touch ? '觸控 12 關通過' : '滑鼠窗戶關通過', '／離線存檔、重玩與回到入口通過');
  await context.close();
}

try {
  await exercise(false);
  await exercise(true);
} finally {
  await browser.close();
}
