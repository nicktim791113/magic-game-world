'use strict';

// Retrospective test, never used to play a live game. The takeover start point
// deliberately depends on the crash time of the first run.
const assert = require('node:assert/strict');
const { Controller, profiles, simulate } = require('./simulate.cjs');
const { TrafficWorld, STEP } = require('../assets/traffic.js');
const windows = [0.25, 0.5, 1, 1.5, 2];
const results = [];
for (const [lanes, speed, challenge] of [[3,1,false],[5,1.5,true]]) {
  const trials = [];
  for (let seed = 1; seed <= 40; seed++) {
    const config = { seed, lanes, speed, challenge };
    const base = simulate(config, 'ordinary', 1200);
    if (base.censored) continue;
    const world = new TrafficWorld(config);
    const driver = new Controller(profiles.ordinary, seed);
    const end = Math.round(base.time / STEP);
    const offsets = new Map(windows.map(t => [end - Math.round(t / STEP), t]));
    const saved = [];
    while (!world.over && world.tick <= end) {
      if (offsets.has(world.tick)) {
        const test = Object.assign(Object.create(TrafficWorld.prototype), structuredClone(world));
        const bot = new Controller(profiles.ideal, seed);
        bot.next = 0;
        while (!test.over && test.tick < end + 3 / STEP) {
          bot.tick(test);
          test.step();
        }
        if (!test.over) saved.push(offsets.get(world.tick));
      }
      driver.tick(world);
      world.step();
    }
    assert.equal(world.tick, end);
    assert.equal(world.reason, base.cause);
    trials.push({ seed, time: base.time, cause: base.cause, saved });
  }
  const recovered = Object.fromEntries(windows.map(t => [t, trials.filter(r => r.saved.includes(t)).length]));
  results.push({lanes, speed, challenge, collisions:trials.length, recovered,
    unresolved:trials.filter(t=>!t.saved.length).map(t=>t.seed),trials});
}
console.log(JSON.stringify(results));
