// Verify local rubbing and the intermediate pose BEFORE any transition to a new asset.
const assert = require('node:assert/strict');
const { launchBrowser, openKitchen } = require('./test-kitchen.cjs');

async function start(game, id) {
  const menu = await game.state('menu');
  await game.tap(menu.interactiveTargets.recipeButtons.find(r => r.id === id));
  const order = await game.state('order');
  await game.tap(order.interactiveTargets.orderButton);
  const wash = await game.state('wash');
  return wash.interactiveTargets.food;
}

// Sample the actual food, not only the progress counter. A rotated leaf
// floating above the cob must not count as a fully wrapped ear.
async function cornCoverage(page) {
  return page.evaluate(() => {
    const { x, y, rx } = JSON.parse(render_game_to_text()).interactiveTargets.food;
    const canvas = document.querySelector('#game');
    const s = canvas.width / innerWidth;
    const pixels = canvas.getContext('2d').getImageData(
      (x - .46 * rx) * s, (y - .14 * rx) * s, .92 * rx * s, .42 * rx * s
    ).data;
    let green = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 1] > pixels[i] + 12 && pixels[i + 1] > pixels[i + 2] * 1.3) green++;
    }
    return green * 4 / pixels.length;
  });
}

async function checkCorn(game) {
  const { page, touch, state, tap, drag } = game;
  const food = await start(game, 'corn');
  for (let i = 0; i < 4; i++) await tap(food);
  const first = await state('prep');
  const { x, y, rx, ry } = first.interactiveTargets.food;
  const from = { x: x - rx * .41, y: y - ry * .4 };
  const advance = ms => page.evaluate(ms => advanceTime(ms), ms);
  const coverage = [await cornCoverage(page)];
  assert(coverage[0] > .85, 'The central part of the ear must be inside the husk');
  for (let part = 0; part < 2; part++) {
    for (let i = 0; i < 3; i++) {
      const prep = await state('prep');
      assert.equal(prep.step, first.step + part);
      assert.equal(prep.prepState.steps, i);
      await touch('touchStart', from);
      await touch('touchMove', { x: from.x, y: y + ry * .06 });
      await advance(200);
      const held = (await state('prep')).prepState;
      assert(held.shown > i + .32 && held.shown < i + .78);
      await game.shot(`corn-${part}-hold-${i}`);
      await touch('touchCancel');
      await advance(600);
      assert.equal((await state('prep')).prepState.shown, i);
      if (!part) assert(Math.abs(await cornCoverage(page) - coverage[i]) < .025);
      await drag([from, { x, y }, { x, y: y + ry * .62 }]);
      await advance(i === 2 ? 1120 : 650);
      if (!part) coverage.push(await cornCoverage(page));
    }
  }
  assert(coverage[1] < coverage[0] - .05 && coverage[2] < coverage[1] - .05);
  assert(coverage[3] < .02);
  await state('cook');
  console.log('Corn peel, shelling and touch cancel passed. Green fractions', coverage);
}

async function main() {
  const browser = await launchBrowser();
  try {
    const game = await openKitchen(browser, { width: 390, height: 844 }, true);
    const { page, tap, drag, state, touch } = game;
    const menu = await state('menu');
    await tap(menu.interactiveTargets.voiceButton);
    const settings = await page.evaluate(() => JSON.parse(localStorage.getItem('kingdomKitchenAudio')));
    assert.equal(settings.voiceMute, false);
    assert.equal(settings.mute, true);
    assert.equal(settings.bgmMute, true);
    await tap(menu.interactiveTargets.voiceButton);

    const fruit = await start(game, 'apple');
    const strokes = Array.from({ length: 11 }, (_, i) => ({
      x: fruit.x - .42 * fruit.rx, y: fruit.y + (i % 2 ? .27 : -.27) * fruit.ry
    }));
    await drag(strokes);
    const first = await state('wash');
    assert(first.progress.wash > .04 && first.progress.wash < .94);
    await drag(strokes);
    const second = await state('wash');
    assert(second.progress.wash >= first.progress.wash && second.progress.wash < .99);
    await game.shot('partial-wash');

    for (const id of ['apple', 'banana']) {
      const target = id === 'apple' ? fruit : await start(game, id);
      for (let i = 0; i < 4; i++) {
        const current = await state();
        if (current.mode !== 'wash') break;
        await tap(target);
      }
      const prep = await state('prep');
      const { x, y, ry } = prep.interactiveTargets.food;
      const from = {x, y: y - ry * .44};
      await touch('touchStart', from);
      await touch('touchMove', {x, y: y + ry * .04});
      await page.evaluate(() => advanceTime(250));
      const held = await state('prep');
      assert(held.prepState.shown > .12 && held.prepState.shown < .94);
      assert.equal(held.prepState.steps, 0);
      await game.shot(id + '-mid-gesture');
      await touch('touchCancel');
      await page.evaluate(() => advanceTime(600));
      assert.equal((await state('prep')).prepState.shown, 0);
      await drag([from, {x, y}, {x, y: y + ry * .61}]);
      const cut = await state('prep');
      assert.equal(cut.prepState.steps, 1);
      assert.equal(cut.step, prep.step);
      await tap(cut.interactiveTargets.backButton);
      console.log(id, 'partial gesture, cancel and committed action passed');
    }
    await checkCorn(game);
    await page.reload();
    await state('menu');
    const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('kingdomKitchenAudio')));
    assert.equal(prefs.voiceMute, true);
    assert.deepEqual(game.errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
