import { TrafficWorld, STAGES, HAZARDS, STEP, clamp } from './traffic.js';
import { Display, scenes, clock } from './display.js';

const byId = id => document.getElementById(id);
const canvas = byId('gameCanvas');
const menu = byId('menuOverlay');
const audioPanel = byId('audioPanel');
const help = byId('help');
const speed = byId('speedSlider');
const challenge = byId('obstacleChallengeToggle');
const routes = document.querySelectorAll('[data-route-mode]');
const musicModes = document.querySelectorAll('[data-music]');
const audio = new window.TrafficAudio();
const display = new Display(canvas);
const pointers = new Map();
const routeNames = ['雙線窄路', '三線市區', '四線大道', '五線快速路'];
const prefix = 'trafficLaneDefender';
function read(key, fallback) {
  try { return localStorage.getItem(prefix + key) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(prefix + key, value); }
  catch { /* Private browsing can make storage unavailable. */ }
}
function volume(key, fallback) {
  const value = Number(read(key, fallback));
  return Number.isFinite(value) ? clamp(value, 0, 1) : fallback;
}
let sfx = volume('SfxVolume', .74);
let music = volume('MusicVolume', .34);
let muted = read('Muted', 'false') === 'true';
let best = Math.max(0, Number(read('BestScore', '0')) || 0);
let preference = 'auto';
let lastRoute = -1;
let selected = null;
let mode = 'menu';
let accumulator = 0;
let lastFrame = 0;
let testMonitor;
let world = new TrafficWorld();
let pendingMove = null;

function setMode(next) {
  mode = next;
  pointers.clear();
  pendingMove = null;
  lastFrame = 0;
  accumulator = 0;
  byId('arcade').dataset.mode = mode;
  menu.hidden = mode !== 'menu';
  byId('course').hidden = mode === 'menu';
  byId('course').inert = mode !== 'playing';
  byId('driveTools').hidden = mode !== 'playing';
  byId('pauseOverlay').hidden = mode !== 'paused';
  byId('gameOverOverlay').hidden = mode !== 'gameover';
  if (mode === 'playing') canvas.focus({ preventScroll: true });
  if (mode === 'paused') byId('resumeBtn').focus();
  if (mode === 'gameover') byId('restartBtn').focus();
  if (mode === 'menu') byId('bestScore').textContent = best;
}

function setRoute(value) {
  preference = /^[0-3]$/.test(value) ? value : 'auto';
  for (const btn of routes) btn.setAttribute('aria-pressed', String(preference === btn.dataset.routeMode));
}
function slider(input, label, value) {
  const percent = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
  input.style.setProperty('--progress', percent * 100 + '%');
  byId(label).textContent = value;
}
function setSpeed() { slider(speed, 'speedDisplay', speed.valueAsNumber.toFixed(1) + '×'); }
function syncAudio() {
  audio.volumes(sfx, music, muted);
  for (const [id, value] of [['sfx', sfx], ['music', music]]) {
    const input = byId(id + 'VolumeSlider');
    input.value = Math.round(100 * value);
    slider(input, id + 'Label', input.value + '%');
  }
  byId('muteBtn').textContent = muted ? '開啟聲音' : '全部靜音';
  if (muted || sfx === 0) audio.cancelTest();
  testLabel();
  for (const btn of musicModes) btn.setAttribute('aria-pressed', String(audio.musicMode === btn.dataset.music));
}
function showAudio() {
  byId('soundTestBtn').hidden = mode !== 'menu';
  syncAudio();
  audioPanel.showModal();
}
function testLabel() {
  const testing = audio.diagnostics().testing;
  const disabled = muted || sfx === 0;
  byId('soundTestBtn').disabled = disabled;
  byId('soundTestBtn').textContent = disabled ? '開啟音效後即可試聽' : testing ? '停止測試' : '測試車種音效';
  if (!testing) clearInterval(testMonitor);
}
audioPanel.addEventListener('close', () => { audio.cancelTest(); testLabel(); });
byId('soundTestBtn').onclick = () => {
  audio.test();
  clearInterval(testMonitor);
  testMonitor = setInterval(testLabel, 300);
  testLabel();
};
function toggleMute() {
  muted = !muted;
  save('Muted', muted);
  syncAudio();
}
byId('muteBtn').onclick = toggleMute;
byId('volumeBtn').onclick = byId('pauseAudio').onclick = showAudio;
byId('helpBtn').onclick = byId('pauseHelp').onclick = () => help.showModal();
for (const button of routes) button.onclick = () => {
  setRoute(button.dataset.routeMode);
  save('RouteMode', preference);
};
for (const button of musicModes) button.onclick = () => {
  audio.setMusic(button.dataset.music);
  save('MusicMode', button.dataset.music);
  syncAudio();
};
byId('sfxVolumeSlider').oninput = e => {
  sfx = e.target.valueAsNumber / 100;
  save('SfxVolume', sfx);
  syncAudio();
};
byId('musicVolumeSlider').oninput = e => {
  music = e.target.valueAsNumber / 100;
  save('MusicVolume', music);
  syncAudio();
};
speed.oninput = setSpeed;
document.addEventListener('click', event => {
  if (event.target.closest('button')) { audio.unlock(); audio.cue('click'); }
}, true);

function onEvent(name, source, strength) {
  if (name === 'swipe' || name === 'brake') selected = source.id;
  display.event(name, source, strength, world);
  audio.cue(name, source, strength);
}
function startGame() {
  lastRoute = preference === 'auto' ? (lastRoute + 1) % 4 : Number(preference);
  world = new TrafficWorld({ lanes: lastRoute + 2, speed: speed.valueAsNumber,
    challenge: challenge.checked, onEvent });
  selected = world.cars[0].id;
  display.reset();
  audio.start();
  setMode('playing');
  resize();
}
function pause() {
  if (mode !== 'playing') return;
  byId('pauseStats').textContent = STAGES[world.stage] + '　' + clock(world.time) + '　' + world.score + ' 分';
  audio.pause();
  setMode('paused');
}
function resume() {
  if (mode !== 'paused') return;
  setMode('playing');
  audio.resume();
}
function finish() {
  const reasons = { 'head-on': '迎面碰撞', 'side': '換道擦撞', 'rear-end': '追撞' };
  const manual = !world.crash;
  if (manual) audio.cue('manual');
  audio.stop();
  byId('gameOverTitle').textContent = manual ? '本局結束' : reasons[world.reason];
  let hint = '留意紅色警示，提早將其中一輛車移到空車道。';
  if (world.crash?.a.stuck || world.crash?.b.stuck) hint = '點擊路障桶放行，別讓受困車擋住車道。';
  else if (world.reason === 'side') hint = '重車轉向較慢，換道時多留一點距離。';
  else if (world.reason === 'rear-end') hint = '留意前車煞車燈，提早減速或換道。';
  byId('gameOverMessage').textContent = manual ? '已安全放行 ' + world.passed + ' 輛車。' : hint;
  byId('finalScore').textContent = world.score;
  byId('finalBestScore').textContent = best;
  byId('finalNearMiss').textContent = world.near;
  byId('finalPassed').textContent = world.passed;
  byId('summary').textContent = [clock(world.time), STAGES[world.stage], world.lanes + ' 線',
    world.speed.toFixed(1) + '×', world.challenge ? '清除 ' + world.stats.cleared + ' 件路障' : '一般模式'].join(' · ');
  setMode('gameover');
}
byId('startBtn').onclick = byId('restartBtn').onclick = startGame;
byId('pauseBtn').onclick = pause;
byId('resumeBtn').onclick = resume;
byId('pauseEnd').onclick = byId('endGameBtn').onclick = finish;
byId('backToMenuBtn').onclick = () => { setMode('menu'); byId('startBtn').focus(); };
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  pause();
  audio.cancelTest();
  testLabel();
});

function resize() {
  if (mode === 'menu') return;
  const scale = clamp(canvas.clientWidth * (window.devicePixelRatio || 1) / world.width, .66, 1.5);
  canvas.width = Math.round(world.width * scale);
  canvas.height = Math.round(world.height * scale);
  display.draw(world, selected, 0);
}
function pickup(clientX, clientY) {
  const bounds = canvas.getBoundingClientRect();
  return { x: (clientX - bounds.left) * 1440 / bounds.width, y: (clientY - bounds.top) * 810 / bounds.height,
    unit: 1440 / bounds.width };
}
function changeLane(id, delta) {
  const car = world.cars.find(c => c.id === id);
  if (car?.changing && car.progress > .64) {
    pendingMove = { id, delta, deadline: world.time + .2 };
    return;
  }
  world.move(id, delta);
}
canvas.onpointerdown = e => {
  if (mode !== 'playing' || e.button !== 0) return;
  e.preventDefault();
  audio.unlock();
  canvas.focus({ preventScroll: true });
  const p = pickup(e.clientX, e.clientY);
  const o = world.obstacles.find(item => Math.hypot(p.x - item.x, p.y - item.y) < clamp(20 * p.unit, 38, 54));
  if (o) { world.clear(o.id); return; }
  let bestHit = Infinity, target;
  for (const car of world.cars) {
    const dx = Math.abs(car.x - p.x), dy = Math.abs(car.y - p.y);
    const cost = dx / car.w + dy / car.h;
    if (dx > car.w / 2 + 13 || dy > Math.max(car.h / 2 + 13, Math.min(22 * p.unit, 46))) continue;
    if (cost < bestHit) { bestHit = cost; target = car; }
  }
  if (!target) return;
  selected = target.id;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { id: selected, y: p.y, threshold: clamp(13 * p.unit, 14, 32) });
};
canvas.onpointermove = e => {
  const drag = pointers.get(e.pointerId);
  if (!drag || mode !== 'playing') return;
  const delta = pickup(e.clientX, e.clientY).y - drag.y;
  if (Math.abs(delta) < drag.threshold) return;
  changeLane(drag.id, Math.sign(delta));
  pointers.delete(e.pointerId);
};
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
function cycle(direction) {
  const cars = world.cars.filter(c => c.x >= 0 && c.x <= 1440);
  if (!cars.length) return;
  const index = cars.findIndex(car => car.id === selected);
  selected = cars[(index + direction + cars.length) % cars.length].id;
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { byId('fullBtn').hidden = true; }
}
byId('fullBtn').onclick = fullscreen;
byId('fullBtn').hidden = !document.fullscreenEnabled;
window.addEventListener('resize', resize);
document.addEventListener('fullscreenchange', resize);
byId('nextCar').onclick = () => cycle(1);
for (const button of document.querySelectorAll('[data-move]')) {
  button.onclick = () => changeLane(selected, Number(button.dataset.move));
}
byId('brakeBtn').onclick = byId('holdBtn').onclick = () => world.brake(selected);
window.addEventListener('keydown', e => {
  if (help.open || audioPanel.open || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === 'f') { fullscreen(); return; }
  if (key === 'm') { toggleMute(); return; }
  if (key === 'p' || (key === 'escape' && !document.fullscreenElement)) {
    if (mode === 'playing') pause();
    else if (mode === 'paused') resume();
    return;
  }
  if (mode === 'menu' && key === 'enter' && !e.target.closest('button,a,input')) { startGame(); return; }
  if (mode !== 'playing') return;
  if (key === 'tab') cycle(e.shiftKey ? -1 : 1);
  else if (key === 'arrowup' || key === 'w') changeLane(selected, -1);
  else if (key === 'arrowdown' || key === 's') changeLane(selected, 1);
  else if (key === ' ') world.brake(selected);
  else if (key === 'e' && world.obstacles.length) world.clear(world.obstacles[0].id);
  else return;
  e.preventDefault();
});

function advance(seconds) {
  if (mode !== 'playing' && mode !== 'impact') return;
  if (mode === 'playing') {
    accumulator += seconds;
    while (accumulator + 1e-10 >= STEP) {
      if (pendingMove) {
        const c = world.cars.find(car => car.id === pendingMove.id);
        if (!c || pendingMove.deadline < world.time) pendingMove = null;
        else if (!c.changing) { world.move(c.id, pendingMove.delta); pendingMove = null; }
      }
      world.step();
      accumulator -= STEP;
      if (world.over) {
        audio.stop();
        setMode('impact');
        break;
      }
    }
    if (world.score > best) { best = world.score; save('BestScore', best); }
    if (!world.cars.some(c => c.id === selected)) {
      selected = world.cars.find(c => c.x >= 0 && c.x <= 1440)?.id ?? null;
    }
    if (mode === 'playing') audio.update(world);
  }
  display.draw(world, selected, Math.min(seconds, .1));
  if (innerHeight >= innerWidth) {
    const status = [STAGES[world.stage], clock(world.time), world.score + ' 分', '連擊 ' + world.combo].join('　');
    if (byId('phoneStats').value !== status) byId('phoneStats').value = status;
  }
  if (mode === 'impact' && display.crashAge > .78) finish();
}
function loop(now) {
  const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0;
  lastFrame = now;
  // Pause on a suspended renderer rather than replaying unseen hazards on return.
  if (elapsed > 1 && mode === 'playing') pause();
  else advance(Math.max(0, Math.min(elapsed, .5)));
  requestAnimationFrame(loop);
}
window.advanceTime = ms => {
  if (!(ms > 0 && Number.isFinite(ms))) return;
  let remaining = ms / 1000;
  while (remaining > 1e-9 && (mode === 'playing' || mode === 'impact')) {
    const chunk = Math.min(remaining, .1);
    advance(chunk);
    remaining -= chunk;
  }
  lastFrame = 0;
};
window.render_game_to_text = () => {
  const mix = audio.diagnostics();
  const stats = world.stats;
  return JSON.stringify({
    coordinateSystem: '1440x810 world, origin top left, x right, y down; vehicle centres',
    state: mode, time: world.time, endReason: mode === 'gameover' ? world.reason || 'manual' : world.reason,
    score: world.score, bestScore: best, passed: world.passed, combo: world.combo,
    comboMultiplier: world.multiplier, nearMissCount: world.near, stage: STAGES[world.stage],
    routeMode: { name: routeNames[world.lanes-2], laneCount: world.lanes },
    cityStyle: { name: scenes[world.city], index: world.city, durationSeconds: 35 },
    lanes: Array.from({ length: world.lanes }, (_, index) => ({ index, centerY: world.center(index) })),
    shoulders: [-1, world.lanes].map(slot => ({ slot, centerY: world.center(slot) })),
    selectedCarId: selected, cars: world.cars.map(c => ({
      id: c.id, sprite: c.type, x: c.x, y: c.y, width: c.w, height: c.h, laneIndex: c.lane,
      direction: c.dir > 0 ? 'right' : 'left', speed: Math.abs(c.vx), vx: c.vx, braking: c.braking,
      changingLane: c.changing, parkedOnShoulder: c.parked, stuck: c.stuck, speedEffect: c.effect
    })),
    warnings: world.warnings.map(w => ({ laneIndex: w.car.lane, direction: w.partner ? 'both' : w.car.dir > 0 ? 'right' : 'left',
      remainingMs: Math.round((w.due - world.time)*1000) })),
    safety: { minSpawnReactionTime: world.minReaction, maxActiveConflicts: world.maxConflicts },
    obstacleChallenge: { enabled: world.challenge, menuChecked: challenge.checked, maxActive: world.obstacleLimit,
      effects: Object.entries(HAZARDS).map(([type, details]) => ({ type, label: details[0], effectLabel: details[1] })) },
    obstacles: world.obstacles.map(o => ({ ...o, laneIndex: o.lane, armed: o.age >= .65, holdingCarId: o.holding || null })),
    obstacleClearCount: stats.cleared, obstacleStuckCount: stats.stuck, obstacleLaneChangeCount: stats.swerves,
    obstacleSlowCount: stats.slowed, obstacleSpeedUpCount: stats.boosted, stats, audio: mix,
    audioState: mix.state, audioEnabled: !muted, volume: { sfx, music, panelVisible: audioPanel.open },
    vehicleSoundBuffersLoaded: mix.vehicleSoundBuffersLoaded, vehicleSoundLoadFailures: mix.vehicleSoundLoadFailures
  });
};
const home = document.querySelector('[data-world-home]');
home.hidden = !/\/games\/traffic-lane-defender\/(?:index\.html)?$/.test(location.pathname);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./service-worker.js').catch(error => console.warn('離線快取登錄失敗', error));
}
setRoute(read('RouteMode', 'auto'));
setSpeed();
if (read('MusicMode', '') === 'classic') audio.setMusic('classic');
syncAudio();
setMode('menu');
requestAnimationFrame(loop);

// Browser recording consumes the same final mix as the speakers.
export function recordingStream() { return audio.recordingStream(); }
