'use strict';

// node scripts/simulate.cjs --suite balance --seeds 24 --seconds 300
// node scripts/simulate.cjs --suite matrix --seeds 4 --seconds 300
// node scripts/simulate.cjs --suite stress --seeds 4 --stress-seconds 1800
// node scripts/simulate.cjs --suite extended --seeds 40
// node scripts/simulate.cjs --suite gaps --seeds 40 --seconds 1200
//
// All delays are assumptions in milliseconds, not measured human thresholds.
// A scan samples what is currently visible. One command can be in flight at a
// time. Neither the traffic random generator nor future events are queried.
const profiles = {
  idle: null,
  distracted: { scan: 420, response: 800, recovery: 425, lookAhead: 1.65 },
  ordinary:   { scan: 300, response: 500, recovery: 275, lookAhead: 1.65 },
  practiced:  { scan: 160, response: 350, recovery: 150, lookAhead: 2.1 },
  expert:     { scan:  80, response: 225, recovery:  75, lookAhead: 2.6 },
  ideal:      { scan:  25, response:   0, recovery:   0, lookAhead: 3.5 }
};

const hz = 120;
const frames = ms => Math.round(ms * hz / 1000);
const round = n => Math.round(n * 1000) / 1000;

function visible(car, width) {
  const margin = car.w * 0.3;
  return car.x > -margin && car.x < width + margin;
}

// Estimate the free gap swept by two vehicle silhouettes under constant motion.
function closestGap(a, b, from, until) {
  const dx = b.x - a.x;
  const dv = b.vx - a.vx;
  const closestTime = dv ? Math.max(from, Math.min(until, -dx / dv)) : from;
  return Math.abs(dx + dv * closestTime) - (a.w + b.w) / 2;
}

function moveQuality(car, target, cars, world, delay) {
  const shoulder = target < 0 || target >= world.lanes;
  const landing = car.x + car.vx * delay;
  if (shoulder && (landing < car.w * 0.4 || landing > world.width - car.w * 0.4)) return -Infinity;
  let room = 300;
  let cost = shoulder ? 0.45 : 0;
  for (const other of cars) {
    if (other.lane !== target && !(other.changing && other.from === target)) continue;
    if (shoulder) return -Infinity;
    const gap = closestGap(car, other, delay, delay + 0.58);
    if (gap < 8) return -Infinity;
    room = Math.min(room, gap);
    if (other.dir !== car.dir && (other.x - car.x) * car.dir > 0) cost += 1.2;
    if (other.stuck || other.parked) cost += 0.3;
  }
  for (const obstacle of world.obstacles) {
    if (obstacle.lane === target && (obstacle.x - car.x) * car.dir > 0) cost += 0.6;
  }
  return room / 300 - cost;
}

function escape(a, b, cars, world, delay, lastBrake) {
  let choice = null;
  let best = -Infinity;
  for (const car of [a, b]) {
    if (car.stuck || car.changing || car.parked) continue;
    for (const delta of [-1, 1]) {
      const quality = moveQuality(car, car.lane + delta, cars, world, delay);
      if (quality > best) {
        best = quality;
        choice = { action: 'avoid', id: car.id, delta };
      }
    }
  }
  if (best >= 0) return choice;

  // When both neighbouring routes have oncoming traffic, slow each side in
  // turn to open a gap. Don't oscillate between the same two blocked lanes.
  const pair = a.id === lastBrake.id ? [b, a] : [a, b];
  if (world.time - lastBrake.time >= 0.42) {
    const target = pair.find(car => !car.stuck && !car.changing &&
      (car.id !== lastBrake.id || world.time - lastBrake.time >= 0.8));
    if (target) return { action: 'brake', id: target.id };
  }
  return null;
}

function rejoin(cars, world, delay) {
  for (const car of cars) {
    if (!car.parked || car.changing || car.stuck) continue;
    const delta = car.lane < 0 ? 1 : -1;
    const target = car.lane + delta;
    const nowClear = moveQuality(car, target, cars, world, delay) > 0;
    if (!nowClear) continue;
    // A car leaving the shoulder needs time to accelerate. Give approaching
    // traffic a wider berth than for a normal lane change.
    const merging = cars.some(other => other.lane === target &&
      closestGap(car, other, 0, delay + 1.35) < 70);
    if (!merging) return { action: 'rejoin', id: car.id, delta };
  }
  return null;
}

function observe(world, profile, lastBrake) {
  const cars = world.cars.filter(car => visible(car, world.width));
  const obstacles = world.obstacles;
  const delay = profile.response / 1000;
  let deadline = profile.lookAhead;
  let command = null;
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i];
    if (a.parked) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j];
      if (a.lane !== b.lane || b.parked || a.dir === b.dir) continue;
      const closing = (a.vx - b.vx) * Math.sign(b.x - a.x);
      if (closing <= 0) continue;
      const t = (Math.abs(b.x - a.x) - (a.w + b.w) / 2) / closing;
      if (t > deadline) continue;
      const next = escape(a, b, cars, world, delay, lastBrake);
      if (next) {
        command = next;
        deadline = t;
      }
    }
  }
  if (command) return command;
  if (obstacles.length) {
    const hazard = obstacles.find(item => item.holding) || obstacles[0];
    return { action: 'clear', id: hazard.id };
  }
  return rejoin(cars, world, delay);
}

class Controller {
  constructor(profile, seed = 1) {
    this.profile = profile;
    this.frame = 0;
    // Vary the scan phase without advancing the world's random stream.
    this.next = profile ? (Math.imul(seed, 2654435761) >>> 0) % frames(profile.scan) : Infinity;
    this.pending = null;
    this.counts = { avoid: 0, rejoin: 0, clear: 0, brake: 0, refused: 0 };
    this.lastBrake = { id: null, time: -Infinity };
    this.last = null;
  }

  tick(world) {
    const frame = this.frame++;
    if (frame < this.next) return;
    if (!this.pending) {
      this.pending = observe(world, this.profile, this.lastBrake);
      if (!this.pending) {
        this.next = frame + frames(this.profile.scan);
        return;
      }
      this.next = frame + frames(this.profile.response);
      if (frame < this.next) return;
    }
    const { action, id, delta } = this.pending;
    let accepted;
    if (action === 'clear') {
      accepted = world.clear(id);
    } else {
      const target = world.cars.find(car => car.id === id && visible(car, world.width));
      if (action === 'brake') {
        this.lastBrake = { id, time: world.time };
        accepted = target && world.brake(id);
      } else {
        accepted = target && world.move(id, delta);
      }
    }
    this.counts[accepted ? action : 'refused']++;
    this.last = { ...this.pending, accepted: Boolean(accepted), time: round(world.time) };
    this.pending = null;
    this.next = frame + Math.max(1, frames(this.profile.recovery));
  }
}

// Node runner
const assert = require('node:assert/strict');
const { parseArgs } = require('node:util');
const { TrafficWorld } = require('../assets/traffic.js');

function inspect(world, config) {
  assert.equal(world.lanes, config.lanes);
  assert.equal(new Set(world.cars.map(car => car.id)).size, world.cars.length);
  if (!config.challenge) assert.equal(world.obstacles.length, 0);
  for (const car of world.cars) {
    assert.ok(Number.isFinite(car.x + car.y + car.vx));
    assert.ok(Number.isInteger(car.lane) && car.lane >= -1 && car.lane <= config.lanes);
    assert.ok(car.w > 0 && car.h > 0);
  }
  for (const item of world.obstacles) {
    assert.ok(Number.isFinite(item.x + item.y));
    if (item.holding) assert.ok(world.cars.some(car => car.id === item.holding && car.stuck));
  }
}

function simulate(config, profile, seconds) {
  const world = new TrafficWorld(config);
  const driver = new Controller(profiles[profile], config.seed);
  // Optional sensitivity experiment: miss 2 s per minute. The phase is
  // independent of traffic. On return, discard any stale pending decision.
  const firstGap = (30 + ((Math.imul(config.seed, 48271) >>> 0) % 30)) * hz;
  let peakCars = 0;
  let peakObstacles = 0;
  let lastPass = 0;
  let longestGap = 0;
  const stageTimes = [];
  let frame = 0;
  for (; frame < seconds * hz && !world.over; frame++) {
    if (frame % hz === 0) inspect(world, config);
    const before = world.passed;
    if (config.gaps && frame >= firstGap && (frame - firstGap) % (60 * hz) < 2 * hz) {
      driver.pending = null;
      driver.next = ++driver.frame;
    } else {
      driver.tick(world);
    }
    world.step();
    if (world.passed !== before) lastPass = world.time;
    longestGap = Math.max(longestGap, world.time - lastPass);
    peakCars = Math.max(peakCars, world.cars.length);
    peakObstacles = Math.max(peakObstacles, world.obstacles.length);
    if (stageTimes[world.stage] === undefined) stageTimes[world.stage] = round(world.time);
  }
  inspect(world, config);
  assert.ok(Math.abs(world.time - frame / hz) < 0.01, 'Simulation clock drift');
  const collision = world.crash && [world.crash.a, world.crash.b].map(car => ({
    id: car.id, type: car.type, stuck: car.stuck, changing: car.changing
  }));
  return {
    seed: config.seed, time: round(world.time), censored: !world.over,
    cause: world.over ? world.reason : null, collision, lastCommand: driver.last,
    stageTimes, score: world.score, passed: world.passed, commands: driver.counts,
    peakCars, peakObstacles, longestGap: round(longestGap), stats: world.stats
  };
}

function countBy(values) {
  const counts = {};
  for (const value of values) counts[value] = (counts[value] || 0) + 1;
  return counts;
}

// All trials in a group have the same administrative censoring horizon.
// Only observed crashes can identify a survival-time quantile.
function summarize(runs, seconds) {
  const failed = runs.filter(run => !run.censored).sort((a, b) => a.time - b.time);
  const total = runs.length;
  const quantile = fraction => failed[Math.ceil(total * fraction) - 1]?.time ?? null;
  const sum = fn => runs.reduce((acc, run) => acc + fn(run), 0);
  const duration = sum(run => run.time);
  const horizons = [30, 60, 120, 300, 600, 1800].filter(t => t <= seconds);
  return {
    trials: total, censored: total - failed.length,
    seconds: { p25: quantile(0.25), median: quantile(0.5), p75: quantile(0.75),
      restrictedMean: round(duration / total), longest: Math.max(...runs.map(run => run.time)) },
    aliveFraction: Object.fromEntries(horizons.map(t =>
      [t, round(1 - failed.filter(run => run.time <= t).length / total)])),
    causes: countBy(failed.map(run => run.cause)),
    crashStage: countBy(failed.map(run => run.stageTimes.length - 1)),
    stageReached: [0, 1, 2, 3].map(stage => runs.filter(run => run.stageTimes[stage] != null).length),
    commands: Object.fromEntries(Object.keys(runs[0].commands).map(key => [key, sum(run => run.commands[key])])),
    passedPerMinute: round(60 * sum(run => run.passed) / duration),
    peakCars: Math.max(...runs.map(run => run.peakCars)),
    peakObstacles: Math.max(...runs.map(run => run.peakObstacles)),
    longestGap: Math.max(...runs.map(run => run.longestGap))
  };
}

function main() {
  const { values } = parseArgs({ options: {
    seeds: { type: 'string', default: '24' },
    seconds: { type: 'string', default: '300' },
    'stress-seconds': { type: 'string', default: '1800' },
    'first-seed': { type: 'string', default: '1' },
    suite: { type: 'string', default: 'all' }
  } });
  const seeds = Number(values.seeds);
  const seconds = Number(values.seconds);
  const stressSeconds = Number(values['stress-seconds']);
  const firstSeed = Number(values['first-seed']);
  const suite = values.suite;
  for (const n of [seeds, seconds, stressSeconds, firstSeed]) {
    assert.ok(Number.isSafeInteger(n) && n > 0, 'Expected positive integers');
  }
  assert.ok(firstSeed + seeds - 1 <= 0xffffffff, 'Use distinct 32-bit seeds');
  assert.ok(['all', 'balance', 'matrix', 'stress', 'extended', 'gaps'].includes(suite));
  const groups = [];
  function group(name, lanes, speed, challenge, profile, count, limit) {
    const config = { lanes, speed, challenge, gaps: name === 'gaps' };
    const runs = [];
    for (let seed = firstSeed; seed < firstSeed + count; seed++) {
      try {
        runs.push(simulate({ ...config, seed }, profile, limit));
      } catch (error) {
        console.error({ ...config, seed, profile, limit });
        throw error;
      }
    }
    groups.push({ name, ...config, profile, limit, summary: summarize(runs, limit), runs });
  }
  if (suite === 'all' || suite === 'balance') {
    for (const challenge of [false, true]) {
      for (const profile of Object.keys(profiles)) group('balance', 3, 1, challenge, profile, seeds, seconds);
    }
  }
  if (suite === 'all' || suite === 'matrix') {
    for (const lanes of [2, 3, 4, 5]) {
      for (const speed of [0.5, 1.5]) {
        for (const challenge of [false, true]) group('matrix', lanes, speed, challenge, 'ideal', seeds, seconds);
      }
    }
  }
  if (suite === 'all' || suite === 'stress') {
    group('stress', 5, 1.5, true, 'ideal', seeds, stressSeconds);
  }
  if (suite === 'gaps') {
    for (const profile of ['ordinary', 'practiced', 'expert', 'ideal']) {
      group('gaps', 3, 1, false, profile, seeds, seconds);
    }
  }
  if (suite === 'extended') {
    for (const lanes of [3, 5]) {
      for (const profile of ['ordinary', 'practiced', 'expert', 'ideal']) {
        group('extended', lanes, 1.5, true, profile, seeds, 1200);
      }
    }
    for (const profile of ['practiced', 'expert']) {
      group('extended', 3, 1, false, profile, seeds, 3600);
    }
  }
  console.log(JSON.stringify({
    hz, firstSeed, profiles,
    interpretation: 'Simulated controllers only. Scan/response/recovery in ms and lookAhead in seconds. Null percentiles were not reached by the common time limit. A censored run reached the test horizon alive. longestGap measures seconds without passing a car.',
    groups
  }));
}

module.exports = { Controller, profiles, simulate, summarize };
if (require.main === module) main();
