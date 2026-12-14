import assert from 'node:assert/strict';
import test from 'node:test';
import { TrafficWorld, contact, STEP, HAZARDS } from '../assets/traffic.js';

function testRoad(options = {}) {
  const w = new TrafficWorld({ seed: 417, lanes: 3, ...options });
  w.nextDrop = w.nextSpawn = Infinity;
  w.cars.length = 0;
  return w;
}

function place(w, index, lane, dir, x, speed) {
  const c = w.makeCar(index, lane, dir);
  c.x = c.lastX = x;
  c.vx = (speed ?? c.cruise) * dir;
  w.enter(c);
  return c;
}

function step(w, n) {
  for (let i = 0; i < n; i++) w.step();
}

test('Swept contact catches fast crossing and rejects separated lanes and grazing edges', () => {
  const a = { x: 600, lastX: 0, y: 100, lastY: 100, w: 100, h: 50 };
  const b = { ...a, x: 300, lastX: 300 };
  assert.equal(contact(a, b), true);
  b.y = b.lastY = 136;
  assert.equal(contact(a, b), false);
  b.y = b.lastY = 135;
  assert.equal(contact(a, b), true);
  b.y = 125;
  b.lastY = 300;
  assert.equal(contact(a, b), false);
});

test('Opposing traffic brakes then collides once, with a relative impact velocity', () => {
  const w = testRoad();
  const a = place(w, 0, 1, 1, 260);
  const b = place(w, 5, 1, -1, 1100);
  step(w, 800);
  assert.equal(w.reason, 'head-on');
  assert.equal(w.stats.brakes, 2);
  assert.equal(w.crash.relative, Math.abs(a.vx - b.vx));
  assert.ok(w.crash.impulse > 0);
  const time = w.time;
  step(w, 50);
  assert.equal(w.time, time);
});

test('A side impact includes relative lateral velocity even at equal forward speeds', () => {
  const w = testRoad();
  const a = place(w, 0, 1, 1, 440, 180);
  const b = place(w, 0, 1, 1, 466, 180);
  a.changing = true;
  a.lastY = b.y - 23;
  a.y = b.y - 20;
  w.collisions();
  assert.equal(w.reason, 'side');
  assert.equal(w.crash.relative, 3 / STEP);
  assert.equal(w.crash.impulse, 180);
});

test('Same-direction following slows without body overlap and AI overtakes only with space', () => {
  for (const open of [true, false]) {
    const w = testRoad();
    w.tick = 32 / STEP;
    const leader = place(w, 9, 1, 1, 620, 95);
    leader.cruise = 95;
    const fast = place(w, 0, 1, 1, 380, 244);
    if (!open) for (const lane of [0, 2]) place(w, 2, lane, 1, 390, 215);
    step(w, 100);
    assert.equal(w.over, false);
    assert.ok(w.stats.brakes > 0);
    if (open) {
      assert.notEqual(fast.lane, 1);
      assert.ok(w.stats.aiPasses >= 1);
    } else {
      assert.equal(fast.lane, 1);
      assert.ok(fast.vx < fast.cruise);
    }
  }
});

test('Short braking reduces velocity progressively according to relative mass', () => {
  const w = testRoad();
  const light = place(w, 4, 0, 1, 250, 190);
  const heavy = place(w, 9, 2, 1, 250, 190);
  w.brake(light.id);
  w.brake(heavy.id);
  step(w, 5);
  assert.ok(0 < light.vx && light.vx < heavy.vx && heavy.vx < 190);
  step(w, 240);
  assert.equal(light.vx, light.cruise);
  assert.equal(heavy.vx, heavy.cruise);
});

test('A lane change reserves both lanes; closing gaps and rapid double shifts are refused', () => {
  const w = testRoad();
  const a = place(w, 0, 0, 1, 400);
  const b = place(w, 0, 1, -1, 690);
  assert.equal(w.move(a.id, 1), false);
  assert.equal(w.move(b.id, 1), true);
  assert.equal(w.move(b.id, -1), false);
  assert.equal(w.move(a.id, 1), false);
  step(w, 40);
  assert.equal(b.y, w.center(2));
  assert.equal(w.move(a.id, 1), true);
  step(w, 40);
  assert.equal(a.y, w.center(1));
  assert.equal(w.over, false);
});

test('A single shoulder is reserved, parking stops motion and re-entry accelerates', () => {
  for (const lanes of [2, 3, 4, 5]) {
    const w = testRoad({ lanes });
    const a = place(w, 8, lanes - 1, 1, 280);
    const b = place(w, 3, lanes - 1, 1, 760);
    assert.ok(w.move(a.id, 1));
    assert.ok(!w.move(b.id, 1));
    step(w, 65);
    assert.ok(a.parked && a.vx === 0);
    const x = a.x;
    step(w, 30);
    assert.equal(a.x, x);
    assert.ok(!w.move(a.id, 1));
    assert.ok(w.move(a.id, -1));
    step(w, 1);
    assert.ok(a.vx > 0 && a.vx < a.cruise);
    step(w, 70);
    assert.equal(a.y, w.center(lanes - 1));
  }
});

test('Routine adjacent traffic does not earn a near-miss bonus', () => {
  const w = testRoad();
  place(w, 0, 0, 1, 430);
  place(w, 1, 1, -1, 640);
  step(w, 125);
  assert.equal(w.near, 0);
});

test('Avoiding an actual threat scores once and clears pair memory on exit', () => {
  const w = testRoad();
  const a = place(w, 0, 0, 1, 260);
  place(w, 1, 0, -1, 680);
  step(w, 2);
  assert.ok(w.move(a.id, 1));
  step(w, 125);
  assert.equal(w.near, 1);
  assert.equal(w.score, 2);
  step(w, 380);
  assert.equal(w.cars.length, 1);
  assert.equal(a.nearIds.size, 0);
  assert.equal(a.threats.size, 0);
  assert.ok(w.passed > 0);
});

for (const type of Object.keys(HAZARDS)) {
  test('Opt-in hazard: ' + type, () => {
    const w = testRoad({ challenge: true, speed: .65 });
    const c = place(w, 0, 1, 1, 410);
    const o = { type, id: 200, age: 0, life: 8, x: 500, y: c.y, lane: 1, source: 999, holding: 0 };
    w.obstacles.push(o);
    step(w, 1);
    assert.equal(w.obstacles.length, 1);
    o.age = 1;
    step(w, 5);
    if (type === 'road-barrier') {
      assert.equal(c.stuck, true);
      assert.equal(o.holding, c.id);
      const x = c.x;
      step(w, 1200);
      assert.equal(x, c.x);
      assert.equal(w.move(c.id, 1), false);
      assert.ok(w.clear(o.id));
      assert.equal(w.clear(o.id), false);
      assert.equal(w.score, 2);
      step(w, 15);
      assert.ok(c.x > x);
    } else if (type === 'banana-peel') {
      assert.equal(c.changing, true);
      assert.equal(Math.abs(c.lane - 1), 1);
    } else {
      assert.equal(c.effect, type);
      assert.equal(c.vx > c.cruise, type === 'oil-slick');
      step(w, 510);
      assert.equal(c.effect, null);
    }
    assert.equal(w.obstacles.length, 0);
  });
}

test('No challenge means no drops, even in the late stage', () => {
  const w = testRoad();
  w.tick = 100 / STEP;
  w.nextDrop = 0;
  place(w, 4, 2, 1, 520);
  step(w, 180);
  assert.equal(w.stage, 3);
  assert.equal(w.obstacles.length, 0);
});

test('A spawn rechecks the escape after a player occupies the reserved lane', () => {
  const w = testRoad({ lanes: 2 });
  const a = w.makeCar(1, 0, 1), b = w.makeCar(3, 0, -1);
  assert.ok(w.pairAllowed(a, b));
  w.warnings.push({car: a, partner: b, due: .03, lead: 1});
  place(w, 0, 0, 1, 440);
  step(w, 5);
  assert.equal(w.cars.length, 1);
  assert.equal(w.stats.rejectedSpawns, 1);
});

test('A two-way arrival blocks a refuge even when the first warning matches the driver', () => {
  for (const dir of [-1, 1]) {
    const w = testRoad();
    const driver = place(w, 0, 0, dir, 720);
    const warning = { car: w.makeCar(1, 1, dir), due: 0.7, lead: 1 };
    w.warnings.push(warning);
    assert.equal(w.safeRefuge(driver, 1, 0.85), true);
    warning.partner = w.makeCar(3, 1, -dir);
    assert.equal(w.safeRefuge(driver, 1, 0.85), false);
  }
});

test('A rightward vehicle held by a barrel still counts against the conflict limit', () => {
  const w = testRoad({ challenge: true });
  const trapped = place(w, 0, 0, 1, 410);
  w.obstacles.push({ type: 'road-barrier', id: 200, age: 1, life: 11,
    x: 500, y: trapped.y, lane: 0, source: 999, holding: 0 });
  const incoming = place(w, 1, 0, -1, 1140);
  const a = w.makeCar(1, 2, 1), b = w.makeCar(3, 2, -1);
  step(w, 2);
  assert.equal(trapped.stuck, true);
  assert.equal(trapped.vx, 0);
  assert.equal(w.conflictCount(), 1);
  assert.equal(w.pairAllowed(a, b), false);
  assert.ok(w.move(incoming.id, 1));
  step(w, 45);
  assert.equal(w.conflictCount(), 0);
  assert.equal(w.pairAllowed(a, b), true);
});

test('Repeated barrel rolls leave at least one lane free of stopping hazards', () => {
  const types = Object.keys(HAZARDS);
  for (const lanes of [2, 3]) {
    const w = testRoad({ lanes, challenge: true });
    w.stage = 3;
    w.random = () => (types.indexOf('road-barrier') + 0.5) / types.length;
    for (let lane = 0; lane < lanes; lane++) {
      place(w, 0, lane, 1, 720);
      w.nextDrop = 0;
      w.drop();
    }
    assert.equal(w.obstacles.length, lanes);
    assert.equal(w.obstacles.filter(o => o.type === 'road-barrier').length, lanes - 1);
    assert.equal(w.obstacles.at(-1).type, 'trash-bag');
  }
});
