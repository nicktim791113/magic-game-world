import assert from 'node:assert/strict';
import test from 'node:test';
import { colors, courses, createRace, createTrack, kartScale, laneLimit, laps, stepRace, styles, useBoost } from '../js/race.js';

// Run the same 120 Hz physics as the browser, without traffic or pickups.
function practice(course, distance, speed = 16.6) {
  const track = createTrack(course);
  track.items = [];
  const race = createRace(track, { opponents: 0 });
  race.mode = 'racing';
  Object.assign(race.player, { distance, lane: 0, speed });
  const sounds = [];
  function drive(seconds, steering = 0, keys = []) {
    const input = new Set(keys);
    for (let i = 0; i < Math.round(seconds * 120); i++) {
      stepRace(race, input, 1 / 120, event => sounds.push(event), steering);
    }
  }
  return { race, drive, sounds };
}

test('車款和車色可自由搭配，所有編隊的車色各自不同，玩家起點一致', () => {
  const track = createTrack(courses[0]);
  const original = createRace(track);
  assert.equal(original.drivers.length, 6);
  assert.equal(original.player.paint, 0xef3327);
  assert.equal(original.player.style, 'sport');
  assert.equal(colors.length, 8);
  assert.deepEqual(styles, ['sport', 'retro', 'rally']);
  for (const style of styles) {
    for (const [color, paint] of colors.entries()) {
      for (let opponents = 0; opponents <= 5; opponents++) {
        const { player, drivers, rank } = createRace(track, { color, style, opponents });
        assert.equal(player.paint, paint);
        assert.equal(player.style, style);
        assert.equal(player.distance, original.player.distance);
        assert.equal(player.lane, original.player.lane);
        assert.equal(drivers.length, opponents + 1);
        assert.equal(rank, drivers.length);
        assert.equal(new Set(drivers.map(kart => kart.paint)).size, drivers.length);
        assert.equal(new Set(drivers.map(kart => kart.style)).size, Math.min(drivers.length, styles.length));
      }
    }
  }
});

test('倒數直到出發提示，所有賽車都停在各自起跑格', () => {
  const race = createRace(createTrack(courses[1]), { opponents: 3 });
  const grid = structuredClone(race.drivers);
  const input = new Set(['left']);
  const sounds = [];
  for (let i = 0; i < 362 && race.mode === 'countdown'; i++) {
    stepRace(race, input, 1 / 120, event => sounds.push(event));
  }
  assert.equal(race.mode, 'racing');
  assert.equal(race.time, 0);
  assert.deepEqual(sounds, ['tick', 'tick', 'go']);
  assert.deepEqual(race.drivers, grid);
  stepRace(race, input, 1 / 120, () => {});
  assert.ok(race.drivers.every((kart, i) => kart.distance > grid[i].distance));
});

test('單人練習可完賽，有對手時只計算比玩家先抵達的名次', () => {
  const track = createTrack(courses[2]);
  for (let opponents = 0; opponents <= 5; opponents++) {
    const race = createRace(track, { opponents });
    race.mode = 'racing';
    race.time = 60;
    race.lap = laps;
    Object.assign(race.player, { distance: track.length * laps - 0.05, speed: 16.6 });
    const ahead = Math.ceil(opponents / 2);
    for (const driver of race.drivers.slice(1, ahead + 1)) driver.finish = 59;
    stepRace(race, new Set(), 1 / 120, () => {});
    assert.equal(race.mode, 'finished');
    assert.equal(race.rank, ahead + 1);
  }
});

test('縮小車身後以新長寬判定車碰車，碰撞時分開且留在護欄內', () => {
  assert.equal(kartScale, 0.8);
  const track = createTrack(courses[0]);
  function encounter(distance, lane) {
    const race = createRace(track, { opponents: 1 });
    race.mode = 'racing';
    Object.assign(race.player, { distance: 0, lane: 3.6 });
    Object.assign(race.drivers[1], { distance, lane });
    stepRace(race, new Set(), 1 / 120, () => {});
    return race;
  }
  assert.equal(encounter(2.1, 3.6).bump, 0);
  assert.equal(encounter(1, 2.2).bump, 0);
  const collision = encounter(1, 3.8);
  assert.ok(collision.bump > 0);
  assert.ok(collision.drivers[1].lane - collision.player.lane >= 1.57 * kartScale);
  assert.ok(collision.drivers.every(kart => Math.abs(kart.lane) <= laneLimit));
});

test('電腦車只在前車進入避讓距離且相鄰時改走另一側', () => {
  const track = createTrack(courses[0]);
  function steerAround(distance, lane) {
    const race = createRace(track, { opponents: 1 });
    race.mode = 'racing';
    Object.assign(race.player, { distance, lane });
    const rival = race.drivers[1];
    Object.assign(rival, { distance: 0, lane: 0 });
    stepRace(race, new Set(), 1 / 120, () => {});
    return rival.sideSpeed;
  }
  assert.ok(steerAround(3.9, 0.5) < 0);
  assert.ok(steerAround(4.1, 0.5) > 0);
  assert.ok(steerAround(3.9, 1.7) > 0);
});

test('車輛可靠近護欄，超過新邊界後反彈並減速', () => {
  const { race, drive, sounds } = practice(courses[0], 0);
  race.player.lane = 4.16;
  drive(1 / 120);
  assert.equal(race.bump, 0);
  race.player.lane = laneLimit;
  race.player.sideSpeed = 4;
  drive(1 / 120, 1);
  assert.deepEqual(sounds, ['bump']);
  assert.ok(race.player.lane < laneLimit && race.player.sideSpeed < 0 && race.player.speed < 10);
});

test('自動油門全速前進，直線小幅轉向不會蓄力，煞車能完全停住', () => {
  const { race, drive } = practice(courses[0], -11, 0);
  drive(1.9);
  assert.equal(race.player.speed, 16.6);
  drive(0.2, 0.55);
  assert.ok(race.player.lane > 0);
  assert.equal(race.driftCharge, 0);
  drive(1, 0, ['brake']);
  assert.equal(race.player.speed, 0);
  drive(0.3);
  assert.ok(race.player.speed > 0);
});

for (const course of courses) {
  test(course.title + '持續內切，蓄滿放手衝刺一次，保留星星', () => {
    const { race, drive, sounds } = practice(course, 28);
    race.stars = 3;
    drive(0.32, -0.85);
    assert.ok(race.driftAngle < -0.5 && race.driftCharge > 0 && race.driftCharge < 1);
    drive(0.35, -0.85);
    assert.equal(race.driftCharge, 1);
    drive(0.45);
    assert.ok(race.driftBoost > 0 && race.player.speed > 20);
    assert.equal(race.stars, 3);
    drive(0.6);
    assert.equal(race.boost, 0);
    assert.deepEqual(sounds, ['driftReady', 'driftBoost']);
    useBoost(race, event => sounds.push(event));
    assert.equal(race.stars, 0);
    assert.equal(race.boost, 2.2);
  });

  test(course.title + '持續按住轉向也會在出彎時衝刺，延遲回正不會立刻撞牆', () => {
    const { race, drive, sounds } = practice(course, 28);
    for (let i = 0; i < 360 && !race.driftBoost; i++) drive(1 / 120, 0, ['left']);
    assert.ok(race.driftBoost > 0);
    drive(0.4, 0, ['left']);
    drive(0.35);
    assert.deepEqual(sounds, ['driftReady', 'driftBoost']);
  });
}

test('右彎甩尾，煞車優先，提早放手或反向入彎不會拿到衝刺', () => {
  const { race, drive, sounds } = practice(courses[1], 69);
  drive(0.68, 1);
  assert.ok(race.driftAngle > 0.5);
  assert.equal(race.driftCharge, 1);
  drive(0.15, 0, ['brake']);
  assert.equal(race.driftCharge, 0);
  assert.equal(race.boost, 0);
  assert.deepEqual(sounds, ['driftReady']);
  const early = practice(courses[0], 28);
  early.drive(0.27, -1);
  early.drive(0.12, 1);
  assert.equal(early.race.driftCharge, 0);
  assert.equal(early.race.boost, 0);
});
