// One set of simulation rules for the canvas and the headless regression runner.
// Distances are world pixels and time is in seconds. Positions are body centres.
export const STEP = 1 / 120;
export const STAGES = ['暖身', '巡航', '尖峰', '極限'];
export const HAZARDS = {
  'banana-peel': ['香蕉皮', '換道', 8.2],
  'trash-bag': ['垃圾袋', '減速', 9],
  'road-barrier': ['路障桶', '停車', 11],
  'oil-slick': ['加速油漬', '加速', 8.8]
};
const hazardTypes = Object.keys(HAZARDS);

// Type, aspect ratio, length, relative mass, cruising factor, steering time.
const fleet = [
  ['red-sedan', 3.48, 167, 1, 1.08, .29],
  ['yellow-taxi', 3.19, 163, 1.1, 1.02, .3],
  ['blue-bus', 4.02, 228, 3.2, .86, .44],
  ['orange-van', 2.78, 162, 1.45, .95, .34],
  ['purple-hatchback', 3.07, 147, .84, 1.13, .27],
  ['dump-truck', 2.43, 182, 3.5, .81, .43],
  ['cement-mixer', 2.25, 174, 3.8, .78, .46],
  ['tow-truck', 2.29, 170, 2.1, .91, .38],
  ['road-roller', 1.99, 149, 4.1, .72, .48],
  ['mobile-crane', 2.82, 205, 4.3, .75, .49]
];
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const approach = (now, next, limit) => now + clamp(next - now, -limit, limit);
const occupies = (c, lane) => c.lane === lane || (c.changing && c.from === lane);
const halfLength = (a, b) => .435 * (a.w + b.w);
const activeLane = (w, lane) => lane >= 0 && lane < w.lanes;

// Intersect the time intervals of overlap on each axis over one physics tick.
// Using previous and current positions catches diagonal corner contacts, too.
export function contact(a, b) {
  const dx = a.lastX - b.lastX, dy = a.lastY - b.lastY;
  const vx = a.x - b.x - dx, vy = a.y - b.y - dy;
  const rx = halfLength(a, b), ry = .36 * (a.h + b.h);
  let enter = 0, exit = 1;
  if (vx === 0) {
    if (Math.abs(dx) >= rx) return false;
  } else {
    const t = -dx / vx, span = rx / Math.abs(vx);
    enter = Math.max(enter, t - span);
    exit = Math.min(exit, t + span);
  }
  if (vy === 0) {
    if (Math.abs(dy) >= ry) return false;
  } else {
    const t = -dy / vy, span = ry / Math.abs(vy);
    enter = Math.max(enter, t - span);
    exit = Math.min(exit, t + span);
  }
  return enter < exit;
}

function timeToMeet(a, b) {
  const gap = (b.x - a.x) * a.dir - halfLength(a, b);
  const closing = (a.vx - b.vx) * a.dir;
  return gap > -halfLength(a, b) && closing > 0 ? Math.max(0, gap / closing) : Infinity;
}

export class TrafficWorld {
  constructor({ lanes = 3, speed = 1, challenge = false, seed = Date.now(), onEvent = null } = {}) {
    this.width = 1440;
    this.height = 810;
    this.lanes = clamp(Math.round(lanes) || 3, 2, 5);
    this.roadTop = 242;
    this.roadBottom = 706;
    this.laneHeight = 464 / this.lanes;
    this.speed = clamp(Number(speed) || 1, .5, 1.5);
    this.challenge = challenge;
    this.seed = seed >>> 0;
    this.onEvent = onEvent;
    this.time = this.tick = this.stage = this.city = 0;
    this.score = this.passed = this.combo = this.near = 0;
    this.danger = 0;
    this.over = false;
    this.reason = this.crash = null;
    this.cars = [];
    this.obstacles = [];
    this.warnings = [];
    this.nextId = 1;
    this.nextDrop = 4.5;
    this.nextSpawn = 1.05;
    this.nextConflict = 0;
    this.reservedLane = null;
    this.stats = { aiPasses: 0, brakes: 0, rejectedSpawns: 0, spawned: 0, blocked: 0,
      moves: 0, rescues: 0, cleared: 0, stuck: 0, swerves: 0, slowed: 0, boosted: 0 };
    const first = this.makeCar(0, 0, 1);
    first.x = first.lastX = 100;
    first.vx = first.cruise * .74;
    this.enter(first);
  }

  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  emit(name, source, strength = 1) {
    if (this.onEvent) this.onEvent(name, source, strength);
  }

  get multiplier() { return this.combo >= 12 ? 3 : this.combo >= 5 ? 2 : 1; }
  get obstacleLimit() { return this.challenge ? [1, 2, 3, 3][this.stage] : 0; }
  get minReaction() { return [1.85, 1.38, 1.12, .94][this.stage]; }
  get maxConflicts() { return Math.min(this.lanes, [1, 1, 2, 3][this.stage]); }

  center(lane) {
    if (lane < 0) return 191;
    if (lane >= this.lanes) return 757;
    return this.roadTop + (lane + .5) * this.laneHeight;
  }

  makeCar(index, lane, dir) {
    const [type, aspect, length, mass, bias, steering] = fleet[index];
    const w = Math.min(length, this.laneHeight * .76 * aspect);
    const x = dir > 0 ? -w / 2 : this.width + w / 2;
    const y = this.center(lane);
    const pace = 194 + 125 * Math.min(1, this.time / 105);
    const cruise = pace * this.speed * bias * (.93 + this.random() * .14);
    return { id: 0, type, w, h: w / aspect, mass, steering, lane, dir, x, y, lastX: x, lastY: y,
      from: lane, cruise, vx: dir * cruise * .83, accel: 0, distance: 0, progress: 1, turn: 0,
      changing: false, parked: false, stuck: false, braking: false, yielding: false, aiAfter: 0, warning: Infinity,
      effect: null, until: 0, nearIds: new Set(), threats: new Set(), dropped: false, brakeUntil: 0 };
  }

  enter(c) {
    c.id = this.nextId++;
    this.cars.push(c);
    this.stats.spawned++;
  }

  // Reserve both strips during a lane change. Test closing speed over the whole
  // manoeuvre, including cars about to cross the screen boundary.
  hasGap(c, lane, horizon, extra = 0) {
    for (const other of this.cars) {
      if (c === other || !occupies(other, lane)) continue;
      const dx = other.x - c.x;
      const relative = other.vx - c.vx;
      const nearest = relative ? clamp(-dx / relative, 0, horizon) : 0;
      if (Math.abs(dx + relative * nearest) < halfLength(c, other) + 15 + extra) return false;
    }
    return true;
  }

  canMove(c, delta) {
    if (this.over || !c || c.stuck || c.changing || Math.abs(delta) !== 1) return false;
    const target = c.lane + delta;
    if (target < -1 || target > this.lanes) return false;
    if (!activeLane(this, target)) {
      const stopX = c.x + c.vx * c.steering / 2;
      if (stopX < c.w * .42 || stopX > this.width - c.w * .42) return false;
      if (this.cars.some(other => occupies(other, target))) return false;
    }
    return this.hasGap(c, target, c.steering + .12);
  }

  steer(c, delta) {
    c.from = c.lane;
    c.lane += delta;
    c.turn = delta;
    c.parked = false;
    c.changing = true;
    c.progress = 0;
    c.aiAfter = this.time + 2;
  }

  move(id, delta) {
    const c = this.cars.find(car => car.id === id);
    if (!c || this.over) return false;
    if (!this.canMove(c, delta)) {
      this.stats.blocked++;
      this.emit('blocked', c);
      return false;
    }
    this.steer(c, delta);
    this.stats.moves++;
    this.emit('swipe', c);
    return true;
  }

  brake(id) {
    const c = this.cars.find(car => car.id === id);
    if (!c || this.over || c.parked || c.stuck || this.time < c.brakeUntil) return false;
    c.brakeUntil = this.time + .78;
    c.aiAfter = this.time + 1.25;
    this.emit('brake', c);
    return true;
  }

  // A new head-on conflict needs both visible time and an adjacent refuge.
  // Check again at entry: the player could have changed the traffic meanwhile.
  conflictCount() {
    let count = 0;
    for (const right of this.cars) {
      if (right.dir < 0) continue;
      for (const left of this.cars) {
        if (left.dir > 0 || right.x >= left.x || right.vx <= left.vx) continue;
        if (occupies(left, right.lane) || (right.changing && occupies(left, right.from))) count++;
      }
    }
    return count;
  }

  eligible(c) {
    let conflicts = this.conflictCount();
    for (const other of this.cars) {
      if (!occupies(other, c.lane)) continue;
      const gap = (other.x - c.x) * c.dir - halfLength(c, other);
      if (gap < 38) return false;
      if (other.dir === c.dir) {
        if (gap < 50 + c.cruise * .65 || other.stuck) return false;
        continue;
      }
      const closing = c.cruise + Math.max(Math.abs(other.vx), other.cruise);
      if (gap / closing < this.minReaction + .34 || other.stuck || other.changing) return false;
      if (this.time < this.nextConflict || other.warning < Infinity) return false;
      if (![1, -1].some(delta => this.safeRefuge(other, delta, .85))) return false;
      if (++conflicts > this.maxConflicts) return false;
    }
    return true;
  }

  // Fast routes need simultaneous warnings. A staggered second arrival may
  // already be too close by the time its warning expires.
  pairAllowed(a, b) {
    if (this.time < this.nextConflict || this.cars.some(c => occupies(c, a.lane))) return false;
    if (this.conflictCount() >= this.maxConflicts) return false;
    if (this.obstacles.some(o => o.lane === a.lane)) return false;
    if (this.width / (a.cruise + b.cruise) < this.minReaction + .36) return false;
    return [-1, 1].some(delta => {
      const lane = a.lane + delta;
      if (this.cars.some(c => occupies(c, lane)) || this.obstacles.some(o => o.lane === lane)) return false;
      return !this.warnings.some(w => w.car.lane === lane);
    });
  }

  safeRefuge(c, delta, seconds) {
    if (!this.canMove(c, delta)) return false;
    const lane = c.lane + delta;
    if (!activeLane(this, lane)) return true;
    if (!this.hasGap(c, lane, seconds + c.steering, 18)) return false;
    const travel = c.vx * (seconds + c.steering);
    for (const o of this.obstacles) {
      if (lane === o.lane && Math.abs(o.x - c.x - travel / 2) < Math.abs(travel) / 2 + c.w / 2 + 40) return false;
    }
    return !this.warnings.some(w => w.car.lane === lane && (w.partner || w.car.dir !== c.dir));
  }

  queue() {
    const density = Math.min(1, .11 + this.speed * .89);
    const max = Math.max(3, Math.round(([4, 6, 8, 10][this.stage] + this.lanes - 3) * density));
    const moving = this.cars.filter(c => !c.parked && !c.stuck).length;
    const reserved = this.warnings.reduce((sum, w) => sum + (w.partner ? 2 : 1), moving);
    if (reserved >= max) return;
    const lead = [1.12, .97, .84, .74][this.stage];
    // Avoid permanent one-way streams. Let one edge drain before presenting a
    // pair with access to the shoulder, even on fast two-lane roads.
    if (this.time > this.nextConflict + 6 && this.reservedLane === null) {
      const edge = this.random() < .5 ? 0 : this.lanes - 1;
      this.reservedLane = edge;
    }
    if (this.reservedLane !== null) {
      const lane = this.reservedLane;
      if (this.cars.some(c => c.lane === lane && c.stuck) ||
          this.cars.some(c => c.lane === (lane === 0 ? -1 : this.lanes))) {
        this.reservedLane = null;
      } else if (reserved + 2 <= max && !this.warnings.some(w => w.car.lane === lane)) {
        const a = this.makeCar(1, lane, 1);
        const b = this.makeCar(3, lane, -1);
        if (this.pairAllowed(a, b)) {
          this.warnings.push({ car: a, partner: b, due: this.time + lead, lead });
          this.emit('warning', a);
          return;
        }
      }
    }
    const index = Math.floor(this.random() * fleet.length);
    const start = Math.floor(this.random() * this.lanes * 2);
    const seekConflict = this.random() < [.48, .65, .8, .86][this.stage];
    let choice = null;
    for (let i = 0; i < this.lanes * 2; i++) {
      const slot = (start + i) % (this.lanes * 2);
      const lane = slot % this.lanes;
      if (lane === this.reservedLane) continue;
      if (this.warnings.some(w => w.car.lane === lane)) continue;
      const c = this.makeCar(index, lane, slot < this.lanes ? 1 : -1);
      if (!this.eligible(c)) continue;
      const conflict = this.cars.some(other => other.lane === lane && c.dir !== other.dir);
      if (!choice) choice = c;
      if (conflict === seekConflict) { choice = c; break; }
    }
    if (choice) {
      if (seekConflict && reserved + 2 <= max &&
          !this.cars.some(c => occupies(c, choice.lane))) {
        const other = this.makeCar(Math.floor(this.random() * fleet.length), choice.lane, -choice.dir);
        if (this.pairAllowed(choice, other)) {
          this.warnings.push({ car: choice, partner: other, due: this.time + lead, lead });
          this.emit('warning', choice);
          return;
        }
      }
      this.warnings.push({ car: choice, due: this.time + lead, lead });
      this.emit('warning', choice, .5);
    } else this.stats.rejectedSpawns++;
  }

  flow() {
    if (this.warnings.length && this.warnings[0].due <= this.time) {
      const {car: c, partner} = this.warnings.shift();
      if (partner && this.pairAllowed(c, partner)) {
        this.enter(c);
        this.enter(partner);
        this.reservedLane = null;
        this.nextConflict = this.time + [2.5, 1.55, .95, .68][this.stage];
      } else if (!partner && this.eligible(c)) {
        if (this.cars.some(other => other.lane === c.lane && c.dir !== other.dir)) {
          this.reservedLane = null;
          this.nextConflict = this.time + [2.5, 1.55, .95, .68][this.stage];
        }
        this.enter(c);
      } else this.stats.rejectedSpawns++;
    }
    if (this.time >= this.nextSpawn) {
      this.queue();
      const breath = this.time % 18 > 15 ? 1.42 : 1;
      this.nextSpawn = this.time + [1.55, 1.19, .91, .72][this.stage] * (.9 + this.random() * .2) * breath / Math.sqrt(this.speed);
    }
  }

  // Drivers yield to slower traffic. Opposing traffic is the dispatcher's
  // primary task. They brake for it, but cannot independently pick an escape.
  drive(c) {
    c.lastX = c.x;
    c.lastY = c.y;
    c.warning = Infinity;
    if (c.stuck || c.parked) return;
    if (c.effect && this.time >= c.until) c.effect = null;
    const oldSpeed = Math.abs(c.vx);
    const factor = c.effect === 'oil-slick' ? 1.44 : c.effect === 'trash-bag' ? .53 : 1;
    let target = c.cruise * factor;
    let pass = false;
    let nearest = Infinity;
    const brakingRate = 810 / Math.sqrt(c.mass);
    if (this.time < c.brakeUntil) target *= .35;
    for (const other of this.cars) {
      if (c === other || !occupies(other, c.lane)) continue;
      const gap = (other.x - c.x) * c.dir - halfLength(c, other);
      if (gap < -halfLength(c, other)) continue;
      if (other.dir !== c.dir) {
        const ttc = timeToMeet(c, other);
        if (ttc < 1.85 && !c.changing && !other.changing) c.threats.add(other.id);
        c.warning = Math.min(ttc, c.warning);
      } else if (gap < nearest) {
        nearest = gap;
        const frontSpeed = Math.abs(other.vx);
        // Limit closing speed by distance and by available stopping distance.
        const safeGap = Math.max(0, gap - 19);
        const safeSpeed = Math.sqrt(frontSpeed ** 2 + 2 * brakingRate * safeGap);
        target = Math.min(target, safeSpeed, frontSpeed + safeGap / .66);
        pass = gap < 125 && frontSpeed < c.cruise * .84;
      }
    }
    c.yielding = c.warning < 1.15 || (c.yielding && Number.isFinite(c.warning));
    if (c.yielding) target = Math.min(target, .6 * c.cruise);
    if (this.challenge && !c.changing) {
      for (const o of this.obstacles) {
        if (o.lane !== c.lane || o.source === c.id || o.holding) continue;
        const gap = (o.x - c.x) * c.dir - .435 * c.w;
        if (gap > 28 && gap < 180) {
          pass = true;
          target = Math.min(target, c.cruise * .77);
        }
      }
    }
    if (pass && this.time >= c.aiAfter && !c.changing && c.warning === Infinity &&
        c.x > 115 && c.x < this.width - 115 && this.stage > 0) {
      c.aiAfter = this.time + .38;
      for (const delta of [-1, 1]) {
        if (!activeLane(this, c.lane + delta) || !this.safeRefuge(c, delta, 1.6)) continue;
        if (this.cars.some(o => o.lane === c.lane + delta && o.dir !== c.dir)) continue;
        this.steer(c, delta);
        this.stats.aiPasses++;
        break;
      }
    }
    const parking = !activeLane(this, c.lane);
    if (parking) target = 0;
    // Bleed off the remaining velocity over the shoulder entry, without
    // teleporting a vehicle back into the viewport at the end of the turn.
    const rate = parking ? oldSpeed / Math.max(STEP, c.steering * (1 - c.progress))
      : target < oldSpeed ? brakingRate : 388 / Math.sqrt(c.mass);
    const speed = approach(oldSpeed, target, rate * STEP);
    c.accel = (speed - oldSpeed) / STEP;
    if (c.accel < -100 && !c.braking) this.stats.brakes++;
    c.braking = c.accel < -100;
    c.vx = speed * c.dir;
    const travel = (speed + oldSpeed) * .5 * STEP;
    c.x += travel * c.dir;
    c.distance += travel;
    if (!c.changing) return;
    c.progress = Math.min(1, c.progress + STEP / c.steering);
    const t = c.progress;
    c.y = this.center(c.from) + (this.center(c.lane) - this.center(c.from)) * t * t * (3 - 2 * t);
    if (t >= 1) {
      c.changing = false;
      c.turn = 0;
      c.from = c.lane;
      c.parked = !activeLane(this, c.lane);
      if (c.parked) {
        c.vx = c.accel = 0;
        c.braking = false;
        c.effect = null;
      }
    }
  }

  drop() {
    if (this.obstacles.length >= this.obstacleLimit || this.time < this.nextDrop) return;
    this.nextDrop = this.time + .4;
    const start = Math.floor(this.random() * this.cars.length);
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[(i + start) % this.cars.length];
      if (c.changing || c.parked || c.stuck || c.dropped || c.warning < 1.3) continue;
      const x = c.x - c.dir * (c.w / 2 + 27);
      if (x < 210 || x > this.width - 210 || this.obstacles.some(o => o.lane === c.lane)) continue;
      if (this.cars.some(other => other !== c && occupies(other, c.lane) &&
          Math.abs(other.x - x) < other.w / 2 + 62 + Math.max(Math.abs(other.vx), other.cruise) * 1.18)) continue;
      c.dropped = true;
      let type = hazardTypes[Math.floor(this.random() * hazardTypes.length)];
      if (type === 'road-barrier' && this.obstacles.filter(o => o.type === type).length >= this.lanes - 1) {
        type = 'trash-bag';
      }
      this.obstacles.push({ id: this.nextId++, lane: c.lane, x, y: c.y, age: 0, source: c.id,
        type, holding: 0, life: HAZARDS[type][2] });
      this.nextDrop = this.time + [5.8, 4.8, 3.7, 2.85][this.stage] * (.9 + this.random() * .25);
      break;
    }
  }

  clear(id) {
    const index = this.obstacles.findIndex(o => o.id === id);
    if (this.over || index === -1) return false;
    const [o] = this.obstacles.splice(index, 1);
    if (o.holding) {
      const c = this.cars.find(car => car.id === o.holding);
      if (c) c.stuck = false;
      this.stats.rescues++;
    }
    this.stats.cleared++;
    this.score += o.holding ? 2 : 1;
    this.emit(o.holding ? 'rescue' : 'clear', o);
    return true;
  }

  obstaclesStep() {
    this.drop();
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.holding) continue;
      o.age += STEP;
      if (o.age > o.life) { this.obstacles.splice(i, 1); continue; }
      if (o.age < .65) continue;
      for (const c of this.cars) {
        if (c.stuck || c.parked || c.id === o.source || Math.abs(c.y - o.y) > .36 * c.h + 16 ||
            Math.abs(c.x - o.x) > .435 * c.w + 18) continue;
        if (o.type === 'road-barrier') {
          c.stuck = true;
          c.vx = c.accel = 0;
          c.braking = true;
          c.changing = false;
          c.turn = 0;
          c.progress = 1;
          c.lane = c.from = o.lane;
          c.y = o.y;
          c.effect = null;
          o.holding = c.id;
          this.stats.stuck++;
        } else {
          this.obstacles.splice(i, 1);
          if (o.type === 'banana-peel') {
            const delta = [-1, 1].find(d => activeLane(this, c.lane + d) && this.safeRefuge(c, d, .7));
            if (delta) { this.steer(c, delta); this.stats.swerves++; }
            else c.brakeUntil = this.time + .78;
          } else {
            c.effect = o.type;
            c.until = this.time + 4.2;
            if (c.effect === 'oil-slick') this.stats.boosted++;
            else this.stats.slowed++;
          }
        }
        this.emit(o.type, c);
        break;
      }
    }
  }

  collisions() {
    for (let i = 0; i < this.cars.length; i++) {
      const a = this.cars[i];
      for (let j = i + 1; j < this.cars.length; j++) {
        const b = this.cars[j];
        if (Math.abs(a.x - b.x) > halfLength(a, b) + 16) continue;
        if (contact(a, b)) {
          this.over = true;
          this.reason = a.changing || b.changing ? 'side' : a.dir !== b.dir ? 'head-on' : 'rear-end';
          const lateral = ((a.y - a.lastY) - (b.y - b.lastY)) / STEP;
          const relative = Math.hypot(a.vx - b.vx, lateral);
          const impulse = relative * a.mass * b.mass / (a.mass + b.mass);
          this.crash = { a, b, relative, impulse, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          this.emit('crash', this.crash, clamp(impulse / 495, .28, 1));
          return;
        }
        if (a.dir === b.dir || a.parked || b.parked || a.nearIds.has(b.id)) continue;
        const avoided = a.threats.has(b.id) || b.threats.has(a.id);
        if (avoided && Math.abs(a.x - b.x) < halfLength(a, b) && Math.abs(a.y - b.y) < this.laneHeight * 1.06) {
          a.nearIds.add(b.id);
          this.near++;
          this.combo += 2;
          this.score += 2;
          this.emit('near', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
  }

  step() {
    if (this.over) return;
    this.time = ++this.tick * STEP;
    this.city = Math.floor(this.time / 35) % 5;
    const stage = this.time < 22 ? 0 : this.time < 52 ? 1 : this.time < 90 ? 2 : 3;
    if (stage !== this.stage) {
      this.stage = stage;
      this.emit('stage', null, stage);
    }
    this.flow();
    let danger = 0;
    for (const c of this.cars) {
      this.drive(c);
      danger = Math.max(danger, 1 - c.warning / 2.9);
    }
    this.danger = danger;
    if (this.challenge) this.obstaclesStep();
    this.collisions();
    if (this.over) return;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.dir > 0 ? c.x - c.w / 2 <= this.width : c.x + c.w / 2 >= 0) continue;
      this.cars.splice(i, 1);
      for (const other of this.cars) {
        other.nearIds.delete(c.id);
        other.threats.delete(c.id);
      }
      this.passed++;
      this.combo++;
      this.score += this.multiplier;
      this.emit('pass', c, this.multiplier);
    }
  }
}
