import { drawPest } from './tools.js';

// Targets are in the same object space as the four glass panes. The controller
// converts the pointer only once, so flipping a handle never changes a hit.
const targets = (rows, r) => rows.map(([x, y, kind]) => ({ x, y, kind, r }));
const litter = targets([[101, 552, 'trash'], [209, 378, 'sweet'], [323, 564, 'sweet'], [404, 302, 'trash']], 42);
const bugs = targets([[55, 355, 'bug'], [298, 236, 'spider'], [273, 501, 'bug']], 43);
const webs = targets([[94, 232, 'web'], [386, 469, 'web'], [146, 477, 'web']], 49);
const prints = targets([[153, 190], [427, 265], [319, 379], [54, 440], [231, 567], [240, 292]], 40);
const piles = targets([[90, 566], [291, 566], [190, 566], [393, 566]], 38);

const tau = 2 * Math.PI;
function dot(ctx, x, y, r, color, ry = r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, r, ry, 0, 0, tau);
  ctx.fill();
}

function bubble(ctx, x, y, r) {
  const light = ctx.createRadialGradient(x - r * .25, y - r * .34, .1, x, y, r);
  light.addColorStop(0, '#ecffffde');
  light.addColorStop(.55, '#9af4ff8f');
  light.addColorStop(.79, '#62d4edab');
  light.addColorStop(1, '#e3ffffee');
  dot(ctx, x, y, r, light);
  dot(ctx, x - r * .32, y - r * .41, r * .26, '#ffffff', r * .16);
  dot(ctx, x + r * .42, y + r * .45, r * .13, '#ffeff6');
}

function foam(ctx, p, n) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(p.x - 77, p.y - 79, 155, 158, 9);
  ctx.clip();
  ctx.fillStyle = '#a3effa47';
  ctx.fillRect(p.x - 78, p.y - 80, 156, 160);
  for (let i = 0; i < 39; i++) {
    const a = i * 2.4 + n * .7;
    const d = Math.sqrt(i) * 12;
    const x = p.x + Math.cos(a) * d;
    const y = p.y + Math.sin(a) * d;
    if (i < 18) dot(ctx, x, y, 23, '#edffff9e');
    bubble(ctx, x, y, 5 + (i * 7 + n) % 15);
  }
  ctx.restore();
}

function cleanTracks() {
  const dots = [];
  for (const y of [186, 379, 571]) {
    for (let x = 53; x <= 433; x += 10) dots.push({ x, y });
  }
  for (const x of [49, 240, 431]) {
    for (let y = 201; y < 561; y += 10) dots.push({ x, y });
  }
  return dots;
}

export function prepareWindow(scene, layer) {
  const paint = layer();
  paint.drawImage(scene.unfinished, 0, 0, 480, 854);
  const samples = cleanTracks();
  scene.coat = { ctx: paint, samples, total: samples.length };
  const soap = layer(1);
  scene.damage.forEach((p, i) => foam(soap, p, i));
  scene.soap = soap.canvas;
}

export function windowTargets(scene, step) {
  return [litter, bugs, webs, scene.damage, scene.dirt.samples, prints,
    scene.damage, piles, scene.pieces, scene.coat.samples][step] || [];
}

// The selected finish sits underneath a removable layer of unfinished wood.
// Track coverage only on the rails and dividers, never in the transparent sky.
export function brushFrame(scene, x, y) {
  const coat = scene.coat;
  const remaining = coat.samples.filter(p => (p.x - x) ** 2 + (p.y - y) ** 2 > 51 ** 2);
  if (remaining.length !== coat.samples.length) {
    coat.samples = remaining;
    const { ctx } = coat;
    ctx.globalCompositeOperation = 'destination-out';
    dot(ctx, x, y, 55, '#000');
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      dot(ctx, x + Math.cos(a) * 52, y + Math.sin(a) * 52, 4 + i % 4, '#000');
    }
  }
  return 1 - coat.samples.length / coat.total;
}

function wrapper(ctx, x, y, purple) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(purple ? -.34 : .24);
  ctx.shadowColor = '#3912079b';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 5;
  const red = purple ? '#b473ff' : '#ff6564';
  const dark = purple ? '#5e2989' : '#a8282c';
  const fill = ctx.createLinearGradient(0, -17, 0, 19);
  [red, '#fff5cc', red, dark].forEach((color, i) => fill.addColorStop(i / 3, color));
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.fillStyle = fill;
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(sign, 1);
    const tail = new Path2D('M12 -5L33 -15L30 -4L36 3L32 13L12 5Z');
    ctx.fill(tail);
    ctx.stroke(tail);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.roundRect(-20, -16, 40, 32, 10);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  ctx.fillStyle = '#fff2a5';
  for (const d of [-16, 0, 16]) {
    ctx.translate(d, 0);
    ctx.fill(new Path2D('M4 -18L10 -18L-4 18L-10 18Z'));
    ctx.translate(-d, 0);
  }
  ctx.restore();
}

function footprint(ctx, p, i) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate([.51, -.36, 1.38, -.5, .17, -.13][i]);
  const stain = '#804021b8';
  for (let k = 0; k < 21; k++) {
    const d = 14 + (k * 7) % 12;
    dot(ctx, Math.cos(k * 4) * d, Math.sin(k * 4) * d, 1 + k % 3, stain);
  }
  for (const [x, y, r] of [[0, 6, 12], [-14, -5, 5], [-6, -14, 5], [6, -14, 5], [14, -5, 5]]) {
    dot(ctx, x, y + 1.5, r + 1, '#ffe0a37d', r * .94);
    dot(ctx, x, y, r, '#68361f', r * .94);
    dot(ctx, x - 1, y - 2, r * .49, '#91502b', r * .35);
  }
  ctx.restore();
}

function chips(ctx, p, progress) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const size = 1 - progress;
  ctx.scale(size, size);
  dot(ctx, 0, 7, 36, '#632d2452', 8);
  for (let n = 0; n < 7; n++) {
    ctx.save();
    ctx.translate(-25 + n * 8, Math.sin(n * 3.6) * 7);
    ctx.rotate(n * 1.8 + progress * 5);
    const chip = new Path2D('M-8 6 L-3 -12 L8 -3 L6 8Z');
    ctx.fillStyle = n % 2 ? '#57cde1' : '#b4f2ff';
    ctx.fill(chip);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#296780';
    ctx.stroke(chip);
    dot(ctx, -2, -3, 2, '#fff');
    ctx.restore();
  }
  ctx.restore();
}

function sunlight(ctx, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const sky = ctx.createLinearGradient(115, 204, 345, 540);
  sky.addColorStop(0, '#fffad580');
  sky.addColorStop(1, '#fffadc00');
  ctx.fillStyle = sky;
  ctx.fill(new Path2D('M98 201L123 201L346 574L239 574ZM137 201L143 201L405 550L378 550Z'));
  ctx.restore();
  for (let i = 0; i < 2; i++) {
    const phase = t * 1.5 + i * 3;
    ctx.save();
    ctx.translate((i ? 350 : 143) + Math.cos(phase) * 39, (i ? 298 : 458) + Math.sin(phase * 2) * 24);
    ctx.rotate(Math.sin(phase) * .45);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * (.69 + Math.sin(t * 11) * .3), 1);
      const wing = new Path2D('M0 1 C7 -19 23 -13 11 0 C20 10 8 15 0 2 Z');
      ctx.fillStyle = i ? '#ff9c24' : '#ff77b2';
      ctx.strokeStyle = '#7f362e';
      ctx.lineWidth = 1.7;
      ctx.fill(wing);
      ctx.stroke(wing);
      dot(ctx, 8, -6, 3, '#fff0b3');
      ctx.restore();
    }
    dot(ctx, 0, 0, 2, '#633121', 6);
    ctx.restore();
  }
}

// A short exit animation keeps the effect attached to the thing just touched.
// Nothing here advances the game. Only actual hits change the cleared set.
export function drawWindowLayers(ctx, scene, play, t) {
  const step = play.before ? 0 : play.step;
  const hits = play.before ? new Map() : play.hits;
  const since = i => hits.has(i) ? play.age - hits.get(i) : Infinity;
  const gone = i => play.cleared.has(i) && !play.before;

  if (step === 10) return sunlight(ctx, t);
  if (step <= 5) prints.forEach((p, i) => {
    if (step < 5 || !gone(i)) footprint(ctx, p, i);
  });
  if (step <= 4) {
    ctx.globalAlpha = .91;
    ctx.drawImage(play.before ? scene.originalDirt : scene.dirt.image, 0, 0);
    ctx.globalAlpha = 1;
    if (step === 3) scene.damage.forEach((p, i) => {
      if (!gone(i)) return;
      const size = Math.min(1, since(i) * 3.8);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(size, size);
      ctx.drawImage(scene.soap, p.x - 78, p.y - 79, 156, 158, -78, -79, 156, 158);
      ctx.restore();
    });
  }
  if (step <= 2) webs.forEach((p, i) => {
    const s = step === 2 && gone(i) ? Math.max(0, 1 - since(i) * 4) : 1;
    if (s) {
      dot(ctx, p.x, p.y, 45 * s, '#5426163d');
      drawPest(ctx, 'web', p.x, p.y, 113 * s, t);
    }
  });
  if (step <= 1) bugs.forEach((p, i) => {
    const move = step === 1 && gone(i) ? Math.min(1, since(i) * 2.6) : 0;
    const x = p.x + Math.sin(t * 2 + i) * 5 + (p.x > 240 ? 245 : -130) * move;
    drawPest(ctx, p.kind, x, p.y - Math.sin(move * Math.PI) * 48, 67 * (1 - move * .65), t);
  });
  if (!step) litter.forEach((p, i) => {
    if (gone(i)) return;
    if (p.kind === 'sweet') wrapper(ctx, p.x, p.y, i === 1);
    else drawPest(ctx, p.kind, p.x, p.y, 74, t);
  });
  if (step === 6 || step === 7) piles.forEach((p, i) => {
    if (step === 6 && !gone(i)) return;
    const progress = Math.min(1, since(i) * 3.3);
    if (step === 7) {
      if (!gone(i)) return chips(ctx, p, 0);
      const end = play.hitPoint;
      if (progress < 1 && end) chips(ctx, {
        x: p.x + (end.x - p.x) * progress,
        y: p.y + (end.y - p.y) * progress - Math.sin(progress * Math.PI) * 22,
      }, progress);
    } else {
      const start = scene.damage[i];
      chips(ctx, { x: p.x + (start.x - p.x) * (1 - progress),
        y: start.y + (p.y - start.y) * progress ** 2 }, 0);
    }
  });
}
