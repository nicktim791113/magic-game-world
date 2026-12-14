// 從正常放球流程驗證長塔、鏡頭、承重與重玩。執行 node games/magic-scoop-stack/tests/stack.mjs。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

const storage = new Map([['mss_highscore', '72']]);
const context = createContext({
  console, EventTarget, CustomEvent,
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
});

for (const file of ['lib/matter.min.js', 'js/config.js', 'js/physics.js', 'js/dropper.js', 'js/game.js']) {
  const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
  runInContext(source, context, { filename: file });
}
const { Game, Dropper, Physics, GAME_CONFIG: C } = runInContext('({Game, Dropper, Physics, GAME_CONFIG})', context);
const state = Game.state;
const ticksPerSecond = Math.round(1 / C.STEP);
const center = C.WIDTH / 2;

function advance(ticks) {
  for (let tick = 0; tick < ticks; tick++) Game.update();
}

function playRound(hz, limit, target) {
  const interval = ticksPerSecond / hz;
  Game.menu();
  Game.action();
  let waited = 0;
  let released = 0;
  while (state.mode !== 'over' && state.layers < limit) {
    if (state.mode === 'playing') {
      const aim = Dropper.aim(state.camera);
      if (Math.abs(aim.path.at(-1).x - target(state.layers)) <= interval * 1.65) {
        Game.action();
        released++;
        waited = 0;
      }
    }
    advance(interval);
    waited += interval;
    assert.ok(waited < ticksPerSecond * 10, '投球或結算卡住');
    assert.equal(state.score, state.layers + C.PERFECT_BONUS * state.perfects);
    assert.ok(state.layers <= released, '重複計分');
  }
  return released;
}

Game.init();
assert.equal(state.high, 72);
assert.equal(state.bestLayers, 0);
assert.equal(playRound(60, 3, n => n === 0 ? center : center + 100), 2);
assert.equal(state.layers, 1);
assert.equal(state.reason, 'miss');
assert.equal(state.high, 72);

for (const direction of [-1, 1]) {
  playRound(60, 10, n => center + n * 14 * direction);
  assert.ok(state.layers >= 2);
  assert.equal(state.reason, 'collapse');
  assert.ok(Physics.balance.margin < 0);
  assert.ok(Physics.balance.joint < state.layers, '應由承重不足的下層翻落');
}

// --extended 以每秒 60 次的放手判斷測試更長的連續堆疊，不改遊戲參數。
const extended = process.argv.includes('--extended');
const limit = extended ? 10000 : 1000;
for (const hz of extended ? [60] : [30, 60, 120]) {
  const released = playRound(hz, limit, () => center);
  assert.equal(released, limit);
  assert.equal(state.layers, limit);
  assert.ok(Physics.balance.margin >= 0);
  const score = state.score;
  advance(60 * ticksPerSecond);
  assert.equal(state.mode, 'playing');
  assert.equal(state.layers, limit);
  assert.equal(state.score, score);
  assert.ok(Math.abs(state.camera - (C.CONE_Y - limit * C.PITCH - C.CAMERA_TOP)) < 0.01);
  assert.equal(Physics.tower.length, limit);
  assert.equal(Number(storage.get('mss_best_layers')), limit);
  console.log(hz + ' Hz，' + state.layers + ' 層，' + score + ' 分，靜置 60 秒通過');
}

const best = state.high;
Game.menu();
Game.action();
assert.equal(state.layers, 0);
assert.equal(state.camera, 0);
assert.equal(Physics.tower.length, 0);
assert.equal(state.high, best);
assert.equal(Number(storage.get('mss_highscore')), best);
console.log('偏移倒塌、落空、最高分與重玩通過');
