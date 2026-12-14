import assert from 'node:assert/strict';
import test from 'node:test';
import { courses, laneLimit, laps } from '../js/race.js';
import { createMatch } from './match.mjs';

const players = [
  { id: 8, color: 7, style: 'retro', bot: false },
  { id: 3, color: 6, style: 'sport', bot: false },
];
const grid = players.concat([0, 1, 2, 3].map(color => ({
  id: 20 + color, color, style: 'rally', bot: true,
})));

test('各車同距離並排，倒數三秒，聲音事件只取一次', () => {
  const match = createMatch('lounge', grid);
  const start = match.snapshot();
  assert.deepEqual(start.cars.map(car => car.id), grid.map(entry => entry.id));
  assert.equal(new Set(start.cars.map(car => car.lane)).size, 6);
  assert.equal(new Set(start.cars.map(car => car.distance)).size, 1);
  assert.ok(start.cars.every(car => Math.abs(car.lane) <= laneLimit));
  assert.deepEqual(start.cars[0].events, ['tick']);
  match.input(8, { steer: 1 });
  match.advance(3);
  const green = match.snapshot();
  assert.equal(green.time, 0);
  assert.equal(green.countdown, 0);
  for (const [i, car] of green.cars.entries()) {
    assert.equal(car.distance, start.cars[i].distance);
    assert.equal(car.lane, start.cars[i].lane);
    assert.equal(car.speed, 0);
    assert.deepEqual(car.events, ['tick', 'tick', 'go']);
  }
  assert.ok(match.snapshot().cars.every(car => car.events.length === 0));
});

test('不等長伺服器更新與固定步長結果相同，拒絕越界輸入及代控電腦車', () => {
  const a = createMatch('kitchen', grid);
  const b = createMatch('kitchen', grid);
  a.input(8, { steer: -20 });
  b.input(8, { steer: -1 });
  a.input(3, { steer: NaN, brake: 'true', boost: 1 });
  a.input(20, { brake: true });
  a.input(999, { steer: 1 });
  a.advance(NaN);
  a.advance(-1);
  for (let i = 0; i < 100; i++) {
    a.advance(0.012);
    a.advance(0.038);
  }
  b.advance(5);
  const actual = a.snapshot();
  assert.deepEqual(actual, b.snapshot());
  assert.ok(actual.cars[0].events.includes('bump'));
  assert.ok(actual.cars[1].speed > 0);
  assert.deepEqual(actual, JSON.parse(JSON.stringify(actual)));
});

test('玩家互相穿過時不碰撞，甩尾、集星與煞車各自獨立', () => {
  const match = createMatch('lounge', players);
  match.advance(6.2);
  const [a, b] = match.snapshot().cars;
  assert.ok(Math.abs(a.distance - b.distance) < 1 && Math.abs(a.lane - b.lane) < 1);
  assert.equal(a.bump + b.bump, 0);
  match.input(8, { steer: -0.85 });
  match.input(3, { brake: true });
  match.advance(0.7);
  const [drifting, stopped] = match.snapshot().cars;
  assert.equal(drifting.driftCharge, 1);
  assert.ok(drifting.events.includes('driftReady'));
  assert.deepEqual(drifting.collected, [1]);
  assert.deepEqual(stopped.collected, [1]);
  assert.equal(stopped.stars, 1);
  assert.equal(stopped.driftCharge, 0);
  match.input(8, { steer: 0 });
  match.advance(0.1);
  const [boosted, parked] = match.snapshot().cars;
  assert.ok(boosted.driftBoost > 0);
  assert.deepEqual(boosted.events, ['driftBoost']);
  assert.equal(parked.speed, 0);
});

test('集星衝刺只處理當下的按鍵，不會預約或重複使用', () => {
  const match = createMatch('lounge', players);
  match.advance(4);
  match.input(8, { boost: true });
  match.advance(9);
  const [full] = match.snapshot().cars;
  assert.equal(full.stars, 3);
  assert.equal(full.boost, 0);
  match.input(8, { boost: true });
  match.input(8, { boost: true });
  const [sprint] = match.snapshot().cars;
  assert.equal(sprint.stars, 0);
  assert.equal(sprint.boost, 2.2);
  assert.deepEqual(sprint.events, ['turbo']);
});

for (const course of courses) {
  test(course.title + '六車跑完三圈，成績依衝線時間排列且保留原車序', () => {
    const match = createMatch(course.id, grid);
    for (let i = 0; !match.done && i < 1800; i++) match.advance(0.05);
    assert.equal(match.done, true);
    const { cars } = match.snapshot();
    assert.deepEqual(cars.map(car => car.id), grid.map(entry => entry.id));
    cars.sort((a, b) => a.finish - b.finish);
    for (const [index, car] of cars.entries()) {
      assert.equal(car.rank, index + 1);
      assert.equal(car.dnf, false);
      assert.ok(car.finish > 0 && car.finish < 90);
      assert.equal(car.lap, laps);
      assert.equal(car.events.filter(event => event === 'finish').length, 1);
    }
  });
}

test('已完賽者離線仍保留成績，其餘車手有四十秒完成', () => {
  const match = createMatch('lounge', players);
  match.input(8, { brake: true });
  match.advance(60);
  const { time: elapsed, cars: [, winner] } = match.snapshot();
  assert.ok(winner.finish > 0 && winner.rank === 1);
  match.drop(3);
  match.advance(winner.finish + 39.9 - elapsed);
  assert.equal(match.done, false);
  match.advance(0.2);
  assert.equal(match.done, true);
  const { cars, time } = match.snapshot();
  assert.ok(time >= winner.finish + 40 && time <= winner.finish + 40 + 1 / 120);
  assert.equal(cars[0].dnf, true);
  assert.equal(cars[0].finish, null);
  assert.equal(cars[0].rank, 2);
  assert.equal(cars[1].finish, winner.finish);
  assert.equal(cars[1].dnf, false);
});

test('斷線車排在仍比賽的車手後面，全部離開立即結束', () => {
  const match = createMatch('bedroom', players);
  match.input(3, { brake: true });
  match.advance(6);
  match.drop(8);
  const [out, racing] = match.snapshot().cars;
  assert.equal(out.rank, 2);
  assert.equal(racing.rank, 1);
  match.input(8, { steer: 1 });
  match.advance(1);
  assert.equal(match.snapshot().cars[0].distance, out.distance);
  match.drop(3);
  assert.equal(match.done, true);
});

test('綠燈後三分鐘硬上限，時間和成績在結束後固定', () => {
  const match = createMatch('kitchen', players);
  for (const { id } of players) match.input(id, { brake: true });
  match.advance(182.95);
  assert.equal(match.done, false);
  match.advance(0.05);
  assert.equal(match.done, true);
  const { time, cars } = match.snapshot();
  assert.equal(time, 180);
  assert.ok(cars.every(car => car.dnf && car.finish === null));
  const result = match.snapshot();
  match.advance(1);
  assert.deepEqual(match.snapshot(), result);
});
