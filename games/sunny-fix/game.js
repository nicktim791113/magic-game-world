import { rooms, levels, styles, stepsFor } from './levels.js';
import { WorkshopAudio } from './audio.js';
import {
  W, H, sceneTop, tray, loadArt, roomRegion, roomArt, animateRoom, createScene,
  drawClose, finishScene, targets, wipe, sparkle, closeY,
} from './scenes.js';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.scale(2, 2);
const audio = new WorkshopAudio();
const saveKey = 'sunnyFix.v1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const profile = { room: 0, sound: true, styles: {}, resume: {} };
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
      if (Number.isInteger(step) && step >= 0 && step < 5) profile.resume[id] = step;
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

function beginStep(step) {
  pointer = null;
  play = {
    step, cleared: new Set(), tool: sequence[step][0], progress: 0, idle: 0,
    before: false, drag: null, effect: null, pending: false,
  };
  profile.resume[scene.level.id] = step;
  save();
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
  $('#gauge').hidden = $('#restart').hidden = step === 4;
  $('#styles').hidden = step !== 4;
  updateMeter();
  paint();
}

function updateMeter() {
  const { step, progress } = play;
  const percent = Math.round(progress * 100);
  $('#gauge div').style.width = percent + '%';
  $('#gauge output').textContent = step === scene.washStep ? percent + '%' :
    play.cleared.size + ' / ' + targets(scene, step).length;
}

function showResult(style, celebrate) {
  const { id, name } = scene.level;
  const wasDone = id in profile.styles;
  profile.styles[id] = style;
  delete profile.resume[id];
  save();
  finishScene(scene, style);
  play.step = 5;
  play.before = false;
  play.tool = null;
  play.drag = null;
  play.reveal = celebrate && !reducedMotion.matches ? 0 : 1;
  setMode('result', name);
  $('#compare').textContent = '看整新前';
  $('.ribbon').textContent = countStars() === levels.length ? '小屋全部修好囉！' : '煥然一新！';
  $('#prize span').textContent = (wasDone ? styles[style].title : '得到一顆星') + '　' + countStars() + ' / ' + levels.length;
  if (celebrate) {
    audio.play('paint', .8);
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
  play.drag = null;
  play.idle = 0;
  pointer = null;
  audio.play('step', .7);
  burst(240, 374, 'star', 16);
}

function act(point) {
  const { step, tool, cleared } = play;
  if (step > 3 || play.pending) return;
  const list = targets(scene, step);
  const y = closeY(point.y, 1 / ratio);
  if (step === scene.washStep) {
    const old = play.progress;
    play.progress = Math.min(1, wipe(scene, point.x, y) / .86);
    if (play.progress <= old) return;
    audio.play(tool);
    if (Math.random() < .33 || !play.effect) burst(point.x, point.y, 'bubble', 2);
  } else {
    let index = -1;
    let distance = Infinity;
    const next = list.findIndex((_, i) => !cleared.has(i));
    list.forEach((item, i) => {
      if (cleared.has(i)) return;
      if (step === 3 && !scene.isWindow && next !== i) return;
      const d = Math.hypot(item.x - point.x, item.y - y);
      const inRange = scene.isWindow && step >= 2
        ? Math.abs(item.x - point.x) <= 88 && Math.abs(item.y - y) <= 92
        : d < Math.max(49, item.r + 14);
      if (inRange && d < distance) {
        distance = d;
        index = i;
      }
    });
    if (index < 0) {
      if (step === 3) {
        $('#instruction span').textContent = '跟著小手，放到發光的地方';
        play.idle = .86;
      }
      return;
    }
    const hit = displayTarget(list[index]);
    cleared.add(index);
    play.progress = cleared.size / list.length;
    audio.play(step === 3 ? 'snap' : tool === 'glue' ? 'pop' : tool);
    if (step === 3) $('#instruction span').textContent = sequence[step][2];
    if (step === 2 && scene.isWindow) {
      audio.play('shatter');
      burst(hit.x, hit.y, 'glass', 24);
    } else {
      if (step < 2) audio.play('pop');
      burst(hit.x, hit.y, 'star', 11);
    }
  }
  play.effect = { ...point, expires: clock + .34 };
  updateMeter();
  finishStep();
}

function position(event) {
  const r = canvas.getBoundingClientRect();
  return { x: (event.clientX - r.left) * W / r.width, y: (event.clientY - r.top) * H / r.height };
}

canvas.addEventListener('pointerdown', event => {
  if (mode !== 'work' || pointer || play.pending || play.step >= 4 || event.button !== 0) return;
  event.preventDefault();
  const point = position(event);
  pointer = { id: event.pointerId, last: point, fromTray: Math.hypot(point.x - tray.x, point.y - tray.y) < 79 };
  canvas.setPointerCapture(pointer.id);
  play.idle = 0;
  if (play.step !== 3 || pointer.fromTray) play.drag = point;
  if (play.step < 3) act(point);
});

canvas.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  const p = position(event);
  const a = pointer.last;
  pointer.last = p;
  play.idle = 0;
  if (play.drag) play.drag = p;
  if (play.step === 3) return;
  const steps = Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / 13);
  for (let i = 1; i <= steps && !play.pending; i++) {
    act({ x: a.x + (p.x - a.x) * i / steps, y: a.y + (p.y - a.y) * i / steps });
  }
});

canvas.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return;
  if (play.step === 3) act(position(event));
  releasePointer(event);
});

function releasePointer(event) {
  if (pointer?.id !== event.pointerId) return;
  pointer = null;
  play.drag = null;
}

canvas.addEventListener('pointercancel', releasePointer);
canvas.addEventListener('lostpointercapture', releasePointer);
document.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
$('#sound').addEventListener('click', () => {
  profile.sound = !profile.sound;
  updateSound();
  save();
  audio.play('tap');
});
$('#help').addEventListener('click', () => {
  audio.play('tap');
  let lesson = '點一件物品，跟著小手做。\n掃走蜘蛛網，擦亮家具！\n每修好一件，就得到一顆星。';
  if (mode === 'work') {
    lesson = sequence[play.step][2] + '。\n';
    if (play.step === 3) lesson += '從左下角拿起新零件，拖到發光處。也能直接點一下空格。';
    else if (scene.isWindow && play.step === 2) lesson += '只在遊戲裡敲一敲喔！\n真的碎玻璃請交給大人。';
    else if (play.step < 3) lesson += '工具已經準備好了。用手指滑過髒污或點一下發光處。';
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
    if (mode === 'work' && play.step === 4) showResult(i, true);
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
  if (event.code === 'Space' && mode === 'work' && !play.pending && !pointer && play.step < 4) {
    event.preventDefault();
    const next = targets(scene, play.step).find((_, i) => !play.cleared.has(i));
    if (next) act(displayTarget(next));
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
    play.idle += seconds;
    if (play.effect?.expires < clock) play.effect = null;
    if (play.pending && play.idle >= .42) beginStep(play.step + 1);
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
      state.task = sequence[play.step][2];
      state.progress = play.progress;
      state.transition = play.pending;
      const remaining = targets(scene, play.step).filter((_, i) => !play.cleared.has(i));
      state.targets = (play.step === scene.washStep ? remaining.slice(0, 1) : remaining).map(displayTarget);
      if (play.step === 3) state.tray = tray;
      if (play.step === 4) state.styles = styles.map(style => style.title);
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
