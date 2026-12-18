// Run with MAGIC_KITCHEN_TEST_URL set to the game's localhost or HTTPS entry.
const assert = require("node:assert/strict");
const {
  launchBrowser, openKitchen, prepare, cook, stirAndServe, serveMeal
} = require("./test-kitchen.cjs");

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function reloadOffline(game) {
  const response = await game.page.reload({ waitUntil: "load" });
  assert.ok(response?.ok() && response.fromServiceWorker(), "Game did not reload from the worker");
  assert.equal(await game.page.evaluate(() => navigator.onLine), false);
  return game.state("menu");
}

async function goOffline(game) {
  await game.state("menu");
  const { page } = game;
  assert.ok(await page.evaluate(() => "serviceWorker" in navigator),
    "Use a localhost or HTTPS URL with service worker support");
  // The portal can have its own worker. Wait for the kitchen's scope to take over.
  await page.waitForFunction(() => {
    const script = navigator.serviceWorker.controller?.scriptURL;
    return script && new URL(script).pathname === new URL("./sw.js", location.href).pathname;
  }, null, { timeout: 15000 });
  await page.context().setOffline(true);
  await reloadOffline(game);
  console.log("Offline game reopened under its own worker.");
}

async function rotateDuringDrag(game, start) {
  const piece = start.interactiveTargets.pieces[0];
  await game.touch("touchStart", piece);
  await game.touch("touchMove", { x: piece.x + 38, y: piece.y - 35 });
  await game.page.setViewportSize(landscape);
  await game.page.waitForFunction(() => {
    const { pot } = JSON.parse(window.render_game_to_text()).interactiveTargets;
    return innerWidth > innerHeight && pot.x > innerWidth / 2;
  });
  await game.touch("touchEnd");
  const rotated = await game.state("cook");
  assert.ok(rotated.interactiveTargets.pieces.every(p => !p.placed));
  assert.equal(rotated.selected, false);
  assert.equal(rotated.step, start.step);
  assert.equal(rotated.soup.pieces.length, 0);
  await game.shot("rotated");
  console.log("Mid-drag rotation preserved progress and cancelled the grab.");
  return rotated;
}

async function checkDrops(game, { pieces, pot }) {
  const item = pieces[0];
  const leftOfCenter = distance => ({ x: pot.x - distance * pot.rx, y: pot.y });
  await game.drag([item, leftOfCenter(1.76)]);
  const missed = await game.state("cook");
  assert.deepEqual(missed.interactiveTargets.pieces, pieces, "Miss should return the item to its board");
  assert.equal(missed.soup.pieces.length, 0);
  assert.equal(missed.selected, false);

  await game.drag([item, leftOfCenter(1.08)]);
  const landed = await game.state("cook", item.id);
  const placed = landed.interactiveTargets.pieces.filter(p => p.placed);
  assert.deepEqual(placed.map(p => p.id), [item.id]);
  assert.ok(landed.soup.pieces.length > 0);
  assert.ok(landed.soup.pieces.every(p => Math.hypot(p.x, p.y) <= 1 && p.x < 0),
    "Food must land inside the left rim");
  console.log("Wide miss returned home, near-rim drop entered on the correct side.");
  return landed;
}

async function checkCorn(game) {
  const start = await prepare(game, "corn");
  const rotated = await rotateDuringDrag(game, start);
  const landed = await checkDrops(game, rotated.interactiveTargets);
  const stir = await cook(game, landed);
  for (let i = 1; i <= 3; i++) {
    await game.tap(stir.interactiveTargets.assistButton);
    if (i < 3) {
      const { progress } = await game.state("stir");
      assert.ok(Math.abs(progress.stir - i / 3) < 0.01);
    }
  }
  const reward = await serveMeal(game);
  assert.equal(reward.collection.find(r => r.id === "corn").count, 1);
  await game.tap(reward.interactiveTargets.againButton);
  await game.state("menu");
  const restored = await reloadOffline(game);
  assert.equal(restored.collection.find(r => r.id === "corn").count, 1);
  console.log("Offline corn course completed with assist and sticker retained on reload.");
}

function upwardStroke({ x, y, ry }) {
  return Array.from({ length: 9 }, (_, i) => ({ x, y: y + (0.6 - i / 8) * ry }));
}

async function prepareStrawberry(game) {
  await game.page.setViewportSize(portrait);
  await game.page.waitForFunction(() => innerWidth < innerHeight
    && document.querySelector("#game").getBoundingClientRect().width === innerWidth);
  const menu = await game.state("menu");
  await game.tap(menu.interactiveTargets.recipeButtons.find(r => r.id === "strawberry"));
  const order = await game.state("order");
  await game.tap(order.interactiveTargets.orderButton);
  const wash = await game.state("wash");
  for (let i = 0; i < 4; i++) await game.tap(wash.interactiveTargets.food);
  const prep = await game.state("prep");
  assert.equal(prep.ingredient, "strawberry");
  await game.shot("strawberry-prep");
  await game.drag(upwardStroke(prep.interactiveTargets.food).reverse());
  const wrongWay = await game.state("prep");
  assert.equal(wrongWay.step, prep.step);
  assert.equal(wrongWay.progress.prep, 0);

  await game.drag(upwardStroke(prep.interactiveTargets.food));
  let current = await game.state("prep");
  assert.ok(current.progress.prep > 0 || current.step > prep.step, "Upward stroke ignored");
  for (let i = 0; i < 8 && current.mode === "prep"; i++) {
    await game.drag(upwardStroke(current.interactiveTargets.food));
    current = await game.state();
  }
  assert.equal(current.mode, "cook");
  console.log("Strawberry stem rejected downward movement and accepted upward movement.");
  return current;
}

async function checkStrawberry(game) {
  const ingredients = await prepareStrawberry(game);
  const stir = await cook(game, ingredients);
  const pot = stir.interactiveTargets.pot;
  const arc = Array.from({ length: 13 }, (_, i) => ({
    x: pot.x + 0.7 * pot.rx * Math.cos(i * Math.PI / 24),
    y: pot.y + 0.7 * pot.ry * Math.sin(i * Math.PI / 24)
  }));
  await game.drag(arc);
  const forward = await game.state("stir");
  assert.ok(forward.soup.velocity > 0);
  await game.page.waitForFunction(velocity =>
    JSON.parse(window.render_game_to_text()).soup.velocity < 0.8 * velocity,
    forward.soup.velocity, { timeout: 3000 });
  await game.drag(arc.reverse());
  const back = await game.state("stir");
  assert.ok(back.soup.velocity < 0);
  assert.ok(back.soup.pieces.every(p => Math.hypot(p.x, p.y) <= 1));
  const reward = await stirAndServe(game, pot, -1);
  assert.equal(reward.collection.find(r => r.id === "strawberry").count, 1);
  console.log("Offline strawberry course completed with directional stirring and inertia.");
}

async function main() {
  const browser = await launchBrowser();
  try {
    const session = await openKitchen(browser, portrait, true);
    const game = { ...session, shot: name => session.shot(`edge-${name}`) };
    await goOffline(game);
    await checkCorn(game);
    await checkStrawberry(game);
    assert.deepEqual(game.errors, []);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
