const assert = require("node:assert/strict");
const { launchBrowser, openKitchen, prepare, cook, stirAndServe } = require("./test-kitchen.cjs");

async function checkLayout(page) {
  const viewport = page.viewportSize();
  const box = await page.locator("canvas#game").boundingBox();
  assert.ok(box && Math.abs(box.x) <= 1 && Math.abs(box.y) <= 1, "Canvas is off-center");
  assert.ok(Math.abs(box.width - viewport.width) <= 1 && Math.abs(box.height - viewport.height) <= 1,
    `Canvas should fill ${JSON.stringify(viewport)}: ${JSON.stringify(box)}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1
    || document.documentElement.scrollHeight > innerHeight + 1);
  assert.equal(overflow, false);
}

async function checkInterruptedDrag(game, { pieces, pot }) {
  const [first, second] = pieces;
  await game.touch("touchStart", first);
  await game.touch("touchMove", pot);
  await game.touch("touchCancel");
  const canceled = await game.state("cook");
  assert.ok(canceled.interactiveTargets.pieces.every(p => !p.placed), "Cancellation committed a drop");

  // A resting finger on one ingredient must not transfer control to another finger.
  await game.touch("touchStart", first);
  await game.touch("touchStart", first, second);
  await game.touch("touchMove", first, pot);
  await game.touch("touchEnd");
  const result = await game.state("cook");
  assert.ok(result.interactiveTargets.pieces.every(p => !p.placed), "The second finger hijacked a drag");
}

async function checkDevice(browser, width, height) {
  const game = await openKitchen(browser, { width, height }, true);
  try {
    await game.state("menu");
    await checkLayout(game.page);
    await game.shot("menu");
    const ingredients = await prepare(game, "corn");
    await checkInterruptedDrag(game, ingredients.interactiveTargets);
    const stir = await cook(game, await game.state("cook"));
    const pot = stir.interactiveTargets.pot;
    await game.shot("stir");
    await game.drag(Array.from({ length: 9 }, (_, i) => ({
      x: pot.x + (i % 2 ? 0.18 : -0.18) * pot.rx,
      y: pot.y + 0.01 * pot.ry
    })));
    const afterWiggle = await game.state("stir");
    assert.ok(afterWiggle.progress.stir < 0.1, "A straight wiggle counted as stirring");
    const reward = await stirAndServe(game, pot, width > height ? -1 : 1);
    assert.equal(reward.collection.find(item => item.id === "corn").count, 1);
    await game.tap(reward.interactiveTargets.againButton);
    await game.state("menu");
    assert.deepEqual(game.errors, []);
    console.log(`${width}×${height}: touch controls, stirring and serving passed`);
  } finally {
    await game.page.close();
  }
}

async function main() {
  const browser = await launchBrowser();
  try {
    for (const [width, height] of [[390, 844], [844, 390], [820, 1180], [1180, 820]]) {
      await checkDevice(browser, width, height);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
