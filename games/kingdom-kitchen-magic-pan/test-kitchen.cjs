const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");

const url = process.env.MAGIC_KITCHEN_TEST_URL || "http://127.0.0.1:5173/index.html";

async function launchBrowser() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!error.message.includes("Executable doesn't exist")) throw error;
    return chromium.launch({ channel: "chrome" });
  }
}

async function openKitchen(browser, viewport, hasTouch) {
  const page = await browser.newPage({
    viewport, hasTouch, isMobile: hasTouch, deviceScaleFactor: hasTouch ? 2 : 1
  });
  const errors = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem("kingdomKitchenStickers")) {
      localStorage.setItem("kingdomKitchenStickers", JSON.stringify({
        apple: 2, banana: true, carrot: { count: 4 }
      }));
      localStorage.setItem("kingdomKitchenAudio", JSON.stringify({ mute: true, bgmMute: true }));
    }
  });
  await page.goto(url);

  // The canvas now fills the viewport. All interaction targets are CSS pixels,
  // including on high-DPI portrait displays. Never rotate the input in tests.
  const session = hasTouch ? await page.context().newCDPSession(page) : null;
  async function touch(type, ...points) {
    const touchPoints = points.map(({ x, y }, id) => ({ x, y, id }));
    await session.send("Input.dispatchTouchEvent", { type, touchPoints });
  }
  async function tap({ x, y, w = 0, h = 0 }) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const { width, height } = page.viewportSize();
    assert.ok(cx > 0 && cx < width && cy > 0 && cy < height,
      `Inactive target at ${cx},${cy} on ${width}×${height}`);
    if (hasTouch) await page.touchscreen.tap(cx, cy);
    else await page.mouse.click(cx, cy);
  }
  async function drag([start, ...points]) {
    if (hasTouch) {
      await touch("touchStart", start);
      for (const point of points) await touch("touchMove", point);
      await touch("touchEnd");
    } else {
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (const point of points) await page.mouse.move(point.x, point.y);
      await page.mouse.up();
    }
  }
  async function state(mode = null, droppedId = null) {
    const result = await page.waitForFunction(({ mode, droppedId }) => {
      if (!window.render_game_to_text) return false;
      const current = JSON.parse(window.render_game_to_text());
      if (!current.ready || current.pending || (mode && mode !== current.mode)) return false;
      if (droppedId !== null && current.mode === "cook"
        && current.interactiveTargets.pieces.some(piece => piece.id === droppedId && !piece.placed)) return false;
      return current;
    }, { mode, droppedId }, { timeout: 6000 });
    const value = await result.jsonValue();
    await result.dispose();
    return value;
  }
  async function shot(name) {
    const directory = process.env.MAGIC_KITCHEN_SCREENSHOTS;
    if (!directory) return;
    const { width, height } = page.viewportSize();
    const filename = `${width}x${height}-${name}.png`;
    await page.screenshot({ path: path.join(directory, filename), scale: "css" });
  }
  return { page, errors, tap, touch, drag, state, shot, hasTouch };
}

function line(from, to, segments = 8) {
  return Array.from({ length: segments + 1 }, (_, i) => ({
    x: from.x + (to.x - from.x) * i / segments,
    y: from.y + (to.y - from.y) * i / segments
  }));
}

async function prepare(game, recipe) {
  const menu = await game.state("menu");
  const button = menu.interactiveTargets.recipeButtons.find(b => b.id === recipe);
  assert.ok(button, `Missing recipe ${recipe}`);
  await game.tap(button);
  const order = await game.state("order");
  assert.equal(order.recipe, recipe);
  await game.tap(order.interactiveTargets.orderButton);
  let current = await game.state("wash");
  await game.shot(`${recipe}-wash`);
  for (let i = 0; i < 60 && ["wash", "prep"].includes(current.mode); i++) {
    const food = current.interactiveTargets.food;
    const { x, y, rx, ry } = food;
    if (!game.hasTouch) {
      await game.tap(food);
    } else if (current.mode === "wash") {
      await game.drag(Array.from({ length: 12 }, (_, j) => ({
        x: x + (j % 2 ? 0.35 : -0.35) * rx,
        y: y + ((j % 3) - 1) * 0.22 * ry
      })));
    } else {
      const stroke = line({ x, y: y - 0.4 * ry }, { x, y: y + 0.6 * ry });
      await game.drag(current.ingredient === "strawberry" ? stroke.reverse() : stroke);
    }
    current = await game.state();
  }
  assert.equal(current.mode, "cook", `${recipe} stuck at ${current.mode}: ${JSON.stringify(current.progress)}`);
  assert.equal(current.interactiveTargets.pieces.length, 3);
  assert.ok(current.interactiveTargets.pieces.every(p => !p.placed));
  return current;
}

async function cook(game, current) {
  const pieces = current.interactiveTargets.pieces;
  await game.shot(`${current.recipe}-cook`);
  for (const piece of pieces.filter(p => !p.placed)) {
    const { pot } = current.interactiveTargets;
    if (game.hasTouch) {
      // Pick the leftmost portion off-center, toward the next one.
      const start = piece === pieces[0] ? { x: piece.x + 0.65 * piece.r, y: piece.y } : piece;
      await game.drag(line(start, pot));
    } else {
      await game.tap(piece);
      await game.tap(pot);
    }
    current = await game.state(null, piece.id);
    assert.ok(current.soup.pieces.some(p => p.kind === piece.kind), "Missing food in the vessel");
  }
  const pour = await game.state("pour");
  assert.ok(pour.soup.pieces.every(p => Math.hypot(p.x, p.y) <= 1), "Food escaped the vessel");
  await game.drag(line(pour.interactiveTargets.source, pour.interactiveTargets.target));
  return game.state("stir");
}

async function stirAndServe(game, pot, direction = 1) {
  const points = Array.from({ length: 65 }, (_, i) => {
    const angle = direction * i * Math.PI / 16;
    return {
      x: pot.x + 0.7 * pot.rx * Math.cos(angle),
      y: pot.y + 0.7 * pot.ry * Math.sin(angle)
    };
  });
  await game.drag(points);
  return serveMeal(game);
}

async function serveMeal(game) {
  for (const mode of ["ladle", "serve"]) {
    const current = await game.state(mode);
    await game.shot(`${current.recipe}-${mode}`);
    await game.drag(line(current.interactiveTargets.source, current.interactiveTargets.target));
  }
  const reward = await game.state("reward");
  await game.shot(`${reward.recipe}-reward`);
  return reward;
}

module.exports = { launchBrowser, openKitchen, prepare, cook, stirAndServe, serveMeal };
