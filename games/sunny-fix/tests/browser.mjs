// Run against the built Pages preview, with Playwright and Chromium available.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const portal = process.argv[2] || 'http://127.0.0.1:4286/magic-game-world/';
const game = new URL('games/sunny-fix/', portal).href;
const browser = await chromium.launch();
const errors = [];
const windowTools = ['tongs', 'sweep', 'duster', 'spray', 'scrape', 'brush', 'knock', 'vacuum', 'glass', 'paint'];

function checkTool(s) {
  const label = s.object + ' step ' + s.step + ' (' + s.tool + ')';
  assert.equal(s.mode, 'work', label);
  const pose = s.toolPose;
  assert(pose?.visible, label + ' missing tool');
  assert(pose.x >= 0 && pose.x < 480 && pose.y >= 0 && pose.y < 854, label + ' tool outside canvas');
  if (s.object === 'window') assert.equal(s.tool, windowTools[s.step - 1], label);
}

async function exercise(touch) {
  const context = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: touch, hasTouch: touch,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const state = (ms = 0) => page.evaluate(delta => {
    if (delta) window.advanceTime(delta);
    return JSON.parse(window.render_game_to_text());
  }, ms);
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
  async function drag(a, b, held) {
    if (!touch) {
      await page.mouse.move(...at(a));
      await page.mouse.down();
      await page.mouse.move(...at(b), { steps: 8 });
      if (held) await held();
      await page.mouse.up();
      return;
    }
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    for (let i = 0; i <= 6; i++) {
      const [x, y] = at({ x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 });
      await send(i ? 'touchMove' : 'touchStart', [{ x, y }]);
    }
    if (held) await held();
    await send('touchEnd', []);
  }

  async function checkIdleTool() {
    const first = await state();
    checkTool(first);
    assert.equal(first.progress, 0);
    // Observe real idle time before accelerating the later hint animation.
    for (let i = 0; i < 10; i++) {
      await page.waitForTimeout(310);
      const idle = await state();
      checkTool(idle);
      assert.equal(idle.step, 1);
      assert.equal(idle.progress, 0);
    }
    if (!touch) {
      await page.mouse.move(...at({ x: 125, y: 254 }));
      const left = await state(300);
      await page.mouse.move(...at({ x: 355, y: 254 }));
      const right = await state(300);
      assert(right.toolPose.x > left.toolPose.x + 50, 'tool should follow hover');
    }
    const demo = await state(3800);
    checkTool(demo);
    assert.equal(demo.step, 1);
    assert.equal(demo.progress, 0, 'hover or a hint performed work');
    await tap(demo.targets[0]);
    const released = await state(900);
    checkTool(released);
    assert.equal(released.step, 1);
    assert(released.progress > 0 && released.progress < 1);
    const afterHint = await state(6000);
    checkTool(afterHint);
    assert.equal(afterHint.step, 1);
    assert.equal(afterHint.progress, released.progress, 'idle tool advanced progress');
  }

  async function advanceStep(step) {
    let current = await state(700);
    assert.equal(current.step, step, current.object);
    const isWindow = current.object === 'window';
    assert.equal(current.totalSteps, isWindow ? windowTools.length : 5);
    checkTool(current);
    const label = current.object + ' step ' + step + ' (' + current.tool + ')';
    const inStep = () => current.mode === 'work' && current.step === step && !current.transition;
    if (isWindow && step === 10) {
      assert.equal(current.color, null);
      await button('#styles button:nth-child(2)');
      current = await state(1300);
      checkTool(current);
      assert.equal(current.color, 1);
      assert.equal(current.progress, 0, 'choosing paint must not paint automatically');
      const start = current.targets[0];
      await drag(start, { x: start.x < 240 ? 420 : 60, y: start.y });
      current = await state(300);
      assert(current.progress > 0, 'dragging paint should leave a stroke');
    } else if (isWindow ? step === 5 : step === 2) {
      for (let y = 220; y <= 560 && inStep(); y += 68) {
        await drag({ x: 64, y }, { x: 416, y });
        current = await state();
      }
      assert(!inStep() || current.progress > 0, label + ' wiping did nothing');
    } else if (isWindow ? step === 9 : step === 4) {
      const source = () => isWindow ? current.toolPose : current.tray ?? current.toolPose;
      await drag(source(), { x: 243, y: 692 });
      current = await state(800);
      checkTool(current);
      assert.equal(current.progress, 0, label + ' invalid drop counted');
      await drag(source(), current.targets[0], isWindow ? async () => {
        const held = await state();
        checkTool(held);
        assert(held.toolPose.active, 'glass should follow the pointer while held');
        assert.equal(held.progress, 0, 'glass must wait for release');
      } : undefined);
      current = await state(800);
      assert(!inStep() || current.progress > 0, label + ' valid drop missed');
      if (isWindow) {
        checkTool(current);
        assert.equal(current.step, 9);
        assert.equal(current.targets.length, 3, 'one drop should fill exactly one pane');
      }
    }
    // Tap the remaining dirt, debris or parts using their current on-screen positions.
    for (let n = 0; n < 60 && inStep(); n++) {
      checkTool(current);
      assert(current.targets.length, label + ' missing actionable target');
      await tap(current.targets[0]);
      current = await state(450);
    }
    const next = await state(1400);
    if (isWindow && step === 10) assert.equal(next.mode, 'result', label);
    else assert.equal(next.step, step + 1, label + ' failed to advance');
  }

  await button('#help');
  assert.equal((await state()).help, true);
  await button('#tutorial button');
  await button('#sound');
  await button('[data-item="window"]');
  await checkIdleTool();
  await advanceStep(1);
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
      if (item.id === 'window') {
        for (let step = 2; step <= windowTools.length; step++) {
          if (step === 7) {
            // A checkpoint beyond the old five-step range must also survive a reload.
            await page.reload();
            await page.waitForSelector('#room:visible');
            await button('[data-item="window"]');
          }
          await advanceStep(step);
        }
      } else {
        for (let step = 1; step <= 4; step++) await advanceStep(step);
        await button('#styles button:nth-child(' + ((stars + 1) % 3 + 1) + ')');
      }
      await page.waitForSelector('#result:visible');
      assert.equal((await state()).stars, ++stars);
      assert.equal((await state()).restored.window, 1);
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
  await tap((await state(700)).targets[0]);
  assert((await state(900)).progress > 0);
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
