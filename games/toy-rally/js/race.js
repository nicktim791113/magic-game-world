import { CatmullRomCurve3, Vector3 } from '../lib/three.module.min.js';

export const courses = [
  {
    id: 'lounge', title: '客廳大迴圈', pace: 13.45, pull: 0.72,
    points: [[0,31],[26,31],[42,21],[44,-8],[34,-28],[9,-32],[-16,-24],[-36,-28],[-45,-11],[-43,17],[-26,31]],
  },
  {
    id: 'kitchen', title: '廚房甜甜圈', pace: 15, pull: 0.91,
    points: [[0,30],[25,31],[43,21],[43,7],[26,-6],[39,-22],[27,-33],[3,-24],[-25,-32],[-43,-23],[-36,-3],[-44,15],[-27,30]],
  },
  {
    id: 'bedroom', title: '臥室星光灣', pace: 16.3, pull: 1.04,
    points: [[0,32],[21,29],[34,32],[45,19],[29,4],[44,-16],[32,-31],[15,-20],[-5,-32],[-22,-22],[-39,-29],[-45,-12],[-27,6],[-39,23],[-24,32]],
  },
];

export const colors = [0xef3327, 0x04bed0, 0xffb017, 0x8258ee, 0x83ce26, 0xff669e, 0x2552bd, 0xffffff];
export const styles = ['sport', 'retro', 'rally'];
export const kartScale = 0.8;
// Keep the tyres inside the kerb, with a slightly forgiving body hitbox.
export const laneLimit = 4.95 - 0.83 * kartScale;
const kartLength = 2.38 * kartScale;
const kartWidth = 1.57 * kartScale;
const rivalLaneLimit = laneLimit - 0.32;
export const laps = 3;
export const driftBoostDuration = 0.9;
export const wrap = (value, length) => ((value % length) + length) % length;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

// Arc length keeps the kart speed independent of control point spacing.
export function createTrack(course) {
  const outline = new CatmullRomCurve3(course.points.map(([x, z]) => new Vector3(x, 0, z)), true);
  // Round bends over a two-road-width window so the inside curb cannot fold over itself.
  const span = outline.getLength();
  const points = Array.from({length: 100}, (_, i) => {
    const point = new Vector3();
    for (let offset = -10; offset <= 10; offset++) {
      point.add(outline.getPointAt(wrap(i / 100 + offset / span, 1)));
    }
    return point.multiplyScalar(1 / 21);
  });
  const spline = new CatmullRomCurve3(points, true);
  spline.arcLengthDivisions = 1400;
  const length = spline.getLength();
  const sample = distance => spline.getPointAt(wrap(distance, length) / length);
  function frame(distance) {
    const position = sample(distance);
    const tangent = sample(distance + 0.15).sub(sample(distance - 0.15)).normalize();
    const right = new Vector3(-tangent.z, 0, tangent.x);
    const turn = sample(distance + 2).add(sample(distance - 2)).addScaledVector(position, -2).dot(right) / 4;
    return { position, tangent, right, turn };
  }
  const items = [];
  for (let i = 0; i < 12; i++) {
    const distance = 12 + i * (length - 30) / 11;
    const lane = [-2.6, 0, 2.6, 0, -2.6, 2.6, 0, -2.6, 0, 2.6, -2.6, 0][i];
    if (i === 3 || i === 8) {
      items.push({ kind: 'pad', distance, lane });
    } else {
      items.push({ kind: 'star', distance, lane });
    }
  }
  return { ...course, frame, length, items };
}

export function createRace(track, { color = 0, style = 'sport', opponents = 5 } = {}) {
  const paintIndex = Number.isInteger(color) && colors[color] !== undefined ? color : 0;
  const styleIndex = Math.max(0, styles.indexOf(style));
  const rivals = Number.isInteger(opponents) ? clamp(opponents, 0, 5) : 5;
  // Stagger the two columns ahead of a fixed player start, even in practice.
  const drivers = Array.from({ length: rivals + 1 }, (_, index) => ({
    paint: colors[(paintIndex + index) % colors.length],
    style: styles[(styleIndex + index) % styles.length],
    distance: -11.4 + index * 2.1 * kartScale,
    lane: (index % 2 ? 1.65 : -1.65) * kartScale,
    speed: 0, sideSpeed: 0, finish: null,
  }));
  return {
    track, drivers, player: drivers[0], time: 0, countdown: 3, boost: 0,
    driftDir: 0, driftCharge: 0, driftAngle: 0, driftBoost: 0,
    stars: 0, bump: 0, flash: 0, rank: drivers.length, lap: 1, lapStart: 0, mode: 'countdown',
    collected: new Set(),
  };
}

export function cancelDrift(race) {
  race.driftDir = 0;
  race.driftCharge = 0;
}

export function useBoost(race, sound) {
  if (race?.mode !== 'racing' || race.stars !== 3 || race.boost > 0) return;
  cancelDrift(race);
  race.stars = 0;
  race.boost = 2.2;
  sound('turbo');
}

function updateDrift(race, turn, steer, brake, dt, sound) {
  const speed = race.player.speed;
  if (brake && race.driftBoost > 0) race.driftBoost = race.boost = 0;
  // Wide entry threshold, more forgiving once sliding. Only an inside turn
  // charges the tyres. Wiggling down a straight cannot earn a boost.
  if (brake || race.boost > 0 || speed < 9) {
    cancelDrift(race);
  } else if (race.driftDir && (turn * race.driftDir < 0.017 || steer * race.driftDir < 0.29)) {
    if (race.driftCharge === 1) {
      race.driftBoost = race.boost = driftBoostDuration;
      sound('driftBoost');
    }
    cancelDrift(race);
  } else {
    if (!race.driftDir && Math.abs(turn) >= 0.021 && steer * Math.sign(turn) >= 0.56) {
      race.driftDir = Math.sign(turn);
    }
    if (race.driftDir && race.driftCharge < 1) {
      race.driftCharge = Math.min(1, race.driftCharge + dt / 0.58);
      if (race.driftCharge === 1) sound('driftReady');
    }
  }
  const slip = race.driftDir * Math.min(1, race.driftCharge * 2.6);
  race.driftAngle += (slip - race.driftAngle) * (1 - Math.exp(-dt * 13));
}

function drivePlayer(race, input, dt, sound, steering) {
  const { player, track } = race;
  const { turn } = track.frame(player.distance);
  const brake = input.has('brake');
  const steer = Number(input.has('right')) - Number(input.has('left')) || steering;
  updateDrift(race, turn, steer, brake, dt, sound);
  const target = brake ? 0 : race.boost > 0 ? 23 : race.driftDir ? 15.5 : 16.6;
  player.speed += clamp(target - player.speed, -23 * dt, (race.boost > 0 ? 23 : 10) * dt);
  // Guided steering maintains a forward heading. Curve inertia pushes the kart
  // toward the outer rail, so steering through the inside of a bend pays off.
  const grip = brake ? 1.22 : 1;
  const slide = clamp(-turn * player.speed * player.speed * track.pull * 0.31, -6.6, 6.6);
  const centering = steer ? 0 : -player.lane * 0.32;
  // Keep the line through the burst too. The next corner can turn the
  // opposite way before a player has time to lift their finger.
  const sideTarget = race.driftDir || race.driftBoost > 0
    ? clamp((steer * 2.85 - player.lane) * 3.2 + slide * 0.36, -8, 8)
    : (steer * 8.9 * grip + slide + centering) * Math.min(1, player.speed / 5);
  player.sideSpeed += (sideTarget - player.sideSpeed) * (1 - Math.exp(-dt * (race.driftDir ? 6 : 9)));
  player.lane += player.sideSpeed * dt;
  if (Math.abs(player.lane) > laneLimit) {
    cancelDrift(race);
    player.lane = Math.sign(player.lane) * (laneLimit - 0.12);
    player.sideSpeed = -Math.sign(player.lane) * 5;
    if (race.bump <= 0) {
      player.speed *= 0.54;
      race.bump = 0.88;
      sound('bump');
    }
  }
  const before = player.distance;
  player.distance += dt * player.speed / clamp(1 - turn * player.lane, 0.8, 1.28);
  if (player.distance < 0) return;
  const round = Math.floor(player.distance / track.length);
  for (const item of track.items) {
    const at = item.distance + round * track.length;
    if (before >= at || player.distance < at) continue;
    if (item.kind === 'pad' && Math.abs(player.lane - item.lane) < 2) {
      cancelDrift(race);
      race.driftBoost = 0;
      race.boost = Math.max(race.boost, 1.12);
      sound('turbo');
    } else if (item.kind === 'star' && Math.abs(player.lane - item.lane) < 1.6 && race.stars < 3) {
      race.collected.add(item);
      race.stars++;
      race.flash = 0.4;
      sound('star');
    }
  }
  if (round >= race.lap && round < laps) {
    race.lap++;
    race.lapStart = race.time;
    race.collected.clear();
    sound('lap');
  }
}

function driveRivals(race, dt) {
  const { track, drivers } = race;
  for (let i = 1; i < drivers.length; i++) {
    const kart = drivers[i];
    if (kart.finish !== null) continue;
    const curve = track.frame(kart.distance + 2).turn;
    const lane = Math.sin(kart.distance * 0.062 + i * 2.4) * 2.35 + clamp(curve * 11, -0.85, 0.85);
    const catchUp = clamp((race.player.distance - kart.distance) * 0.045, -0.55, 2.5);
    let pace = track.pace + (i - 3) * 0.72 + catchUp + 0.87 * Math.sin(race.time * 1.35 + i);
    let side = lane;
    for (const other of drivers) {
      if (kart === other || other.finish !== null) continue;
      const gap = other.distance - kart.distance;
      const space = kart.lane - other.lane;
      if (gap > 0 && gap < 5 * kartScale && Math.abs(space) < 1.9 * kartScale) {
        side = other.lane + (other.lane > 0 ? -2.45 : 2.45) * kartScale;
        if (gap < 2.8 * kartScale) pace = Math.min(pace, other.speed * 0.93);
      }
    }
    kart.sideSpeed = clamp((side - kart.lane) * 2.7, -5, 5);
    kart.lane = clamp(kart.lane + kart.sideSpeed * dt, -rivalLaneLimit, rivalLaneLimit);
    kart.speed += clamp(pace - Math.min(2.7, Math.abs(curve) * 17) - kart.speed, -10 * dt, 8 * dt);
    kart.distance += kart.speed * dt;
    const beyond = kart.distance - track.length * laps;
    if (beyond >= 0) kart.finish = race.time - beyond / kart.speed;
  }
}

export function stepRace(race, input, dt, sound, steering = 0) {
  if (race.mode === 'countdown') {
    const old = Math.ceil(race.countdown);
    race.countdown = Math.max(0, race.countdown - dt);
    if (race.countdown === 0) race.mode = 'racing';
    if (Math.ceil(race.countdown) !== old) sound(race.countdown ? 'tick' : 'go');
    return;
  }
  if (race.mode !== 'racing') return;
  race.time += dt;
  for (const key of ['boost','driftBoost','bump','flash']) race[key] = Math.max(0, race[key] - dt);
  drivePlayer(race, input, dt, sound, steering);
  driveRivals(race, dt);
  const { player, drivers, track } = race;
  for (const kart of drivers.slice(1)) {
    if (kart.finish !== null || Math.abs(player.distance - kart.distance) >= kartLength) continue;
    const gap = player.lane - kart.lane;
    if (Math.abs(gap) >= kartWidth) continue;
    const sign = gap >= 0 ? 1 : -1;
    const separation = (kartWidth + 0.05 * kartScale) * sign;
    kart.lane = clamp(player.lane - separation, -laneLimit, laneLimit);
    player.lane = clamp(kart.lane + separation, -laneLimit, laneLimit);
    if (race.bump <= 0 && race.boost <= 0) {
      player.speed *= 0.92;
      race.bump = 0.28;
      sound('bump');
    }
  }
  const beyond = player.distance - track.length * laps;
  if (beyond >= 0) {
    player.finish = race.time - beyond / player.speed;
    race.time = player.finish;
    race.mode = 'finished';
    sound('finish');
  }
  race.rank = 1 + drivers.slice(1).filter(other => {
    if (player.finish !== null) return other.finish !== null && other.finish < player.finish;
    return other.distance > player.distance;
  }).length;
}
