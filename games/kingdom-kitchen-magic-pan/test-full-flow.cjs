const assert = require("node:assert/strict");
const { launchBrowser, openKitchen, prepare, cook, stirAndServe } = require("./test-kitchen.cjs");

function counts(state) {
  return Object.fromEntries(state.collection.map(({ id, count }) => [id, count]));
}

async function main() {
  const browser = await launchBrowser();
  try {
    const game = await openKitchen(browser, { width: 1280, height: 720 }, false);
    const menu = await game.state("menu");
    const expected = counts(menu);
    assert.equal(expected.apple, 2);
    assert.equal(expected.banana, 1);
    assert.equal(expected.carrot, 4);
    await game.shot("menu");

    for (const recipe of ["corn", "apple", "banana", "strawberry", "orange", "carrot"]) {
      const ingredients = await prepare(game, recipe);
      const stir = await cook(game, ingredients);
      const reward = await stirAndServe(game, stir.interactiveTargets.pot);
      assert.equal(reward.recipe, recipe);
      expected[recipe] = (expected[recipe] || 0) + 1;
      assert.deepEqual(counts(reward), expected, "Serving must award exactly one matching sticker");
      await game.tap(reward.interactiveTargets.againButton);
      await game.state("menu");
      console.log(`${recipe}: prepared, cooked, served and collected`);
    }

    await game.page.reload();
    const restored = await game.state("menu");
    assert.deepEqual(counts(restored), expected);
    const sound = await game.page.evaluate(() => JSON.parse(localStorage.getItem("kingdomKitchenAudio")));
    assert.equal(sound.mute, true);
    assert.equal(sound.bgmMute, true);
    await game.tap(restored.interactiveTargets.stickerBookButton);
    const book = await game.state("book");
    await game.shot("book");
    await game.tap(book.interactiveTargets.backButton);
    await game.state("menu");
    assert.deepEqual(game.errors, []);
    console.log("Stickers and preferences survived reload.");
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
