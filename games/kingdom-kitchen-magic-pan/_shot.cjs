// Exercise the public interaction targets instead of mutating private game state.
const path = require("node:path");
const assert = require("node:assert/strict");
process.env.MAGIC_KITCHEN_SCREENSHOTS ||= path.join(__dirname, "output", "shots");
const { launchBrowser, openKitchen, prepare, cook, stirAndServe } = require("./test-kitchen.cjs");

async function main() {
  const browser = await launchBrowser();
  try {
    const game = await openKitchen(browser, { width: 1024, height: 640 }, true);
    await game.state("menu");
    await game.shot("menu");
    const ready = await prepare(game, "corn");
    const mixing = await cook(game, ready);
    await game.shot("stir");
    await stirAndServe(game, mixing.interactiveTargets.pot);
    assert.deepEqual(game.errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});