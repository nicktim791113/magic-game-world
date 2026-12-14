import { STAGES, HAZARDS, clamp } from './traffic.js';

export const scenes = ['蔚藍海灣', '金色港橋', '晚霞都會', '星光港區', '晨霧山城'];
export const clock = seconds => [Math.floor(seconds / 60), Math.floor(seconds % 60)]
  .map(n => String(n).padStart(2, '0')).join(':');

const navy = '#092951';
const yellow = '#ffdf44';
const dangerRed = '#f33d32';
const white = '#fffdf6';
const tau = Math.PI * 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function rect(ctx, x, y, w, h, radius, fill, line = null) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}
function text(ctx, label, x, y, size, color = white, align = 'center', maxWidth) {
  ctx.font = '900 ' + size + 'px Highway, "Microsoft JhengHei", sans-serif';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (maxWidth) ctx.fillText(label, x, y, maxWidth);
  else ctx.fillText(label, x, y);
}
function ellipse(ctx, x, y, a, b, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, a, b, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}
function obstacle(ctx, o, time) {
  ctx.save();
  ctx.translate(o.x, o.y);
  const pulse = reduced.matches ? .5 : .5 + .5 * Math.sin(time * 7);
  const armed = o.age >= .65;
  const ring = o.holding ? '#ff5339' : armed ? yellow : white;
  ellipse(ctx, 0, 5, 34, 30, '#001334a8');
  ellipse(ctx, 0, 0, 30, 30, '#092950e6');
  ctx.lineWidth = 4;
  ctx.strokeStyle = ring;
  ctx.beginPath();
  ctx.arc(0, 0, 31 + pulse * 2, -Math.PI / 2, tau * (o.holding ? 1 : 1 - o.age / o.life) - Math.PI / 2);
  ctx.stroke();
  if (!armed) ctx.scale(.8 + o.age * .3, .8 + o.age * .3);
  if (o.type === 'road-barrier') {
    rect(ctx, -21, 13, 42, 7, 3, '#f26411');
    const barrel = ctx.createLinearGradient(-16, 0, 16, 0);
    barrel.addColorStop(0, '#ba3211');
    barrel.addColorStop(.34, '#ffae21');
    barrel.addColorStop(1, '#ee460f');
    rect(ctx, -15, -20, 30, 36, 5, barrel);
    for (const y of [-13, 2]) rect(ctx, -16, y, 32, 7, 2, white);
    ellipse(ctx, 0, -19, 14, 3, '#ffca73');
  } else if (o.type === 'banana-peel') {
    ctx.rotate(-.28);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff9d03';
    ctx.fillStyle = yellow;
    ctx.beginPath();
    ctx.moveTo(-4,-20);
    ctx.quadraticCurveTo(-2, 8, -23, 11);
    ctx.quadraticCurveTo(-12, 17, -4, 9);
    ctx.lineTo(-3, 21);
    ctx.lineTo(7, 8);
    ctx.quadraticCurveTo(20, 15, 23, 5);
    ctx.quadraticCurveTo(4, 6, 2, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    rect(ctx,-5,-22,8,5,2,'#c38939');
  } else if (o.type === 'trash-bag') {
    rect(ctx,-9,-22,18,9,4,'#859ab4');
    ellipse(ctx,0,3,19,17,'#385271');
    ellipse(ctx,-4,1,14,14,'#778ca3');
    ellipse(ctx,-10,-3,4,6,'#c1dbeb');
    rect(ctx,-8,-15,16,4,2,'#ff6b44');
  } else {
    const oil = ctx.createRadialGradient(-5,-3,1,0,0,24);
    oil.addColorStop(0,'#171354');
    oil.addColorStop(.5,'#5e5dff');
    oil.addColorStop(.82,'#36fdf0');
    oil.addColorStop(1,'#c3ffff');
    ellipse(ctx,0,3,24,14,oil);
    ellipse(ctx,11,-12,6,5,'#4bf6fd');
    ellipse(ctx,-7,-3,6,2,white);
  }
  ctx.restore();
}

function edge(ctx, warning, car, time) {
  const size = 48;
  const urgent = Boolean(warning.partner);
  ctx.save();
  ctx.translate(car.dir > 0 ? 0 : 1440, car.y);
  ctx.scale(car.dir, 1);
  const glow = ctx.createLinearGradient(0, 0, 135, 0);
  glow.addColorStop(0, '#ef362de8');
  glow.addColorStop(1, '#ef362d00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, -size, 135, 2 * size);
  const phase = reduced.matches ? .5 : (time * 2.8) % 1;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === 2 && urgent ? yellow : white;
    const x = 10 + 18 * i + 9 * phase;
    ctx.beginPath();
    ctx.moveTo(x,-15);
    ctx.lineTo(x+10,-15);
    ctx.lineTo(x+22,0);
    ctx.lineTo(x+10,15);
    ctx.lineTo(x,15);
    ctx.lineTo(x+12,0);
    ctx.fill();
  }
  ctx.fillStyle = yellow;
  ctx.fillRect(0, 28, 86 * clamp((warning.due - time) / warning.lead, 0, 1), 4);
  ctx.restore();
}

function drawStatus(ctx, c, chosen, time) {
  const risk = c.warning < 2.65 && !c.changing;
  if (chosen || risk) {
    const color = risk ? '#ff6749' : yellow;
    const side = c.w * .5 + 8, top = c.h * .5 + 8;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.lineCap = 'round';
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dx * (side - 17), dy * top);
      ctx.lineTo(dx * side, dy * top);
      ctx.lineTo(dx * side, dy * (top - 12));
      ctx.lineWidth = 7;
      ctx.strokeStyle = navy;
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    if (chosen) {
      ctx.fillStyle = yellow;
      ctx.beginPath();
      ctx.moveTo(-10, -top - 10);
      ctx.lineTo(10, -top - 10);
      ctx.lineTo(0, -top + 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const label = c.stuck ? '點桶放行' : c.parked ? '停靠' : risk ? '!' : c.effect ? HAZARDS[c.effect][1] : '';
  if (!label) return;
  const w = Math.max(35, label.length * 19 + 17);
  const x = clamp(c.x + (chosen && risk ? c.dir * 37 : 0), w/2+2, 1438-w/2);
  const y = c.y - c.h * .5 - 10;
  rect(ctx, x - w / 2, y - 15, w, 30, 14, risk || c.stuck ? dangerRed : navy, white);
  text(ctx, label, x, y - 1, 17);
}

function hud(ctx, world) {
  const extra = world.combo >= 1000 || world.score >= 10000 ? 94 : 0;
  rect(ctx, 17, 15, 313 + extra, 57, 17, '#072850ee', white);
  text(ctx, '得分', 39, 42, 18, '#a9dcff', 'left');
  text(ctx, world.score, 93, 41, 30, white, 'left', 95 + extra / 2);
  text(ctx, '×' + world.multiplier, 220 + extra / 2, 41, 24, yellow);
  text(ctx, '連擊 ' + world.combo, 307 + extra, 42, 15, white, 'right', 63 + extra / 2);
  rect(ctx, 545, 15, 350, 56, 17, '#072850ed', white);
  text(ctx, clock(world.time), 601, 41, 22, white, 'center', 99);
  text(ctx, scenes[world.city], 723, 42, 20, '#c2e5ff');
  rect(ctx, 800, 23, 85, 40, 12, world.stage === 3 ? dangerRed : yellow);
  text(ctx, STAGES[world.stage], 842, 41, 21, world.stage === 3 ? white : navy);
}

export class Display {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scenery = new window.TrafficScenery();
    this.reset();
  }
  reset() {
    this.effects = [];
    this.crashAge = 0;
    this.force = 0;
  }
  event(name, c, strength, world) {
    if (name === 'crash') {
      this.force = strength;
      const count = reduced.matches ? 7 : 38;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * tau, speed = (100 + Math.random() * 480) * strength;
        this.effects.push({ x: c.x, y: c.y, smoke: i % 4 === 0,
          dx: speed * Math.cos(angle), dy: speed * Math.sin(angle) - 90, age: 0, life: .35 + Math.random() * .48 });
      }
      return;
    }
    if (name === 'swipe' || name === 'warning') return;
    const label = { blocked: c?.stuck ? '先點路障桶' : '空間不足', clear: '清除 +1', rescue: '放行 +2',
      near: '擦身 +2', pass: '+' + world.multiplier, stage: STAGES[world.stage], brake: '煞車' }[name] || HAZARDS[name]?.[1];
    if (!label || this.effects.length > 28) return;
    this.effects.push({ label, x: clamp(c?.x ?? 720, 80, 1360), y: c?.y ?? 133,
      age: 0, life: name === 'stage' ? 1.25 : .85, warn: name === 'blocked' });
  }
  draw(world, selected, dt) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.canvas.width / 1440, 0, 0, this.canvas.height / 810, 0, 0);
    if (world.crash) {
      this.crashAge += dt;
      const shake = this.force * Math.max(0, 1 - this.crashAge * 3);
      if (!reduced.matches) ctx.translate(shake * Math.sin(this.crashAge * 98) * 7, 0);
    }
    this.scenery.drawRoad(ctx, world);
    for (const w of world.warnings) {
      edge(ctx, w, w.car, world.time);
      if (w.partner) edge(ctx, w, w.partner, world.time);
    }
    for (const o of world.obstacles) if (!o.holding) obstacle(ctx, o, world.time);
    for (const c of world.cars) {
      let car = c;
      if (world.crash && !reduced.matches && (world.crash.a === c || world.crash.b === c)) {
        const recoil = (1 - Math.exp(-8 * this.crashAge)) * this.force * 26 / Math.sqrt(c.mass);
        const other = world.crash.a === c ? world.crash.b : world.crash.a;
        const side = world.reason === 'side' && Math.abs(c.y - other.y) > .16 * (c.h + other.h);
        const dx = Math.sign(c.x - other.x) * recoil * (side ? .35 : 1);
        const dy = side ? Math.sign(c.y - other.y) * recoil * .65 : 0;
        car = { ...c, x: c.x + dx, y: c.y + dy, braking: true, accel: -450 };
      }
      this.scenery.drawCar(ctx, world, car);
      if (!world.over) drawStatus(ctx, c, c.id === selected, world.time);
    }
    for (const o of world.obstacles) if (o.holding) obstacle(ctx, o, world.time);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      if (e.age >= e.life) { this.effects.splice(i, 1); continue; }
      const t = e.age / e.life;
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      if (e.label) {
        const w = e.label.length * 23 + 28, y = e.y - 16 - t * 45;
        rect(ctx, e.x-w/2, y-20, w, 40, 12, e.warn ? dangerRed : navy);
        text(ctx,e.label,e.x,y-2,22,e.warn ? white : yellow);
      } else if (e.smoke) {
        ellipse(ctx, e.x + e.dx * .14 * t, e.y - t * 98, 14 + 25 * t, 14 + 25 * t, '#dbe9f475');
      } else {
        const x = e.x + e.dx * e.age, y = e.y + e.dy * e.age + 310 * e.age ** 2;
        ctx.strokeStyle = i % 3 ? yellow : '#ff6a2d';
        ctx.lineWidth = 5 * (1 - t);
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x - e.dx * .05, y - (e.dy + 620 * e.age) * .05);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    hud(ctx, world);
    ctx.restore();
  }
}
