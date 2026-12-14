import { courses, createRace, createTrack, stepRace, useBoost } from '../js/race.js';

const hz = 120;
const dt = 1 / hz;
const timeLimit = 180 * hz;
const finishWindow = 40 * hz;

function active(car) {
  return !car.dnf && car.race.player.finish === null;
}

function retire(car) {
  if (!active(car)) return;
  car.dnf = true;
  car.race.player.speed = 0;
  car.race.player.sideSpeed = 0;
}

function compareCars(a, b) {
  if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
  const first = a.race.player;
  const second = b.race.player;
  if (first.finish !== null || second.finish !== null) {
    return (first.finish ?? Infinity) - (second.finish ?? Infinity);
  }
  return second.distance - first.distance;
}

function guideBot(car, index) {
  const { player, track, boost } = car.race;
  // Aim for a gentle weaving line, countering the same outward pull as a player.
  const bend = track.frame(player.distance + 1.5).turn;
  const pull = bend * player.speed ** 2 * track.pull * 0.31;
  const lane = Math.sin(player.distance * 0.055 + index * 2.4) * 1.7;
  car.steer = Math.max(-0.52, Math.min(0.52, (pull + (lane - player.lane) * 2.2) / 8.9));
  const pace = 12.3 + (index % 4) * 0.45 + 0.4 * Math.sin(car.race.time + index);
  car.brake = player.speed > pace && boost <= 0;
}

export function createMatch(courseId, roster) {
  const course = courses.find(entry => entry.id === courseId);
  if (!course) throw new RangeError('找不到指定的賽道');
  if (roster.length < 2 || roster.length > 6) throw new RangeError('連線競速需要 2 至 6 台車');
  const track = createTrack(course);
  // Give every kart the same start distance, independent pickups and an empty
  // collision list. Only the track geometry and item definitions are shared.
  const cars = roster.map(({ id, color, style, bot }, index) => {
    const race = createRace(track, { color, style, opponents: 0 });
    race.player.lane = (index % 2 ? 1 : -1) * (0.75 + 1.5 * Math.floor(index / 2));
    const events = ['tick'];
    return {
      id, race, bot, events, steer: 0, brake: false, dnf: false,
      sound: event => events.push(event),
    };
  });
  const coast = new Set();
  const brake = new Set(['brake']);
  let frame = -cars[0].race.countdown * hz;
  let pending = 0;
  let deadline = timeLimit;

  function input(id, controls) {
    const car = cars.find(entry => entry.id === id);
    if (!car || car.bot || !active(car) || !controls) return;
    const { steer, brake, boost } = controls;
    car.steer = Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0;
    car.brake = brake === true;
    if (boost === true) useBoost(car.race, car.sound);
  }

  function drop(id) {
    const car = cars.find(entry => entry.id === id);
    if (car) retire(car);
  }

  function advance(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    pending += Math.min(seconds * hz, deadline - frame);
    const ticks = Math.floor(pending + 1e-9);
    pending -= ticks;
    for (let step = 0; step < ticks && cars.some(active); step++) {
      for (const [index, car] of cars.entries()) {
        if (!active(car)) continue;
        // Count down in exact server frames to avoid an extra tick at zero.
        if (frame < 0) car.race.countdown = -frame / hz;
        else if (car.bot) guideBot(car, index);
        stepRace(car.race, car.brake ? brake : coast, dt, car.sound, car.steer);
        if (car.race.player.finish !== null) {
          deadline = Math.min(deadline, frame + 1 + finishWindow);
        }
      }
      frame++;
      if (frame >= deadline) cars.forEach(retire);
    }
  }

  function snapshot() {
    const order = [...cars].sort(compareCars);
    return {
      time: Math.max(0, frame / hz),
      countdown: Math.max(0, -frame / hz),
      cars: cars.map(car => {
        const { player, lap, lapStart, stars, boost, bump, flash, driftAngle, driftCharge, driftBoost, collected } = car.race;
        const { distance, lane, speed, sideSpeed, finish } = player;
        return {
          id: car.id, distance, lane, speed, sideSpeed, finish, rank: order.indexOf(car) + 1,
          lap, lapStart, stars, boost, bump, flash, driftAngle, driftCharge, driftBoost,
          collected: Array.from(collected, item => track.items.indexOf(item)),
          events: car.events.splice(0), dnf: car.dnf,
        };
      }),
    };
  }

  return { input, drop, advance, snapshot, get done() { return !cars.some(active); } };
}
