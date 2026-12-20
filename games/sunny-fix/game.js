import { rooms, levels, styles, stepsFor } from './levels.js';
import { brushFrame } from './window.js';
import { WorkshopAudio } from './audio.js';
import {
  W, H, sceneTop, toolPose, loadArt, roomRegion, roomArt, animateRoom, createScene,
  drawClose, finishScene, targets, wipe, sparkle, closeY,
} from './scenes.js';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.scale(2, 2);
const audio = new WorkshopAudio();
const saveKey = 'sunnyFix.v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const profile = { windowVersion: 2, room: 0, sound: true, styles: {}, resume: {} };
let mode = 'loading';
let roomImage;
let scene;
let play;
let sequence;
let pointer;
let clock = 0;
let particles = [];
let lastTime = performance.now();
let ratio = 1;
function refreshRatio() {
  const { width, height } = canvas.getBoundingClientRect();
  if (width && height) ratio = H * width / (W * height);
}
new ResizeObserver(refreshRatio).observe(canvas);
refreshRatio();

function displayTarget(target) {
  return { ...target, y: closeY(target.y, ratio) };
}

function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(saveKey));
    if (!data) return;
    profile.sound = data.sound !== false;
    if (Number.isInteger(data.room) && rooms[data.room]) profile.room = data.room;
    for (const { id } of levels) {
      const style = data.styles?.[id];
      if (Number.isInteger(style) && styles[style]) profile.styles[id] = style;
      const step = data.resume?.[id];
      if (!Number.isInteger(step) || step < 0) continue;
      // Map old checkpoints by task. Starting a new window always starts at litter.
      if (id === 'window' && data.windowVersion !== 2 && step < 5) {
        profile.resume[id] = [0, 5, 6, 8, 9][step];
      } else if (step < (id === 'window' ? 10 : 5)) profile.resume[id] = step;
    }
  } catch { /* The game is also playable with browser storage disabled. */ }
}

function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(profile));
  } catch { /* Keep the current session in memory. */ }
}

function updateSound() {
  audio.setEnabled(profile.sound);
  const label = profile.sound ? '關閉音效' : '開啟音效';
  $('#sound').title = label;
  $('#sound').setAttribute('aria-label', label);
  $('#sound').setAttribute('aria-pressed', profile.sound);
}

function setMode(next, title) {
  audio.stopStroke();
  mode = next;
  pointer = null;
  for (const screen of ['room', 'work', 'result', 'loading']) {
    $('#' + screen).hidden = screen !== next;
  }
  $('#exit').hidden = next !== 'room';
  $('#back').hidden = next === 'room' || next === 'loading';
  $('h1').textContent = title;
  canvas.style.cursor = next === 'work' ? 'pointer' : 'default';
}

function countStars() {
  return Object.keys(profile.styles).length;
}

function roomCount(index) {
  return levels.slice(index * 4, index * 4 + 4).filter(level => level.id in profile.styles).length;
}

function showRoom(index) {
  setMode('room', '暖暖修繕屋');
  scene = play = null;
  particles = [];
  profile.room = index;
  const room = rooms[index];
  const done = roomCount(index);
  document.documentElement.style.setProperty('--scene', 'url("art/' + (done === 4 ? room.art : room.mess) + '.webp")');
  roomImage = roomArt(index, profile.styles);
  $('#stars strong').textContent = countStars() + ' / ' + levels.length;
  const items = levels.slice(index * 4, index * 4 + 4);
  const next = items.find(item => !(item.id in profile.styles));
  const otherRoom = rooms.findIndex((_, i) => roomCount(i) < 4);
  let prompt = '點一下，選個地方修一修！';
  if (countStars() && next) prompt = '接著來修' + next.label + '吧！';
  if (!next) prompt = otherRoom < 0 ? '整間屋子都亮晶晶了！' : '好棒！去' + rooms[otherRoom].name + '看看吧！';
  $('#guide p').textContent = prompt;
  $('#spots').replaceChildren();
  items.forEach((level, i) => {
    const fixed = level.id in profile.styles;
    const location = roomRegion(index, i);
    const button = document.createElement('button');
    button.className = 'spot' + (fixed ? ' done' : '') + (level === next ? ' next' : '');
    button.setAttribute('aria-label', (fixed ? '欣賞' : '修理') + level.name);
    button.dataset.item = level.id;
    // Leave the header and toolbox clear even when tapping the object itself.
    const top = Math.max(location.y, 119);
    const bottom = Math.min(location.y + location.h, 648);
    Object.assign(button.style, {
      left: location.x / W * 100 + '%', top: top / H * 100 + '%',
      width: location.w / W * 100 + '%', height: (bottom - top) / H * 100 + '%',
    });
    const label = document.createElement('span');
    label.style.left = (level.pin[0] - location.x) / location.w * 100 + '%';
    label.style.top = (level.pin[1] + sceneTop - top) / (bottom - top) * 100 + '%';
    const marker = document.createElement('b');
    marker.textContent = fixed ? '✓' : '!';
    label.append(marker, level.label);
    button.append(label);
    button.addEventListener('click', () => start(level));
    $('#spots').append(button);
  });
  $('#rooms').replaceChildren();
  rooms.forEach((room, i) => {
    const button = document.createElement('button');
    const stars = document.createElement('span');
    const number = roomCount(i);
    for (let k = 0; k < 4; k++) {
      const star = document.createElement('i');
      star.className = k < number ? 'star' : 'star empty';
      stars.append(star);
    }
    button.className = i === index ? 'mint' : 'cream';
    button.setAttribute('aria-current', i === index ? 'true' : 'false');
    button.setAttribute('aria-label', room.name + '，已完成 ' + number + ' 件');
    button.append(room.name, stars);
    button.addEventListener('click', () => {
      audio.play('room');
      showRoom(i);
    });
    $('#rooms').append(button);
  });
  save();
  paint();
}

function start(level, replay = false) {
  audio.play('tap');
  particles = [];
  scene = createScene(level, profile.room);
  sequence = stepsFor(level);
  play = { step: 0, cleared: new Set(), before: false };
  if (!replay && level.id in profile.styles && !(level.id in profile.resume)) {
    showResult(profile.styles[level.id], false);
    return;
  }
  setMode('work', level.name);
  beginStep(replay ? 0 : profile.resume[level.id] || 0);
}

const toolNames = {
  tongs: '小夾子', sweep: '小掃把', duster: '除塵撢', spray: '噴霧瓶',
  scrape: '小刮刀', brush: '毛刷', knock: '玩具槌', vacuum: '吸塵器',
  glass: '玻璃吸盤', paint: '油漆刷', piece: '新零件', sponge: '小海綿',
  turn: '螺絲起子', sew: '針和線', glue: '小膠水',
};
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function restPose() {
  const first = targets(scene, play.step).find((_, i) => !play.cleared.has(i));
  if (play.fitting) return { x: 240, y: 384, flip: false };
  if (play.tool === 'vacuum') return { x: 103, y: closeY(493, ratio), flip: false };
  if (play.tool === 'tongs') return { x: 151, y: closeY(518, ratio), flip: false };
  if (!first || play.tool === 'paint') return { x: 143, y: closeY(206, ratio), flip: false };
  const x = clamp(first.x + (first.x > 240 ? -54 : 54), 80, 400);
  const y = closeY(clamp(first.y + (first.y > 450 ? -48 : 42), 204, 510), ratio);
  return { x, y, flip: x > 240 };
}

function beginStep(step) {
  pointer = null;
  audio.stopStroke();
  const tool = sequence[step][0];
  const painting = scene.isWindow && tool === 'paint';
  const choosing = !scene.isWindow && tool === 'paint';
  play = {
    step, tool, cleared: new Set(), progress: 0, idle: 0, age: 0, started: 0,
    hits: new Map(), lastHit: -10, before: false, pending: false, active: false,
    painting, choosing, color: null, still: reducedMotion.matches,
    fitting: tool === 'glass' || tool === 'piece',
    rubbing: step === scene.washStep || painting,
  };
  if (scene.isWindow && step === scene.washStep) {
    scene.dirt.image.getContext('2d').drawImage(scene.soap, 0, 0);
  }
  play.pose = restPose();
  profile.resume[scene.level.id] = step;
  save();
  $('#work').classList.toggle('window', scene.isWindow);
  $('#work').classList.toggle('painting', painting);
  $('#steps').replaceChildren(...sequence.map(([, name], i) => {
    const node = document.createElement('li');
    node.className = i < step ? 'finished' : i === step ? 'current' : '';
    node.textContent = i < step ? '✓' : i + 1;
    node.setAttribute('aria-label', (i + 1) + ' ' + name);
    if (i === step) node.setAttribute('aria-current', 'step');
    return node;
  }));
  $('#instruction strong').textContent = sequence[step][1];
  $('#instruction span').textContent = sequence[step][2];
  $('#gauge').hidden = choosing;
  $('#toolName').textContent = toolNames[tool];
  $('#toolName').hidden = $('#restart').hidden = choosing || painting;
  $('#styles').hidden = !choosing && !painting;
  for (const b of $('#styles').children) b.setAttribute('aria-pressed', 'false');
  updateMeter();
  paint();
}

function updateMeter() {
  const percent = Math.round(play.progress * 100);
  $('#gauge div').style.width = percent + '%';
  $('#gauge output').textContent = play.rubbing ? percent + '%' :
    play.cleared.size + ' / ' + targets(scene, play.step).length;
}

function showResult(style, celebrate) {
  const { id, name } = scene.level;
  const wasDone = id in profile.styles;
  profile.styles[id] = style;
  delete profile.resume[id];
  save();
  if (!scene.finished || scene.style !== style) finishScene(scene, style);
  play.step = sequence.length;
  play.done = true;
  play.before = false;
  play.tool = null;
  play.active = false;
  play.reveal = celebrate && !reducedMotion.matches ? 0 : 1;
  setMode('result', name);
  $('#compare').textContent = '看整新前';
  $('.ribbon').textContent = countStars() === levels.length ? '小屋全部修好囉！' : '煥然一新！';
  $('#prize span').textContent = (wasDone ? styles[style].title : '得到一顆星') + '　' + countStars() + ' / ' + levels.length;
  if (celebrate) {
    if (!scene.isWindow) audio.play('paint', .8);
    audio.play('finish');
    burst(240, 330, 'confetti', 80);
  }
  paint();
}

function goBack() {
  audio.play('room');
  const finished = mode === 'result' && roomCount(profile.room) === 4;
  showRoom(profile.room);
  if (finished) burst(240, 300, 'confetti', 42);
}

function burst(x, y, kind, count) {
  if (reducedMotion.matches) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 2 * Math.PI;
    const speed = (kind === 'confetti' ? 400 : 155) * (.35 + Math.random());
    const life = (kind === 'confetti' ? 1.8 : .5) * (.7 + Math.random() * .5);
    particles.push({ x, y, kind, life, max: life, dx: Math.cos(a) * speed,
      dy: Math.sin(a) * speed - speed * .49, angle: a, size: 3 + Math.random() * 8,
      color: ['#fff8bb', '#ff9d64', '#a0f99f', '#ffdf32', '#ff827d', '#70e2fb'][i % 6] });
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.globalAlpha = Math.min(1, p.life / p.max * 2);
    if (p.kind === 'glass') {
      ctx.fillStyle = '#96ebf3be';
      ctx.strokeStyle = '#ecffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-p.size, -p.size);
      ctx.lineTo(p.size, -p.size * .8);
      ctx.lineTo(0, p.size * 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'bubble') {
      ctx.fillStyle = '#abfaff99';
      ctx.strokeStyle = '#fff8e5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else sparkle(ctx, 0, 0, p.size, p.color);
    ctx.restore();
  }
}

function finishStep() {
  if (play.progress < 1 || play.pending) return;
  play.pending = true;
  play.active = false;
  play.idle = 0;
  pointer = null;
  audio.stopStroke();
  audio.play('step', .65);
  burst(240, 374, 'star', 16);
}

// Pose is a screen coordinate. Test, draw and sound all use the same contact
// point. A small offset on touch drags keeps the working end above the finger.
function moveTool(point) {
  const x = clamp(point.x, play.fitting ? 64 : 35, play.fitting ? 416 : 445);
  const top = play.fitting ? 204 : play.tool === 'brush' ? 187 : 172;
  const y = clamp(point.y, top, play.fitting ? 534 : 574);
  play.pose = { x, y, flip: x > 269 || (x >= 211 && play.pose.flip) };
  play.idle = 0;
  play.age = Math.max(play.age, .36);
  return { x, y };
}

function markHit(point) {
  play.lastHit = play.age;
  if (!play.active || play.tool === 'knock') play.started = play.age;
  play.hitPoint = point;
  updateMeter();
  finishStep();
}

function material() {
  if (play.painting || play.tool === 'brush' && scene.isWindow) return 'wood';
  if (play.tool === 'spray' || play.tool === 'sponge') return 'foam';
  if (play.tool === 'vacuum') return 'glass';
  if (['chair', 'bed'].includes(scene.level.id)) return 'fabric';
  return 'mud';
}

function act(point, speed = 0) {
  if (play.choosing || play.pending || (play.painting && play.color === null)) return;
  const { step, tool, cleared } = play;
  const { x } = point;
  const y = closeY(point.y, 1 / ratio);
  if (Math.abs(y - 377) > 243 || x < 0 || x > W) return;
  if (play.rubbing) {
    const coverage = play.painting ? brushFrame(scene, x, y) : wipe(scene, x, y, play.pose.flip);
    const progress = Math.min(1, coverage / (play.painting ? .84 : .86));
    if (progress <= play.progress) return;
    play.progress = progress;
    if (speed) audio.stroke(tool, speed, material());
    else audio.play(tool);
    if (play.age - play.lastHit > .04 || !speed) burst(x, point.y, play.painting ? 'star' : 'bubble', 3);
    markHit({ x, y });
    return;
  }

  const list = targets(scene, step);
  const next = list.findIndex((_, i) => !cleared.has(i));
  let index = -1;
  let distance = Infinity;
  list.forEach((p, i) => {
    if (cleared.has(i) || (tool === 'piece' && next !== i)) return;
    const d = Math.hypot(p.x - x, p.y - y);
    const inRange = scene.isWindow && ['spray','knock','glass'].includes(tool)
      ? Math.abs(p.x - x) <= 86 && Math.abs(p.y - y) <= 88
      : d < Math.max(46, p.r + 10);
    if (inRange && d < distance) {
      index = i;
      distance = d;
    }
  });
  if (index < 0) {
    if (play.fitting) {
      $('#instruction span').textContent = '再試一次，把它放進亮亮的空格';
      play.pose = restPose();
    }
    return;
  }
  const hit = list[index];
  const screen = displayTarget(hit);
  cleared.add(index);
  play.hits.set(index, play.age);
  play.progress = cleared.size / list.length;
  if (!speed) moveTool(screen);
  if (speed && ['sweep','duster','spray','brush','vacuum'].includes(tool)) {
    audio.stroke(tool, speed, material());
  } else audio.play(tool === 'piece' ? 'snap' : tool);
  if (play.fitting) {
    $('#instruction span').textContent = sequence[step][2];
    play.pose = restPose();
  }
  if (tool === 'knock' && scene.isWindow) {
    audio.play('shatter');
    burst(screen.x, screen.y, 'glass', 15);
  } else {
    const soap = tool === 'spray' || tool === 'brush';
    burst(screen.x, screen.y, soap ? 'bubble' : 'star', soap ? 14 : 8);
  }
  markHit(hit);
}

function position(event) {
  const r = canvas.getBoundingClientRect();
  return { x: (event.clientX - r.left) * W / r.width, y: (event.clientY - r.top) * H / r.height };
}

function inWorkArea(p) {
  return p.y >= 145 && p.y <= 610 && p.x >= 0 && p.x <= W;
}

canvas.addEventListener('pointerdown', event => {
  if (mode !== 'work' || pointer || play.pending || play.choosing || event.button !== 0) return;
  const point = position(event);
  if (!inWorkArea(point) || (play.painting && play.color === null)) return;
  event.preventDefault();
  pointer = { id: event.pointerId, down: point, last: point, time: event.timeStamp, previous: play.progress };
  canvas.setPointerCapture(pointer.id);
  play.active = true;
  const contact = moveTool(point);
  play.started = play.age;
  if (!play.fitting) act(contact);
});

canvas.addEventListener('pointermove', event => {
  if (mode !== 'work' || play.pending) return;
  const raw = position(event);
  if (!pointer) {
    if (event.pointerType === 'mouse' && !event.buttons && inWorkArea(raw)) moveTool(raw);
    return;
  }
  if (pointer.id !== event.pointerId) return;
  const a = pointer.last;
  const offset = event.pointerType === 'touch'
    ? Math.min(29, Math.hypot(raw.x - pointer.down.x, raw.y - pointer.down.y) * .65) : 0;
  const p = { x: raw.x, y: raw.y - offset };
  const length = Math.hypot(p.x - a.x, p.y - a.y);
  const speed = clamp(length / Math.max(8, event.timeStamp - pointer.time) / 1.1, .12, 1);
  pointer.time = event.timeStamp;
  pointer.last = p;
  if (inWorkArea(raw)) moveTool(p);
  if (play.fitting || play.tool === 'knock' || play.tool === 'tongs') return;
  const n = Math.ceil(length / 11);
  for (let i = 1; i <= n && !play.pending; i++) {
    const sample = { x: a.x + (p.x - a.x) * i / n, y: a.y + (p.y - a.y) * i / n };
    if (inWorkArea(sample)) act(moveTool(sample), speed);
  }
});

canvas.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return;
  if (play.fitting) {
    const end = position(event);
    if (inWorkArea(end)) act(pointer.last);
    else play.pose = restPose();
  } else if ((play.tool === 'tongs' || play.tool === 'knock') && pointer.previous === play.progress &&
      inWorkArea(position(event))) {
    // Grabbing the handle and dragging it onto a target also works.
    act(pointer.last);
  }
  releasePointer(event);
});

function releasePointer(event) {
  if (!pointer || (event?.pointerId !== undefined && pointer.id !== event.pointerId)) return;
  pointer = null;
  play.active = false;
  play.idle = 0;
  audio.stopStroke();
  if (play.fitting && event?.type !== 'pointerup') play.pose = restPose();
}

canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
window.addEventListener('blur', releasePointer);
document.addEventListener('visibilitychange', () => { if (document.hidden) releasePointer(); });
document.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
$('#sound').addEventListener('click', () => {
  profile.sound = !profile.sound;
  updateSound();
  save();
  audio.play('tap');
});
$('#help').addEventListener('click', () => {
  releasePointer();
  audio.play('tap');
  let lesson = '點一件物品，跟著小手做。\n掃走蜘蛛網，擦亮家具！\n每修好一件，就得到一顆星。';
  if (mode === 'work') {
    lesson = sequence[play.step][2].replace(/[！。]$/, '') + '。\n';
    if (play.fitting) lesson += '按住零件，拖到發光處再放開。也能直接點一下空格。';
    else if (play.painting) lesson += '沿著外框跟中間的十字刷一刷。刷過的地方就會變色！';
    else if (scene.isWindow && play.tool === 'knock') lesson += '只在遊戲裡敲一敲喔！\n真的碎玻璃請交給大人。';
    else if (!play.choosing) lesson += '工具已經準備好了。用手指滑過髒污或點一下發光處。';
    else lesson += '點下方的顏色，看看新造型！';
  }
  if (mode === 'result') lesson = '點「看整新前」比一比。回到房間後，找下一件需要幫忙的物品。';
  $('#lesson').textContent = lesson;
  $('#tutorial').showModal();
});
$('#back').addEventListener('click', goBack);
$('#return').addEventListener('click', goBack);
$('#compare').addEventListener('click', () => {
  play.reveal = 1;
  play.before = !play.before;
  $('#compare').textContent = play.before ? '看整新後' : '看整新前';
  $('.ribbon').textContent = play.before ? '整新前' :
    countStars() === levels.length ? '小屋全部修好囉！' : '煥然一新！';
  audio.play('tap');
  paint();
});
for (const id of ['replay', 'restart']) {
  $('#' + id).addEventListener('click', () => start(scene.level, true));
}

styles.forEach((style, i) => {
  const button = document.createElement('button');
  const swatch = document.createElement('i');
  swatch.style.setProperty('--swatch', style.color);
  swatch.style.borderColor = style.dark;
  swatch.dataset.symbol = ['✿', '❧', '✦'][i];
  button.append(swatch, style.title);
  button.className = 'cream';
  const choose = () => {
    if (mode !== 'work' || play.pending) return;
    if (play.choosing) return showResult(i, true);
    if (!play.painting || play.color === i) return;
    finishScene(scene, i);
    play.color = i;
    play.idle = 0;
    for (const choice of $('#styles').children) {
      choice.setAttribute('aria-pressed', choice === button);
    }
    $('#instruction span').textContent = '沿著外框和十字刷一刷！';
    audio.play('tap');
    paint();
  };
  button.addEventListener('click', choose);
  // Some mobile browsers suppress the first synthetic click after a drag.
  // Confirm the finger ended on the same swatch, then consume that tap once.
  button.addEventListener('touchend', event => {
    event.preventDefault();
    const point = event.changedTouches[0];
    if (!event.touches.length && button.contains(document.elementFromPoint(point.clientX, point.clientY))) choose();
  }, { passive: false });
  $('#styles').append(button);
});

document.addEventListener('keydown', event => {
  if ($('#tutorial').open || event.repeat) return;
  if (event.key.toLowerCase() === 'f' && document.fullscreenEnabled) {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  if (event.key === 'Escape' && !document.fullscreenElement && (mode === 'work' || mode === 'result')) goBack();
  if (event.code === 'Space' && mode === 'work' && !play.pending && !pointer && !play.choosing &&
      !(play.painting && play.color === null)) {
    event.preventDefault();
    const next = targets(scene, play.step).find((_, i) => !play.cleared.has(i));
    if (next) {
      const point = displayTarget(next);
      moveTool(point);
      act(point);
    }
  }
});

function paint() {
  const t = reducedMotion.matches ? 0 : clock;
  if (mode === 'room') {
    ctx.drawImage(roomImage, 0, 0, W, H);
    animateRoom(ctx, profile.room, profile.styles, t);
  } else if (scene) drawClose(ctx, scene, play, t, ratio);
  drawParticles();
}

function advance(seconds) {
  if ($('#tutorial').open) return;
  clock += seconds;
  if (mode === 'work') {
    play.age += seconds;
    if (!play.active) play.idle += seconds;
    if (play.pending && play.idle >= .56) {
      if (play.painting) showResult(play.color, true);
      else beginStep(play.step + 1);
    }
  }
  if (mode === 'result') play.reveal = Math.min(1, play.reveal + seconds / .72);
  for (const p of particles) {
    p.x += p.dx * seconds;
    p.y += p.dy * seconds;
    p.dy += 480 * seconds;
    p.life -= seconds;
    p.angle += seconds * 5;
  }
  particles = particles.filter(p => p.life > 0);
}

function frame(now) {
  const elapsed = (now - lastTime) / 1000;
  if (elapsed >= 1 / 40) {
    lastTime = now;
    advance(Math.min(.1, elapsed));
    paint();
  }
  requestAnimationFrame(frame);
}

window.advanceTime = ms => {
  for (let n = 0; n < ms; n += 1000 / 60) advance(Math.min(ms - n, 1000 / 60) / 1000);
  lastTime = performance.now();
  paint();
};

window.render_game_to_text = () => {
  const state = {
    mode, room: rooms[profile.room].name, sound: profile.sound, help: $('#tutorial').open,
    restored: profile.styles, stars: countStars(), coordinates: '480x854, origin top-left, x right and y down',
  };
  if (mode === 'room') {
    state.objects = levels.slice(profile.room * 4, profile.room * 4 + 4)
      .map(({ id, name, pin }) => ({ id, name, x: pin[0], y: pin[1] + sceneTop }));
  }
  if (scene) {
    state.object = scene.level.id;
    state.before = play.before;
    if (mode === 'work') {
      state.step = play.step + 1;
      state.tool = play.tool;
      state.totalSteps = sequence.length;
      state.toolPose = toolPose(play, reducedMotion.matches ? 0 : clock);
      state.color = play.color;
      state.task = $('#instruction span').textContent;
      state.progress = play.progress;
      state.transition = play.pending;
      const remaining = targets(scene, play.step).filter((_, i) => !play.cleared.has(i));
      state.targets = (play.rubbing ? remaining.slice(0, 1) : remaining).map(displayTarget);
      if (play.fitting) state.tray = state.toolPose;
      if (play.painting || play.choosing) state.styles = styles.map(style => style.title);
    }
  }
  return JSON.stringify(state);
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('離線素材載入失敗', error));
}
readSave();
updateSound();
loadArt().then(() => {
  showRoom(profile.room);
  requestAnimationFrame(frame);
}).catch(error => {
  console.error(error);
  $('#loading').textContent = '素材尚未載入，請重新整理';
});
