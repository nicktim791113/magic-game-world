// Original workshop toys. All artwork is laid out around (0, 0) on a 100-unit square.
const ink = '#603847';
const plastic = ['#b3fff5', '#45d7ce', '#16aaa9', '#11777c'];
const honey = ['#fff7a3', '#ffcf47', '#ff9d23', '#d76622'];
const cherry = ['#ffbeb0', '#ff7972', '#f34259', '#b62d50'];
const metal = ['#aad4de', '#fffefa', '#c5e4ec', '#7094ae'];

function gradient(ctx, x1, y1, x2, y2, colors) {
  const paint = ctx.createLinearGradient(x1, y1, x2, y2);
  colors.forEach((color, index) => paint.addColorStop(index / (colors.length - 1), color));
  return paint;
}

function shape(ctx, geometry, paint, edge = ink, width = 2.4) {
  const path = typeof geometry === 'string' ? new Path2D(geometry) : geometry;
  if (paint) {
    ctx.fillStyle = paint;
    ctx.fill(path);
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}

function line(ctx, path, color, width) {
  shape(ctx, path, null, color, width);
}

function oval(ctx, x, y, rx, ry, color, edge = null, width) {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  shape(ctx, path, color, edge, width);
}

function box(ctx, x, y, w, h, r, paint, edge, width) {
  const path = new Path2D();
  path.roundRect(x, y, w, h, r);
  shape(ctx, path, paint, edge, width);
}

function sparkle(ctx, x, y, radius, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  shape(ctx, 'M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1', color, null);
  ctx.restore();
}

function grip(ctx, colors, top = -7) {
  box(ctx, -10, top, 20, 45 - top, 10, gradient(ctx, -10, 0, 10, 0, colors));
  box(ctx, -6.8, top + 6, 3, 25, 2, '#ffffff8c', null);
  oval(ctx, 0, 35, 4.4, 4.4, '#ffc589');
  oval(ctx, 0, 34, 4.1, 4.1, ink);
  box(ctx, -12, top, 24, 8, 3.5, gradient(ctx, -12, 0, 12, 0, honey), ink, 1.9);
}

function squeegee(ctx) {
  ctx.translate(4, 0);
  ctx.rotate(-0.23);
  grip(ctx, plastic, -11);
  box(ctx, -44, -36, 88, 11, 3.4, gradient(ctx, 0, -36, 0, -25, ['#606683', '#292841']));
  line(ctx, 'M-40 -33 H40', '#9da3ba', 1.8);
  shape(ctx, 'M-39 -29 H39 V-17 Q13 -16 10 -5 H-10 Q-13 -16 -39 -17 Z',
    gradient(ctx, 0, -25, 0, -5, plastic));
  box(ctx, -42, -30, 84, 11, 5, gradient(ctx, 0, -30, 0, -19, honey));
  line(ctx, 'M-36 -27 H10 M16 -27 H21', '#fff8c2', 2.4);
  oval(ctx, 0, -19, 7.9, 7.9, gradient(ctx, 0, -26, 0, -12, cherry), ink, 1.8);
  sparkle(ctx, 0, -19, 5.4, '#fff8bc');
}

function scrubBrush(ctx) {
  ctx.rotate(-0.32);
  const bristles = gradient(ctx, 0, 6, 0, 30, ['#c78554', '#ffce73', '#fff1bd']);
  for (let i = -4; i <= 4; i++) {
    ctx.save();
    ctx.translate(i * 8.5, 8);
    ctx.rotate(-i * 0.043);
    box(ctx, -5.3, 0, 10.6, 23, 3, bristles, '#885027', 1.8);
    line(ctx, 'M-2 6 L-2 20', '#fff2aa', 1.4);
    ctx.restore();
  }
  const handle = 'M-28 -2 C-28 -38 28 -38 28 -2';
  line(ctx, handle, ink, 17);
  line(ctx, handle, gradient(ctx, 0, -34, 0, -3, plastic), 12.4);
  line(ctx, 'M-23 -16 Q-12 -32 8 -28', '#c2fff3', 2.8);
  box(ctx, -44, -8, 88, 21, 10.5, gradient(ctx, 0, -8, 0, 13, cherry));
  line(ctx, 'M-36 -3 H-15 M13 -3 H31', '#ffe0c8', 2.8);
  oval(ctx, 0, 2, 8.5, 8.5, gradient(ctx, 0, -6, 0, 10, honey), ink, 1.8);
  sparkle(ctx, 0, 2, 5.4, 'white');
}

function mallet(ctx) {
  ctx.translate(8, 3);
  ctx.rotate(-0.53);
  box(ctx, -7, -18, 14, 48, 6, gradient(ctx, -7, 0, 7, 0, honey));
  grip(ctx, plastic, 6);
  box(ctx, -32, -32, 64, 29, 7, gradient(ctx, 0, -32, 0, -3, honey));
  line(ctx, 'M-19 -26 H6', '#fff9b2', 3);
  for (const x of [-37, 20]) {
    box(ctx, x, -37, 17, 40, 6.5, gradient(ctx, 0, -37, 0, 3, cherry));
    line(ctx, `M${x + 4} -28 v-2 q0 -3 4 -3`, '#ffe0d4', 2.6);
  }
  oval(ctx, 0, -17.5, 9.8, 9.8, '#d97926');
  oval(ctx, 0, -16.5, 8.4, 8.4, gradient(ctx, -6, -23, 4, -8, plastic), ink, 1.7);
  sparkle(ctx, 0, -17, 6, '#fffdf2');
}

function sponge(ctx) {
  ctx.rotate(-0.29);
  const silhouette = 'M-43 -14 Q-43 -28 -29 -28 Q-24 -28 -14 -25 Q0 -21 14 -25 Q43 -34 43 -14 V9 Q43 24 28 24 Q20 24 12 21 Q0 18 -12 21 Q-43 31 -43 9 Z';
  ctx.translate(0, 10);
  shape(ctx, silhouette, gradient(ctx, -20, 0, -20, 24, plastic));
  ctx.translate(0, -9);
  shape(ctx, silhouette, gradient(ctx, -24, -24, 0, 26, honey));
  line(ctx, 'M-39 -13 Q-39 -26 -25 -24 Q-11 -21 -9 -21 M13 -21 L25 -24',
    '#fffad0', 3.5);
  for (const [x, y, r] of [[-31, 3, 5], [-18, 10, 2.5], [-19, -12, 3.5], [-5, 0, 2],
    [12, 8, 4], [8, -11, 2.3], [30, 3, 5], [26, 15, 1.6], [-32, -9, 2]]) {
    oval(ctx, x, y + 1.8, r, r * .85, '#ffeb8d');
    oval(ctx, x, y, r, r * .85, '#e38720');
  }
  for (const [x, y, r] of [[19, -20, 8], [35, -29, 5], [32, -13, 10]]) {
    oval(ctx, x, y, r, r, gradient(ctx, x, y - r, x, y + r, ['#fff', '#8bd9ef']), '#4c9abc', 1.6);
    oval(ctx, x - 2, y - 2, r * .3, r * .3, 'white');
  }
}

function pane(ctx) {
  ctx.rotate(-0.12);
  box(ctx, -35, -41, 70, 85, 6, '#649eba', '#36546d');
  box(ctx, -35, -43, 70, 83, 6, gradient(ctx, -9, -43, 8, 40,
    ['#71ceed', '#d2ffff', '#8adcff', '#a6e9ef']), '#326781');
  box(ctx, -32, -40, 64, 77, 4, null, '#f7ffff', 2);
  shape(ctx, 'M-30 -9 L-3 -38 H12 L-30 7 Z M-30 13 L16 -38 H21 L-30 19 Z M-5 35 L30 -3 V6 L3 35 Z',
    '#ffffffa3', null);
  sparkle(ctx, 15, -16, 13, '#fff');
  sparkle(ctx, -18, 23, 7, '#fff');
}

function paintbrush(ctx) {
  ctx.rotate(-0.43);
  shape(ctx, 'M-18 -5 L18 -5 Q18 7 10 12 Q7 14 9 23 L10 35 C11 51 -11 51 -10 35 L-9 23 Q-7 14 -10 12 Q-18 7 -18 -5',
    gradient(ctx, -10, 0, 10, 0, honey));
  oval(ctx, 0, 36, 3.5, 3.5, ink);
  line(ctx, 'M-5 20 L-6 31', '#fff8b4', 2.7);
  box(ctx, -19, -42, 38, 37, 4, gradient(ctx, -19, 0, 19, 0, ['#b87645', '#ffe6ac', '#eaa862', '#a85b38']));
  line(ctx, 'M-13 -15 V-29 M-8 -17 V-22 M0 -15 V-25 M12 -15 V-25', '#a85732', 1.4);
  shape(ctx, 'M-20 -31 V-40 Q-20 -44 -14 -44 H14 Q20 -44 20 -39 V-25 C20 -18 12 -20 12 -25 C12 -33 5 -32 4 -27 C2 -21 -5 -22 -6 -28 C-7 -33 -11 -33 -13 -30 Q-20 -25 -20 -31',
    gradient(ctx, -18, -42, 19, -26, cherry), ink, 1.9);
  line(ctx, 'M-15 -40 H-3', '#ffddd7', 2.5);
  box(ctx, -20, -15, 40, 15, 3.5, gradient(ctx, -20, 0, 20, 0, metal));
  for (const x of [-13, 13]) oval(ctx, x, -7.5, 1.7, 1.7, '#476484');
}

function wateringCan(ctx) {
  ctx.rotate(-0.15);
  const handle = 'M23 -16 C57 -23 49 21 27 22';
  line(ctx, handle, ink, 11.5);
  line(ctx, handle, '#1fbcb3', 7);
  line(ctx, 'M31 -16 Q44 -17 43 -4', '#aefff0', 2);
  shape(ctx, 'M-12 0 L-36 -17 L-41 -9 L-12 30Z', gradient(ctx, -29, -5, -37, 1, plastic));
  shape(ctx, 'M-41 -5 Q-37 -14 -30 -16 Q-32 -27 -45 -20 Q-52 -9 -41 -5 Z',
    gradient(ctx, -44, -21, -34, -5, honey));
  oval(ctx, -42, -16, 4.8, 6, '#c0813a');
  for (const [x,y] of [[-43,-13],[-40,-16],[-43,-19]]) oval(ctx, x, y, 1.1, 1.1, ink);
  line(ctx, 'M-6 -15 C-6 -48 23 -46 23 -13', ink, 10);
  line(ctx, 'M-6 -15 C-6 -48 23 -46 23 -13', '#4bd9cb', 5.5);
  shape(ctx, 'M-14 -17 Q-25 20 -16 31 Q7 44 31 31 Q39 17 28 -17 Z',
    gradient(ctx, -21, 10, 36, 10, plastic));
  oval(ctx, 7, -16, 22, 7, '#3e6870', ink, 2);
  oval(ctx, 7, -12, 22, 5, '#6bcdeb');
  line(ctx, 'M-16 -15 Q5 -4 30 -15', '#22676a', 6);
  line(ctx, 'M-16 -16 Q5 -5 30 -16', '#86fff1', 3.2);
  line(ctx, 'M-13 -6 Q-17 5 -15 14', '#c6ffec', 3.2);
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI * i / 3;
    oval(ctx, 7 + Math.cos(angle) * 8, 13 + Math.sin(angle) * 8, 5, 5, '#fffcdd');
  }
  oval(ctx, 7, 13, 5, 5, '#ffb836');
}

function needle(ctx) {
  const thread = 'M-28 10 C-64 -16 -13 -44 1 -14 C10 4 -36 15 -31 34 C-27 49 5 38 22 24';
  line(ctx, thread, ink, 7);
  line(ctx, thread, '#ff6082', 4.6);
  line(ctx, 'M-36 -19 Q-24 -31 -12 -26', '#ffcfce', 1.8);
  ctx.rotate(-0.72);
  shape(ctx, 'M0 -56 Q4 -54 6 10 L8 32 C9 56 -9 56 -8 32 L-6 10 Q-5 -50 0 -56 Z',
    gradient(ctx, -6, 0, 6, 0, metal), ink, 2.5);
  box(ctx, -3, 20, 6, 21, 3, '#76525d', '#48627f', 1.4);
  line(ctx, 'M0 32 Q1 38 10 39 T29 34', ink, 7);
  line(ctx, 'M0 32 Q1 38 10 39 T29 34', '#ff6082', 4.6);
  sparkle(ctx, 3, -29, 10, 'white');
}

function screwdriver(ctx) {
  ctx.rotate(-0.64);
  shape(ctx, 'M-5 10 V-29 L-8 -36 L-5 -52 H5 L8 -36 L5 -29 V10 Z',
    gradient(ctx, -7, 0, 7, 0, metal));
  line(ctx, 'M-6 -37 H6', '#54778a', 2);
  box(ctx, -9, -11, 18, 16, 5, gradient(ctx, -9, 0, 9, 0, plastic));
  box(ctx, -15, -3, 30, 11, 5, gradient(ctx, -14, 0, 14, 0, honey));
  box(ctx, -14, 6, 28, 45, 13, gradient(ctx, -14, 0, 14, 0, cherry));
  for (const x of [-7, 0, 7]) {
    line(ctx, `M${x} 16 V38`, '#af344c', 3);
    line(ctx, `M${x + 1} 16 V37`, '#ffaea5', 1.7);
  }
}

function broom(ctx) {
  ctx.translate(4, -1);
  ctx.rotate(0.55);
  box(ctx, -5, -52, 10, 67, 5, gradient(ctx, -5, 0, 5, 0, honey));
  box(ctx, -7, -53, 14, 26, 6, gradient(ctx, -7, 0, 7, 0, plastic));
  oval(ctx, 0, -46, 2.5, 2.5, ink);
  shape(ctx, 'M-11 5 Q-14 25 -28 39 Q-21 44 -15 45 L-10 39 L-10 46 Q5 51 23 44 Q14 31 11 5 Z',
    gradient(ctx, -3, 6, -6, 48, ['#d07a2e', '#ffc34b', '#ffdb65', '#f6a642']));
  line(ctx, 'M-7 19 Q-8 26 -19 40 M-2 20 Q-4 35 -6 43 M3 19 Q4 31 5 44 M8 19 Q9 31 16 41',
    '#d57426', 2);
  line(ctx, 'M-4 17 Q-8 34 -12 36 M0 18 L-1 40 M6 19 Q7 35 10 41', '#fff396', 2);
  box(ctx, -14, 4, 28, 14, 5, gradient(ctx, -14, 0, 14, 0, cherry));
  line(ctx, 'M-10 10 H10', '#ffcaa7', 2.2);
}

function glue(ctx) {
  ctx.rotate(-0.24);
  shape(ctx, 'M-6 -24 L-4 -42 Q0 -50 4 -42 L6 -24 Z',
    gradient(ctx, -6, 0, 6, 0, honey));
  shape(ctx, 'M-13 -20 Q-13 -13 -22 -9 Q-29 -6 -29 5 V33 Q-29 43 -17 43 H17 Q29 43 29 33 V5 Q29 -6 22 -9 Q13 -13 13 -20 Z',
    gradient(ctx, -29, 0, 29, 0, ['#fcf3ca', '#fffefa', '#f9efd3', '#dbad8d']));
  box(ctx, -26, 3, 52, 32, 4, gradient(ctx, -26, 0, 26, 0, plastic), null);
  shape(ctx, 'M0 7 C-4 13 -11 17 -9 24 C-6 35 9 32 9 22 C9 17 3 12 0 7',
    gradient(ctx, -8, 13, 6, 31, honey), '#ad5726', 1.6);
  oval(ctx, -4, 21, 2, 3.4, '#fff8ce');
  box(ctx, -15, -28, 30, 12, 4, gradient(ctx, -15, 0, 15, 0, cherry));
  line(ctx, 'M-10 -24 V-20 M-5 -24 V-20 M0 -24 V-20 M5 -24 V-20 M10 -24 V-20',
    '#ffccc1', 1.9);
}

function glove(ctx) {
  ctx.rotate(-0.36);
  shape(ctx, 'M-18 30 Q-25 15 -36 3 Q-45 -5 -39 -12 Q-32 -18 -21 -6 L-19 -33 C-19 -49 -2 -50 -2 -33 V-14 C0 -23 13 -21 14 -11 C16 -17 29 -14 29 -4 Q40 -9 39 8 Q38 24 27 33 Z',
    gradient(ctx, -19, -33, 18, 30, ['#fffef6', '#fffdf0', '#ffefce', '#dab398']), ink, 3.2);
  line(ctx, 'M-2 -14 V-4 M14 -11 V-2 M29 -4 V3 M-21 -6 Q-17 -2 -16 2', '#9b6a58', 2.5);
  box(ctx, -20, 27, 50, 16, 7.8, gradient(ctx, -18, 0, 30, 0, plastic), ink, 3);
  line(ctx, 'M-14 32 H2', '#c9ffee', 2.8);
  oval(ctx, 19, 35, 4.5, 4.5, '#ffc03c', ink, 1.8);
}

const toys = { scrape: squeegee, brush: scrubBrush, knock: mallet, sponge, glass: pane,
  paint: paintbrush, water: wateringCan, sew: needle, turn: screwdriver, sweep: broom, glue, hand: glove };

// Bake the bevels once, then animate the whole tool with the player's gesture.
const sprites = new Map();
function toySprite(kind) {
  if (!sprites.has(kind)) {
    const image = document.createElement('canvas');
    image.width = image.height = 336;
    const ctx = image.getContext('2d');
    ctx.setTransform(3, 0, 0, 3, 168, 168);
    ctx.lineCap = ctx.lineJoin = 'round';
    toys[kind](ctx);
    sprites.set(kind, image);
  }
  return sprites.get(kind);
}

export function drawTool(ctx, kind, x, y, size, angle = 0) {
  if (!Object.hasOwn(toys, kind) || size <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const scale = size / 100;
  ctx.scale(scale, scale);
  const transform = ctx.getTransform();
  const unit = Math.hypot(transform.a, transform.b);
  ctx.shadowColor = '#51262b55';
  ctx.shadowBlur = unit * 4;
  ctx.shadowOffsetY = unit * 4;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(toySprite(kind), -56, -56, 112, 112);
  ctx.restore();
}

function crumpledPaper(ctx) {
  ctx.rotate(-0.24);
  const outline = 'M-43 -13 L-36 -29 L-18 -27 L-8 -39 L15 -32 L21 -25 L38 -20 L44 0 L33 12 L34 26 L14 27 L1 39 L-24 32 L-26 18 L-42 11 L-37 -4 Z';
  shape(ctx, outline, '#ffeecc');
  shape(ctx, 'M-43 -13 L-36 -29 L-14 -8 L-37 -4 Z M-42 11 L-14 -8 L-26 18 Z M15 -32 L21 -25 L14 -7 L38 -20 L44 0 L30 -2 L16 21 L1 39 L-1 15 L-24 32 L-26 18 L-10 6 Z', '#b8978d', null);
  shape(ctx, 'M-36 -29 L-18 -27 L-14 -8 Z M-8 -39 L15 -32 L-8 -21 Z M14 -7 L33 12 L34 26 L14 27 L16 21 L30 -2 Z M-1 15 L1 39 L-24 32 Z', '#d9c4b6', null);
  shape(ctx, 'M-39 9 L-14 -8 L-9 -23 L15 -18 L23 -6 L9 12 L15 26 L-4 23 L-10 6 L-25 17 Z', '#cf415c', null);
  shape(ctx, 'M-14 -8 L-9 -23 L15 -18 L8 -12 Z M-10 6 L8 -12 L9 12 L-4 23 Z', '#ff8d77', null);
  shape(ctx, 'M-38 9 L-14 -4 L-10 6 L-26 18 Z M7 12 L15 26 L-4 23 Z', '#992f54', null);
  sparkle(ctx, -1, -2, 10, '#ffeb78');
  shape(ctx, outline, null);
}

function cobweb(ctx, time) {
  const strands = new Path2D();
  const anchors = [[-47, -45], [-9, -49], [38, -47], [47, -20], [49, 5],
    [35, 34], [6, 49], [-21, 44], [-46, 30], [-48, -8]];
  ctx.translate(-5, -4);
  for (const [x, y] of anchors) {
    strands.moveTo(0, 0);
    strands.lineTo(x + 5, y + 4);
  }
  for (const radius of [.2, .37, .56, .75, .9]) {
    const [startX, startY] = anchors[0];
    strands.moveTo((startX + 5) * radius, (startY + 4) * radius);
    anchors.forEach(([x, y], i) => {
      const [nextX, nextY] = anchors[(i + 1) % anchors.length];
      strands.quadraticCurveTo(
        (x + nextX + 10) * .39 * radius, (y + nextY + 8) * .39 * radius,
        (nextX + 5) * radius, (nextY + 4) * radius
      );
    });
  }
  line(ctx, strands, '#5c4e514d', 2.5);
  line(ctx, strands, '#fffdf1de', 1.5);
  oval(ctx, 0, 0, 3.1, 3.1, '#ffffef');
  for (const [x, y] of [[-26, -26], [29, -9], [10, 14], [-23, 19]]) {
    oval(ctx, x, y, 1.8, 1.8, '#fffbec');
    sparkle(ctx, x, y, 3.6 + Math.sin(time * 3 + x) * 1.7, 'white');
  }
}

function critter(ctx, spider, time) {
  const legs = spider ? 4 : 3;
  const dark = spider ? '#30263d' : '#472722';
  const light = spider ? '#776e8b' : '#ab6a3d';
  ctx.translate(0, spider ? Math.sin(time * 1.9) * 3 : 2);
  oval(ctx, 1, 16, 32, 23, '#39162238');
  for (const side of [-1, 1]) {
    for (let i = 0; i < legs; i++) {
      const kick = Math.sin(time * 7 + i * 2 + side) * 4;
      const hip = i * 10 - 8;
      const knee = i * 17 - 24;
      const leg = new Path2D();
      leg.moveTo(side * 16, hip);
      leg.quadraticCurveTo(side * 30, knee - 8, side * 34, knee);
      leg.lineTo(side * (43 - i * 2) + kick, knee + 13 + kick);
      line(ctx, leg, dark, 5);
      line(ctx, leg, light, 1.7);
    }
  }
  if (spider) {
    oval(ctx, 0, -3, 30, 28, gradient(ctx, -5, -29, 6, 25, ['#9489a4', '#514462', '#282342']), dark);
    line(ctx, 'M-18 -21 Q-12 -27 -3 -27 M5 -27 L8 -26', '#c0b9d1', 2.7);
  } else {
    for (const side of [-1, 1]) {
      const reach = side * (24 + Math.sin(time * 5) * 3);
      const feeler = new Path2D();
      feeler.moveTo(side * 8, -22);
      feeler.quadraticCurveTo(side * 12, -46, reach, -43);
      line(ctx, feeler, dark, 3.5);
      oval(ctx, reach, -43, 4, 4, '#864332', dark, 1.8);
    }
    oval(ctx, 0, 11, 26, 30, gradient(ctx, -14, -12, 16, 37, ['#e69250', '#9b4c2a', '#632519']), dark);
    line(ctx, 'M0 -3 Q6 20 0 39', '#5f2919', 3);
    line(ctx, 'M-16 5 Q-21 12 -18 22', '#ffcc85', 3.2);
    for (const side of [-1, 1]) {
      oval(ctx, side * 13, 14, 5, 5.5, dark);
      oval(ctx, side * 11, 27, 3, 3.4, dark);
    }
    ctx.translate(0, -19);
    oval(ctx, 0, 0, 25, 19, gradient(ctx, 0, -19, 0, 19, ['#96563a', '#572e26', '#35191c']), dark);
  }
  const blink = Math.max(.08, Math.min(1, Math.abs(time % 4 - 2) * 11));
  const eyeSize = spider ? 11 : 9;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * (eyeSize + 1), -3);
    ctx.scale(1, blink);
    oval(ctx, 0, 0, eyeSize, eyeSize * 1.16, '#fffbea', dark, 1.4);
    oval(ctx, -1, 1, eyeSize * .74, eyeSize * .88, '#23192c');
    oval(ctx, -3, -3, 2.8, 2.8, 'white');
    oval(ctx, 2, 3, 1.4, 1.4, '#ffede1');
    ctx.restore();
    oval(ctx, side * (eyeSize + 5), eyeSize, 4.2, 2.5, '#ff8b87');
  }
  line(ctx, 'M-3.5 10 Q0 15 3.5 10', '#ffd8a9', 2.4);
}

export function drawPest(ctx, kind, x, y, size, time = 0) {
  if (size <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (kind === 'web') cobweb(ctx, time);
  if (kind === 'trash') crumpledPaper(ctx);
  if (kind === 'bug' || kind === 'spider') critter(ctx, kind === 'spider', time);
  ctx.restore();
}
