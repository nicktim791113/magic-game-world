import { levels, rooms, styles } from './levels.js';
import { drawPest, drawTool, drawWorkingTool } from './tools.js';
import { prepareWindow, windowTargets, drawWindowLayers } from './window.js';

export const W = 480;
export const H = 854;
export const sceneTop = 51;
export const tray = { x: 73, y: 775 };
// Keep furniture round on taller phones while the controls keep their anchors.
export const closeY = (y, scale) => 377 + (y - 377) * scale;
const art = {};
const tau = Math.PI * 2;
const panes = [
  { x: 75, y: 211 }, { x: 250, y: 211 },
  { x: 75, y: 390 }, { x: 250, y: 390 },
];
const paneW = 155;
const paneH = 158;
const surfaceSize = 390;

export async function loadArt() {
  const names = ['items', 'view', 'frame', ...rooms.flatMap(room => [room.art, room.mess])];
  await Promise.all(names.map(name => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = () => reject(new Error('圖片載入失敗 ' + name));
    art[name] = image;
    image.src = './art/' + name + '.webp';
  })));
}

// Cache the static artwork at double resolution. Only the small moving parts
// and the brush strokes need to be drawn on every animation frame.
function layer(scale = 2) {
  const image = document.createElement('canvas');
  image.width = W * scale;
  image.height = H * scale;
  const ctx = image.getContext('2d');
  ctx.scale(scale, scale);
  return ctx;
}

function box(ctx, x, y, width, height, radius, fill, edge, line = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = line;
    ctx.stroke();
  }
}

function disk(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

function gradient(ctx, y, height, colors) {
  const fill = ctx.createLinearGradient(0, y, 0, y + height);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

export function sparkle(ctx, x, y, r, color = '#fff8ac') {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const size = i % 2 ? r * .28 : r;
    ctx.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size * 1.16);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function sprig(ctx, x, y, style, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.shadowColor = '#48210a87';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 3;
  if (style === 2) {
    sparkle(ctx, 0, 0, 20, '#ffcf40');
    sparkle(ctx, -1, -2, 11, '#fff9b3');
  } else if (style === 1) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(9 * dir, -1, 8, 15, .76 * dir, 0, tau);
      ctx.fillStyle = dir === 1 ? '#76ba32' : '#b9e948';
      ctx.fill();
    }
    disk(ctx, 0, 7, 6, '#ffb22b');
  } else {
    for (let i = 0; i < 7; i++) {
      ctx.rotate(tau / 7);
      disk(ctx, 0, 12, 7, '#fffbdd');
    }
    disk(ctx, 0, 0, 8, '#ed961a');
    disk(ctx, -1, -2, 6, '#ffd32e');
  }
  ctx.restore();
}

export function roomRegion(index, slot) {
  const [upper, divider, lower, floor] = rooms[index].split;
  const mid = slot < 2 ? upper : lower;
  const left = slot % 2 ? mid : 0;
  const top = slot < 2 ? 0 : divider;
  const bottom = slot < 2 ? divider : floor;
  return { x: left, y: top + sceneTop, w: slot % 2 ? W - mid : mid, h: bottom - top };
}

export function roomArt(index, saved) {
  const room = rooms[index];
  const clean = art[room.art];
  const dirty = art[room.mess];
  const ctx = layer();
  const floor = room.split[3];
  const slots = levels.slice(index * 4, index * 4 + 4);
  const count = slots.filter(level => level.id in saved).length;
  const base = count === 4 ? clean : dirty;
  ctx.drawImage(base, 0, sceneTop, W, 720);
  // Extend the wooden beam and floor into the portrait controls.
  ctx.drawImage(base, 0, 0, base.width, 35, 0, 0, W, sceneTop + 1);
  ctx.drawImage(base, 0, base.height - 40, base.width, 40, 0, sceneTop + 719, W, H - sceneTop - 719);
  for (let i = 0; i < 4; i++) {
    const level = slots[i];
    if (!(level.id in saved)) continue;
    const { x, y, w, h } = roomRegion(index, i);
    if (count !== 4) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      const cuts = room.floorCuts;
      ctx.rect(cuts[i], sceneTop + floor, cuts[i + 1] - cuts[i], 720 - floor);
      ctx.clip();
      ctx.drawImage(clean, 0, sceneTop, W, 720);
      ctx.restore();
    }
    const [px, py] = level.pin;
    const choice = saved[level.id];
    if (level.id === 'window') {
      // Colour only the wooden trim; the garden and the curtains stay sunlit.
      ctx.save();
      ctx.translate(0, sceneTop);
      ctx.beginPath();
      ctx.moveTo(110, 88);
      ctx.lineTo(207, 88);
      ctx.lineTo(211, 117);
      ctx.quadraticCurveTo(155, 102, 106, 117);
      ctx.closePath();
      ctx.rect(150, 111, 14, 190);
      ctx.rect(72, 196, 170, 13);
      ctx.rect(74, 297, 164, 13);
      ctx.rect(74, 310, 164, 20);
      ctx.clip();
      if (choice) {
        ctx.globalCompositeOperation = 'color';
        ctx.fillStyle = styles[choice].color;
        ctx.fillRect(0, 0, W, 360);
      }
      ctx.restore();
      sprig(ctx, 157, sceneTop + 101, choice, 10);
    } else {
      sprig(ctx, px + 35, py + sceneTop - 48, choice, 14);
    }
  }
  ctx.fillStyle = gradient(ctx, 0, 140, ['#5e250cb3', '#71300e00']);
  ctx.fillRect(0, 0, W, 140);
  return ctx.canvas;
}

export function animateRoom(ctx, index, saved, t) {
  levels.slice(index * 4, index * 4 + 4).forEach((level, slot) => {
    const [px, py] = level.pin;
    const y = py + sceneTop;
    if (level.id in saved) {
      sparkle(ctx, px - 34, y - 72, 6 + Math.sin(t * 2 + slot) * 3, '#fffde4');
    } else {
      const x = px + Math.sin(t * .85 + slot * 5) * 22;
      drawPest(ctx, slot % 2 ? 'spider' : 'bug', x - 23, y - 62 + Math.cos(t * 2 + slot) * 8, 35, t);
    }
  });
}

function closeBackground(index) {
  const ctx = layer();
  const room = art[rooms[index].art];
  if ('filter' in ctx) {
    ctx.filter = 'blur(21px) saturate(.76)';
    ctx.drawImage(room, -44, -60, 568, 974);
    ctx.filter = 'none';
  } else {
    // WebKit versions without canvas filters still need a quiet backdrop.
    const thumb = layer(1 / 32);
    thumb.drawImage(room, 0, 0, thumb.canvas.width, thumb.canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(thumb.canvas, -44, -60, 568, 974);
  }
  ctx.fillStyle = gradient(ctx, 0, H, ['#652413bc', '#ffdc938f', '#fbd08ead', '#572410c7']);
  ctx.fillRect(0, 0, W, H);
  // Wooden workbench underneath the tools.
  box(ctx, -12, 710, 504, 174, 24, gradient(ctx, 710, 150, ['#ffe89a', '#dc904c', '#bb602f']), '#8e411e', 5);
  for (let i = 0; i < 16; i++) {
    const y = 718 + i * 9;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i) * 13, 320, y - 14, W, y + Math.cos(i) * 7);
    ctx.strokeStyle = i % 6 === 0 ? '#773e242b' : '#ffdb883a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  return ctx.canvas;
}

// On engines without canvas filters, apply the swatch in colour blend mode
// on a separate layer and mask it to the original silhouette.
function recolor(ctx, style, angle, draw) {
  if (style == null || !angle) return draw();
  const color = styles[style].color;
  if (style !== 0 && 'filter' in ctx) {
    ctx.filter = 'hue-rotate(' + angle + 'deg) saturate(.79)';
    draw();
    ctx.filter = 'none';
    return;
  }
  draw();
  const tinted = layer();
  tinted.drawImage(ctx.canvas, 0, 0, W, H);
  tinted.globalCompositeOperation = 'color';
  tinted.fillStyle = color;
  tinted.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.drawImage(tinted.canvas, 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

function windowFrame(style) {
  const ctx = layer();
  // Nine-slice both sashes and the outside trim around the four hit areas.
  const sourceX = [0, 199, 589, 665, 1052, 1254];
  const sourceY = [0, 182, 560, 635, 1008, 1254];
  const destX = [15, 75, 230, 250, 405, 465];
  const destY = [158, 211, 369, 390, 548, 603];
  recolor(ctx, style, [0, 121, -121][style], () => {
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        ctx.drawImage(art.frame,
          sourceX[x], sourceY[y], sourceX[x + 1] - sourceX[x], sourceY[y + 1] - sourceY[y],
          destX[x], destY[y], destX[x + 1] - destX[x], destY[y + 1] - destY[y]);
      }
    }
  });
  if (style === null) {
    // Unpainted timber is slightly weathered. Leave glass colours intact.
    const wood = layer();
    wood.drawImage(ctx.canvas, 0, 0, W, H);
    wood.globalCompositeOperation = 'color';
    wood.fillStyle = '#be8655';
    wood.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(wood.canvas, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  for (const { x, y } of panes) {
    ctx.save();
    box(ctx, x - 1, y - 1, paneW + 2, paneH + 2, 6);
    ctx.clip();
    ctx.drawImage(art.view, 73, 209, 334, 341);
    ctx.restore();
    box(ctx, x - 1, y - 1, paneW + 2, paneH + 2, 6, null, styles[style ?? 0].dark, 2);
  }
  if (style !== null) sprig(ctx, 240, 188, style, 18);
  return ctx.canvas;
}

function furniture(level, style = null) {
  const ctx = layer();
  const { sprite, rect } = level;
  const { x, y, w, h } = rect;
  // Apply the new hue relative to the original body colour of each furnishing.
  const originalHue = { clock: 175, chair: 8, chest: 82, fridge: 170, oven: 7, bed: 212 };
  const hue = originalHue[level.id] ?? 30;
  const draw = () => ctx.drawImage(art.items, ...sprite, x, y, w, h);
  const angle = style == null || (style === 0 && hue < 60) ? 0 : [35, 155, 280][style] - hue;
  recolor(ctx, style, angle, draw);
  if (style != null && level.id === 'fox') {
    // Paint just the frame. Keep the little fox in its original colours.
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + .15 * w, y + .19 * h, .70 * w, .659 * h, 19);
    ctx.clip();
    draw();
    ctx.restore();
  }
  // Suppress the faint rectangular matte around each atlas cell while
  // preserving a soft antialiased silhouette for the cast shadow.
  ctx.globalCompositeOperation = 'destination-in';
  draw();
  draw();
  ctx.globalCompositeOperation = 'source-over';
  return ctx.canvas;
}

function glass(ctx, pane, cracked, index) {
  ctx.save();
  ctx.translate(pane.x, pane.y);
  box(ctx, 2, 2, paneW - 4, paneH - 4, 10, gradient(ctx, 0, 160,
    cracked ? ['#53a5b9a8', '#cadaec62', '#6b9caca8'] : ['#94edf05c', '#ffffff00', '#78f0ec33']), '#fffce2cb', 2);
  ctx.clip();
  ctx.fillStyle = cracked ? '#fffce427' : '#ffffff61';
  for (const left of [92, 134]) {
    const width = left === 92 ? 27 : 8;
    ctx.beginPath();
    ctx.moveTo(left, 0);
    ctx.lineTo(left + width, 0);
    ctx.lineTo(left - 115 + width, 158);
    ctx.lineTo(left - 115, 158);
    ctx.fill();
  }
  if (cracked) {
    ctx.translate(72 + (index % 2) * 12, 84 - index * 5);
    ctx.rotate(index * 1.41);
    const crack = new Path2D();
    for (let i = 0; i < 7; i++) {
      const a = tau * i / 7;
      const ray = (d, offset) => [Math.cos(a) * d - Math.sin(a) * offset, Math.sin(a) * d + Math.cos(a) * offset];
      crack.moveTo(0, 0);
      crack.lineTo(...ray(17, 5));
      crack.lineTo(...ray(32, -4));
      crack.lineTo(...ray(56, 3));
      crack.lineTo(...ray(135, -15));
      crack.moveTo(...ray(32, -4));
      crack.lineTo(...ray(43, -17));
      crack.lineTo(...ray(59, -22));
    }
    ctx.strokeStyle = '#1f4656b5';
    ctx.lineWidth = 4;
    ctx.stroke(crack);
    ctx.strokeStyle = '#edffff';
    ctx.lineWidth = 1.8;
    ctx.stroke(crack);
    disk(ctx, 0, 0, 7, '#32596a');
  } else {
    sparkle(ctx, 126, 26, 8, '#ffffff');
  }
  ctx.restore();
}

function drawDamage(ctx, level, target) {
  ctx.save();
  ctx.translate(target.x, target.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (level.repair === 'turn' || level.id === 'horse') {
    disk(ctx, 0, 3, 22, '#683617');
    disk(ctx, 0, 0, 20, gradient(ctx, -20, 40, ['#fff7cc', '#ffc647', '#c07620']));
    ctx.rotate(.45);
    box(ctx, -14, -3, 28, 6, 2, '#7e421d');
    if (level.repair === 'turn') box(ctx, -3, -14, 6, 28, 2, '#7e421d');
  } else if (level.repair === 'sew') {
    ctx.fillStyle = '#662d19';
    ctx.fill(new Path2D('M-33 6L-19 -11L-9 -5L1 -16L10 -6L30 -11L19 9L4 14L-6 7L-16 15Z'));
    for (let i = 0; i < 8; i++) disk(ctx, i * 5 - 19, Math.sin(i * 9) * 5, 5 + i % 3, '#fff7de');
  } else if (level.repair === 'knock') {
    disk(ctx, 0, 3, 23, '#ffdaa4');
    disk(ctx, 0, 0, 23, gradient(ctx, -22, 44, ['#5e210c', '#e98935']));
  } else {
    const crack = new Path2D('M-26 -19L-12 0L3 -7L8 11L23 18M8 11L24 -2M-12 0L-18 17');
    ctx.strokeStyle = '#ffe9be';
    ctx.lineWidth = 7;
    ctx.stroke(crack);
    ctx.strokeStyle = '#4b291c';
    ctx.lineWidth = 4;
    ctx.stroke(crack);
  }
  ctx.restore();
}

// The same brush cuts a visible hole and marks the underlying sampled pixels.
// Using the sprite alpha excludes transparent corners from the cleaning goal.
function makeDirt(scene) {
  const ctx = layer(1);
  const { isWindow, base, level } = scene;
  let seed = 324125;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (isWindow) {
    for (const { x, y } of panes) box(ctx, x, y, paneW, paneH, 9, '#85724b');
  } else {
    ctx.drawImage(base, 0, 0, W, H);
  }
  ctx.globalCompositeOperation = 'source-in';
  const mud = level.id === 'pot' ? '#34201b' : '#74472e';
  ctx.fillStyle = gradient(ctx, 170, 400, [mud, '#9d865e', '#796240', mud]);
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 1900; i++) {
    const x = 45 + random() * 390;
    const y = 165 + random() * 427;
    const r = i < 65 ? 8 + random() * 33 : random() * 3.2;
    ctx.globalAlpha = .09 + random() * .56;
    disk(ctx, x, y, r, i % 4 ? mud : '#d4bc86');
    if (i < 43) box(ctx, x - 5, y, 4 + random() * 8, 20 + random() * 55, 6, mud);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  const alpha = ctx.getImageData(0, 0, W, H).data;
  const samples = [];
  for (let y = 166; y < 585; y += 10) {
    for (let x = 43; x < 439; x += 10) {
      if (alpha[(y * W + x) * 4 + 3] > 130) samples.push({ x, y });
    }
  }
  return { image: ctx.canvas, samples, total: samples.length };
}

export function wipe(scene, x, y, flip) {
  const dirt = scene.dirt;
  const ctx = dirt.image.getContext('2d');
  ctx.globalCompositeOperation = 'destination-out';
  if (scene.isWindow) {
    // Orient the wet edge and the coverage test along the squeegee blade.
    const angle = flip ? .9 : -.9;
    const c = Math.cos(angle), s = Math.sin(angle);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    box(ctx, -53, -32, 106, 64, 19, '#000');
    for (let i = -4; i <= 4; i++) disk(ctx, i * 10, 29, 6 + i % 3, '#0009');
    ctx.restore();
    dirt.samples = dirt.samples.filter(p => {
      const dx = p.x - x, dy = p.y - y;
      const u = Math.max(0, Math.abs(dx * c + dy * s) - 34);
      const v = Math.max(0, Math.abs(dy * c - dx * s) - 13);
      return u * u + v * v > 19 * 19;
    });
  } else {
    disk(ctx, x, y, 51, 'black');
    dirt.samples = dirt.samples.filter(p => (p.x - x) ** 2 + (p.y - y) ** 2 > 51 ** 2);
  }
  return 1 - dirt.samples.length / dirt.total;
}

function onObject(rect, [x, y, radius = 10]) {
  return { x: rect.x + x * rect.w / 100, y: rect.y + y * rect.h / 100, r: Math.min(rect.w, rect.h) * radius / 100 };
}

export function createScene(source, room) {
  const isWindow = source.id === 'window';
  const level = { ...source };
  const scene = { level, isWindow, background: closeBackground(room), washStep: isWindow ? 4 : 1 };
  if (isWindow) {
    scene.base = windowFrame(null);
    scene.damage = panes.map(p => ({ x: p.x + paneW / 2, y: p.y + paneH / 2, r: 78 }));
    scene.pieces = scene.damage;
  } else {
    const w = surfaceSize * level.sprite[2] / Math.max(level.sprite[2], level.sprite[3]);
    const h = surfaceSize * level.sprite[3] / Math.max(level.sprite[2], level.sprite[3]);
    level.rect = { x: 240 - w / 2, y: 377 - h / 2, w, h };
    scene.base = furniture(level);
    scene.damage = level.damage.map(point => onObject(level.rect, point));
    scene.pieces = level.pieces.map(point => onObject(level.rect, point));
    scene.debris = [
      [94, 252, 'web'], [348, 294, 'bug'], [197, 357, 'spider'],
      [111, 472, 'trash'], [350, 480, 'web'], [251, 518, 'trash'],
    ];
    scene.debris = scene.debris.map(([x, y, kind]) => ({ x, y, kind, r: 50 }));
  }
  scene.dirt = makeDirt(scene);
  const original = layer(1);
  original.drawImage(scene.dirt.image, 0, 0);
  scene.originalDirt = original.canvas;
  scene.unfinished = withShadow(scene.base);
  if (isWindow) prepareWindow(scene, layer);
  return scene;
}

export function finishScene(scene, style) {
  scene.style = style;
  scene.finished = withShadow(scene.isWindow ? windowFrame(style) : furniture(scene.level, style));
}

function withShadow(image) {
  const ctx = layer();
  ctx.shadowColor = '#48200770';
  ctx.shadowOffsetY = 18;
  ctx.shadowBlur = 26;
  ctx.drawImage(image, 0, 0, W, H);
  return ctx.canvas;
}

export function targets(scene, step) {
  if (scene.isWindow) return windowTargets(scene, step);
  if (step === scene.washStep) return scene.dirt.samples;
  if (step < 2) return scene.debris;
  if (step === 2) return scene.damage;
  if (step === 3) return scene.pieces;
  return [];
}

function drawPiece(ctx, scene, index, x, y, size) {
  const part = scene.pieces[index];
  ctx.save();
  disk(ctx, x, y, size / 2, '#fff4c7');
  ctx.clip();
  ctx.drawImage(scene.base, 2 * (part.x - part.r), 2 * (part.y - part.r), part.r * 4, part.r * 4,
    x - size / 2, y - size / 2, size, size);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, size / 2, 0, tau);
  ctx.strokeStyle = '#fffce2';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function ring(ctx, x, y, r, t) {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff4ad';
  ctx.shadowColor = '#ffa10a';
  ctx.shadowBlur = 7;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -14 * t;
  ctx.beginPath();
  ctx.arc(x, y, r + Math.sin(t * 4) * 2, 0, tau);
  ctx.stroke();
  ctx.restore();
}

function drawDebris(ctx, debris, t) {
  const { x, y, kind } = debris;
  if (kind === 'web') {
    disk(ctx, x, y, 43, '#50231144');
    drawPest(ctx, kind, x, y, 108, t);
  } else {
    drawPest(ctx, kind, x + Math.sin(t * 2) * (kind === 'trash' ? 0 : 6), y, 61, t);
  }
}

// Only the contact point moves. A tool can hover for as long as needed
// without erasing, fitting, painting or firing a sound.
export function toolPose(play, t) {
  const { pose, age, pending, idle, active, still } = play;
  const enter = still ? 1 : Math.min(1, age / .36);
  const exit = !still && pending ? Math.max(0, (idle - .26) / .30) : 0;
  const lift = Math.min(1, idle * 6);
  const transit = Math.max((1 - enter) ** 3, Math.min(1, exit ** 2));
  const x = pose.x + (tray.x + 14 - pose.x) * transit;
  const raise = pose.y < 220 ? 12 : play.tool === 'vacuum' ? -25 : -6;
  const dy = still || active ? 0 : lift * (Math.sin(t * 3) * 3 + raise);
  const y = pose.y + dy + (555 - pose.y) * transit;
  return { x, y, active, visible: true, size: 115 - transit * 34, flip: pose.flip && transit < .6 };
}

function drawEquipment(ctx, scene, play, t, ratio) {
  const { step, cleared, tool, fitting, rubbing, pending, idle, color } = play;
  const list = targets(scene, step);
  const next = list.findIndex((_, i) => !cleared.has(i));
  const pose = toolPose(play, t);
  const waiting = play.painting && color === null;
  const guided = !pending && !waiting && !play.active && idle >= 3;
  const target = list[next];
  if (!pending && !rubbing && !fitting) {
    list.forEach((p, i) => {
      if (cleared.has(i)) return;
      if (guided && i === next) ring(ctx, p.x, closeY(p.y, ratio), 43, t);
      ring(ctx, p.x, closeY(p.y, ratio), tool === 'duster' ? 52 : 36, t);
    });
  }
  if (guided && target && rubbing) ring(ctx, target.x, closeY(target.y, ratio), 27, t);
  if (tool === 'piece') {
    const index = next < 0 ? scene.pieces.length - 1 : next;
    drawPiece(ctx, scene, index, pose.x, pose.y, pose.size * .72);
  } else {
    // Even the final tap gets its full contact animation before the switch.
    const impact = play.age - play.lastHit;
    const active = !play.still && (play.active || impact < .26);
    drawWorkingTool(ctx, tool, pose.x, pose.y, {
      ...pose, active, t: active ? (play.age - play.started) : t,
      color: styles[color]?.color, carry: tool === 'tongs' && impact < .33,
    });
  }
  // One-way hints fade at the destination. They never touch the real state.
  if (!guided || !target || idle < 5 || play.still) return;
  const phase = ((idle - 5) % 5) / 1.55;
  if (phase > 1) return;
  let x = target.x;
  let y = closeY(target.y, ratio);
  if (fitting) {
    x = pose.x + (x - pose.x) * phase;
    y = pose.y + (y - pose.y) * phase;
  } else if (rubbing) {
    x += (phase - .5) * 50;
    y += (phase - .5) * 17;
  } else y += Math.sin(phase * 4 * Math.PI) * 7;
  ctx.save();
  ctx.globalAlpha = Math.min(1, phase * 6, (1 - phase) * 5);
  drawTool(ctx, 'hand', Math.min(437, x + 20), Math.min(560, y + 25), 74, -.1);
  ctx.restore();
}

export function drawClose(ctx, scene, play, t, ratio) {
  const { step, cleared, before, done } = play;
  const showClean = done && !before;
  ctx.drawImage(scene.background, 0, 0, W, H);
  ctx.save();
  ctx.translate(0, closeY(0, ratio));
  ctx.scale(1, ratio);
  const painting = !scene.isWindow && showClean && play.reveal < 1;
  const edge = painting ? Math.round(W * play.reveal) : W;
  if (painting) {
    ctx.drawImage(scene.unfinished, 0, 0, W, H);
    if (edge) ctx.drawImage(scene.finished, 0, 0, edge * 2, H * 2, 0, 0, edge, H);
  } else if (play.painting && !done && play.color !== null) {
    ctx.drawImage(scene.finished, 0, 0, W, H);
    if (!play.pending) ctx.drawImage(scene.coat.ctx.canvas, 0, 0, W, H);
  } else ctx.drawImage(showClean ? scene.finished : scene.unfinished, 0, 0, W, H);

  if (scene.isWindow) {
    panes.forEach((pane, i) => {
      if (before || step < 6 || (step === 6 && !cleared.has(i))) {
        glass(ctx, pane, true, i);
      } else if (step > 8 || (step === 8 && cleared.has(i))) {
        glass(ctx, pane, false, i);
        if (step === 8 && !play.still) {
          const glow = Math.max(0, 1 - (play.age - play.hits.get(i)) * 2.5);
          box(ctx, pane.x, pane.y, paneW, paneH, 8, 'rgba(255,255,210,' + glow * .75 + ')');
        }
      } else {
        ctx.save();
        ctx.setLineDash([11, 7]);
        ctx.lineDashOffset = -14 * t;
        box(ctx, pane.x + 5, pane.y + 5, paneW - 10, paneH - 10, 11,
          '#1747606e', step === 8 ? '#fff59f' : '#fff3d895', step === 8 ? 5 : 2);
        ctx.restore();
      }
    });
    drawWindowLayers(ctx, scene, play, t);
  } else {
    scene.pieces.forEach((p, i) => {
      if (!before && (step > 3 || (step === 3 && cleared.has(i)))) return;
      const active = step === 3 && i === scene.pieces.findIndex((_, n) => !cleared.has(n));
      disk(ctx, p.x, p.y, p.r, '#25120cc9');
      disk(ctx, p.x, p.y + 3, p.r - 3, active ? '#ffdc7773' : '#fff6dd22');
      if (active) ring(ctx, p.x, p.y, p.r + 2, t);
    });
    if (before || step <= 2) {
      scene.damage.forEach((p, i) => {
        if (step !== 2 || !cleared.has(i)) drawDamage(ctx, scene.level, p);
      });
    }
    if (showClean && edge > 320) {
      const { x, y, w, h } = scene.level.rect;
      sprig(ctx, x + w * .78, y + h * .35, scene.style, 21);
    }
    if (before || step <= scene.washStep) {
      ctx.globalAlpha = .82;
      ctx.drawImage(before ? scene.originalDirt : scene.dirt.image, 0, 0);
      ctx.globalAlpha = 1;
    }
    if (before || step === 0) {
      scene.debris.forEach((p, i) => {
        if (before || !cleared.has(i)) drawDebris(ctx, p, t);
      });
    }
  }
  if (showClean) {
    for (let i = 0; i < 9; i++) {
      const glow = Math.max(0, Math.sin(t * 3.7 + i * 3));
      sparkle(ctx, 240 + Math.cos(i * 2.37) * 177, 370 + Math.sin(i * 2.37) * 164, glow * 17, '#fffbe2');
    }
  }
  if (painting) {
    const y = 380 - Math.sin(play.reveal * Math.PI * 5) * 139;
    for (let i = 0; i < 14; i++) {
      sparkle(ctx, edge - 12 + Math.sin(i * 17) * 16, 180 + i * 30, 5 + i % 6, '#fff8b2');
    }
    drawTool(ctx, 'paint', edge + 17, y + 25, 114, Math.sin(t * 20) * .24);
  }
  ctx.restore();
  if (!done) drawEquipment(ctx, scene, play, t, ratio);
}
