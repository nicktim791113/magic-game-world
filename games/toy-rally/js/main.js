import { colors, courses, createTrack, createRace, stepRace, useBoost, cancelDrift, driftBoostDuration, laps, laneLimit } from './race.js';
import { createFriends } from './friends.js';
import { createView } from './scene.js';
import { createGarage } from './garage.js';
import { enableSound, setMuted, updateSound, cue } from './sound.js';

const byId = id => document.getElementById(id);
const canvas = byId('road');
const hud = byId('hud');
const menu = byId('menu');
const pausePanel = byId('break');
const resultPanel = byId('result');
const keyMap = {
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
  ArrowDown:'brake', KeyS:'brake', Space:'boost',
};
const held = new Map();
const active = new Set();
const markers = [];
let selected = 0;
let race, view, track, previousMode;
let lastFrame = 0, pendingTime = 0;
let drag = null, steering = 0;
let muted = false;
const getView = () => view ??= createView(canvas);
const garage = createGarage(getView,() => choose(selected));
const settings = garage.selection;
const friends = createFriends({ settings, course:() => courses[selected], load:begin,
  restoreSelection(index, car) {
    Object.assign(settings,car);
    garage.summary();
    choose(index);
  },
  stop:showMenu, frame:receiveFrame, clock });

// The original records were all set in races against five opponents.
function bestKey(id) {
  return 'toyRally.best.v1.' + id + (settings.opponents === 5 ? '' : '.vs' + settings.opponents);
}

function best(id) {
  try { return Number(localStorage.getItem(bestKey(id))) || null; }
  catch { return null; }
}

function clock(seconds) {
  const two = n => String(n).padStart(2,'0');
  const ticks = Math.round(seconds * 100);
  return two(Math.floor(ticks / 6000)) + ':' + two(Math.floor(ticks / 100) % 60) + '.' + two(ticks % 100);
}

function choose(index) {
  selected = index;
  courses.forEach(({id},i) => {
    const time = best(id);
    byId(id).setAttribute('aria-pressed',String(i === selected));
    byId(id).querySelector('span').textContent = time ? '最佳 ' + clock(time) : ['入門','進階','挑戰'][i];
  });
}

courses.forEach(({id,title},i) => {
  const button = document.createElement('button');
  button.id = id;
  button.className = 'course';
  button.style.setProperty('--picture','url("./art/' + id + '.webp")');
  button.innerHTML = '<strong>' + title + '</strong><small><i>' + '★'.repeat(i+1) +
    '</i><span></span></small><svg aria-hidden="true"><use href="#check"/></svg>';
  button.onclick = () => {
    choose(i);
    enableSound();
    cue('select');
  };
  byId('tracks').append(button);
});
choose(0);

function makeMap() {
  byId('field-size').textContent = race.drivers.length;
  byId('position').hidden = race.drivers.length === 1;
  byId('solo').hidden = race.drivers.length > 1;
  const map = byId('map');
  const route = [];
  for (let i=0; i<120; i++) {
    const p = track.frame(track.length * i / 120).position;
    route.push(p.x.toFixed(1) + ',' + p.z.toFixed(1));
  }
  map.innerHTML = '<polygon points="' + route.join(' ') + '" stroke="#132449" stroke-width="8"/>' +
    '<polygon points="' + route.join(' ') + '" stroke="#fff5d8" stroke-width="4"/>';
  markers.length = 0;
  race.drivers.forEach(({paint},i) => {
    const dot = document.createElementNS(map.namespaceURI,'circle');
    dot.setAttribute('r',i ? 2.6 : 4.5);
    dot.setAttribute('fill','#' + paint.toString(16).padStart(6,'0'));
    dot.setAttribute('stroke',i || paint === 0xffffff ? '#14224c' : '#fff');
    dot.setAttribute('stroke-width',1.2);
    markers.push(dot);
  });
  map.append(...markers.slice().reverse());
}

function showSignal() {
  const signal = byId('signal');
  signal.hidden = race.mode === 'loading' || race.time >= 0.8;
  if (signal.hidden) return;
  const count = Math.ceil(race.countdown);
  const light = count > 1 ? 'red' : count ? 'amber' : 'green';
  signal.dataset.light = light;
  const label = count ? String(count) : '出發！';
  if (byId('count').textContent !== label) byId('count').textContent = label;
}

function repaint() {
  if (!race) return;
  view.draw(race);
  byId('rank').textContent = race.rank;
  byId('lap').textContent = '第 ' + race.lap + ' / ' + laps + ' 圈';
  byId('time').textContent = clock(race.time);
  byId('speed').firstElementChild.textContent = Math.round(race.player.speed * 3.6);
  const drift = byId('drift');
  const burst = race.driftBoost > 0;
  const charged = race.driftCharge === 1;
  drift.hidden = !burst && race.driftCharge < 0.12;
  if (!drift.hidden) {
    drift.classList.toggle('charged',charged);
    drift.classList.toggle('burst',burst);
    drift.firstElementChild.textContent = burst ? '甩尾衝刺！' : charged ? '放手衝刺！' : '甩尾蓄力';
    drift.style.setProperty('--charge',burst ? race.driftBoost / driftBoostDuration : race.driftCharge);
  }
  byId('swipe-hint').hidden = race.time > 2 || steering !== 0 || !drift.hidden;
  const banner = byId('banner');
  const crossing = race.lap > 1 && race.time - race.lapStart < 1.15;
  showSignal();
  if (race.mode === 'loading') banner.textContent = '等待車手到齊…';
  else if (race.mode === 'waiting') banner.textContent = '完賽！等待其他車手…';
  else if (crossing) banner.textContent = race.lap === laps ? '最後一圈！' : '第 ' + race.lap + ' 圈';
  else banner.textContent = '';
  byId('boost').classList.toggle('ready',race.stars === 3);
  byId('power').textContent = race.boost > 0 ? '衝刺中' : race.stars === 3 ? '加速！' : '集星加速';
  hud.classList.toggle('boosting',race.boost > 0);
  hud.classList.toggle('pickup',race.flash > 0);
  hud.classList.toggle('bump',race.bump > 0);
  Array.from(byId('stars').children).forEach((star,i) => star.classList.toggle('lit',i < race.stars));
  markers.forEach((dot,i) => {
    dot.style.display = race.drivers[i].dnf ? 'none' : '';
    const {position} = track.frame(race.drivers[i].distance);
    dot.setAttribute('cx',position.x);
    dot.setAttribute('cy',position.z);
  });
}

function setControl(id, key) {
  // Consume taps immediately, even if the pointer is released before the next frame.
  if (key === 'boost' && !race?.online) useBoost(race,cue);
  if (key) held.set(id,key);
  else held.delete(id);
  active.clear();
  for (const name of held.values()) active.add(name);
  if (race?.online && driving()) transmit(key === 'boost');
  for (const button of document.querySelectorAll('[data-key]')) {
    button.classList.toggle('held',active.has(button.dataset.key));
  }
}

function clearControls() {
  stopDrag(true);
  held.clear();
  setControl(null);
}

function showMenu() {
  pausePanel.close();
  resultPanel.close();
  race = null;
  updateSound(null);
  clearControls();
  menu.hidden = false;
  hud.hidden = byId('pause').hidden = true;
  byId('help').hidden = false;
  choose(selected);
}

function start() {
  begin(courses[selected].id);
}

function begin(courseId, roster, you) {
  pausePanel.close();
  resultPanel.close();
  clearControls();
  enableSound();
  try {
    getView();
    if (track?.id !== courseId) track = createTrack(courses.find(c => c.id === courseId));
    race = createRace(track,roster ? { opponents:roster.length - 1 } : settings);
    if (roster) {
      race.mode = 'loading';
      race.online = true;
      const order = [roster.find(c => c.id === you), ...roster.filter(c => c.id !== you)];
      order.forEach(({ id,color,style },i) => {
        Object.assign(race.drivers[i], { number:id, paint:colors[color], style });
      });
    }
    byId('pause').setAttribute('aria-label',roster ? '離開比賽' : '暫停比賽');
    byId('pause').querySelector('use').setAttribute('href',roster ? '#back' : '#pause-icon');
    view.load(track,race.drivers);
    view.resize();
    makeMap();
    repaint();
  } catch (error) {
    console.error(error);
    showMenu();
    byId('error').showModal();
    return;
  }
  menu.hidden = byId('help').hidden = true;
  hud.hidden = byId('pause').hidden = false;
  document.activeElement?.blur();
  pendingTime = 0;
  lastFrame = performance.now();
  if (!roster) cue('tick');
  return true;
}

function transmit(boost = false) {
  friends.input(Number(active.has('right')) - Number(active.has('left')) || steering, active.has('brake'), boost);
}

// Local best times and solo physics never consume a network result. The
// renderer follows our own car at index 0, regardless of the seating order.
function receiveFrame(message) {
  if (!race?.online) return;
  const { cars, time, countdown } = message;
  const self = cars.find(c => c.id === race.player.number);
  const { rank,lap,lapStart,stars,boost,bump,flash,driftAngle,driftCharge,driftBoost } = self;
  Object.assign(race, { time,countdown,rank,lap,lapStart,stars,boost,bump,flash,driftAngle,driftCharge,driftBoost });
  race.collected = new Set(self.collected.map(i => track.items[i]));
  for (const driver of race.drivers) {
    const target = cars.find(c => c.id === driver.number);
    const { speed,sideSpeed,finish,dnf,driftAngle } = target;
    Object.assign(driver, { speed,sideSpeed,finish,dnf,driftAngle,target });
    if (countdown || finish !== null || race.mode === 'loading') {
      driver.distance = target.distance;
      driver.lane = target.lane;
    }
  }
  race.mode = self.finish !== null ? 'waiting' : countdown ? 'countdown' : 'racing';
  for (const event of self.events) cue(event);
}

function drawOnline(seconds) {
  if (driving()) transmit();
  // Smooth the gap between authoritative 20 Hz updates on faster displays.
  const amount = Math.min(1, seconds / 0.05);
  for (const d of race.drivers) {
    if (!d.target) continue;
    d.distance += (d.target.distance - d.distance) * amount;
    d.lane += (d.target.lane - d.lane) * amount;
  }
  updateSound(driving() ? race : null, active.has('brake'));
  repaint();
}

function pause() {
  if (race?.online) {
    clearControls();
    friends.confirmExit();
    return;
  }
  if (!race || !['countdown','racing'].includes(race.mode)) return;
  previousMode = race.mode;
  race.mode = 'paused';
  updateSound(race,false);
  clearControls();
  pausePanel.showModal();
}

function resume() {
  if (race?.mode !== 'paused') return;
  enableSound();
  pausePanel.close();
  race.mode = previousMode;
  lastFrame = performance.now();
  document.activeElement?.blur();
}

function finish() {
  clearControls();
  const previous = best(track.id);
  byId('place').textContent = settings.opponents === 0 ? '練習完成！' : race.rank === 1 ? '冠軍！' : '第 ' + race.rank + ' 名';
  byId('total').textContent = clock(race.time);
  const field = settings.opponents === 0 ? '單人' : settings.opponents + ' 台對手';
  byId('course-name').textContent = track.title + '・' + field + '・' + laps + ' 圈完賽';
  if (!previous || race.time < previous) {
    try {
      localStorage.setItem(bestKey(track.id),String(race.time));
      byId('record').textContent = previous ? '刷新最佳紀錄！' : '第一筆完賽紀錄！';
    } catch { byId('record').textContent = '這台裝置無法儲存紀錄'; }
  } else {
    byId('record').textContent = '最佳紀錄 ' + clock(previous);
  }
  resultPanel.showModal();
}

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

byId('fullscreen').hidden = !document.fullscreenEnabled;
byId('fullscreen').onclick = fullscreen;
byId('sound').onclick = () => {
  muted = !muted;
  setMuted(muted);
  enableSound();
  updateSound(race,active.has('brake'));
  cue('select');
  byId('sound').querySelector('use').setAttribute('href',muted ? '#mute' : '#speaker');
  byId('sound').setAttribute('aria-label',muted ? '開啟音效' : '關閉音效');
};
byId('start').onclick = start;
byId('help').onclick = () => byId('instructions').showModal();
byId('pause').onclick = pause;
// A second finger doesn't always generate a click while another is steering.
byId('pause').onpointerdown = event => {
  if (event.pointerType === 'touch') {
    event.preventDefault();
    pause();
  }
};
byId('resume').onclick = resume;
pausePanel.oncancel = event => { event.preventDefault(); resume(); };
resultPanel.oncancel = event => { event.preventDefault(); showMenu(); };
for (const button of document.querySelectorAll('.restart')) button.onclick = start;
for (const button of document.querySelectorAll('.choose')) button.onclick = showMenu;
// Only one pointer steers. A second thumb can brake or use a star without
// moving the steering origin, even if it touched the screen first.
function driving() {
  return race?.mode === 'countdown' || race?.mode === 'racing';
}

function stopDrag(cancelled) {
  if (cancelled && race) cancelDrift(race);
  const id = drag?.id;
  drag = null;
  steering = 0;
  if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

canvas.onpointerdown = event => {
  if (!driving() || drag || event.button !== 0) return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);
  const range = Math.min(76,Math.max(46,Math.min(innerWidth,innerHeight) * 0.15));
  drag = { id:event.pointerId, origin:event.clientX, range };
};
canvas.onpointermove = event => {
  if (drag?.id !== event.pointerId) return;
  const offset = event.clientX - drag.origin;
  const amount = Math.min(Math.abs(offset),drag.range);
  // Let the origin follow long swipes so reversing never needs a full-screen drag.
  drag.origin = event.clientX - Math.sign(offset) * amount;
  steering = Math.sign(offset) * Math.max(0,amount - 5) / (drag.range - 5);
};
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = event => {
  if (drag?.id === event.pointerId) stopDrag(event.type !== 'pointerup');
};
for (const name of ['selectstart','contextmenu']) {
  document.addEventListener(name,event => { if (driving()) event.preventDefault(); });
}

for (const button of document.querySelectorAll('[data-key]')) {
  button.onpointerdown = event => {
    if (!driving() || event.button !== 0) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    setControl(event.pointerId,button.dataset.key);
  };
  button.onpointerup = button.onlostpointercapture = button.onpointercancel = event => setControl(event.pointerId);
}

window.addEventListener('keydown',event => {
  if (event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
  if (event.code === 'KeyF' && !event.repeat) fullscreen();
  if (!race) {
    if (event.code === 'Enter' && document.activeElement === document.body) start();
    if (['ArrowUp','ArrowDown'].includes(event.code)) {
      event.preventDefault();
      choose((selected + (event.code === 'ArrowDown' ? 1 : 2)) % courses.length);
      byId('start').focus();
    }
    return;
  }
  if ((event.code === 'Escape' || event.code === 'KeyP') && !event.repeat) {
    event.preventDefault();
    pause();
  }
  if (keyMap[event.code]) {
    event.preventDefault();
    if (!event.repeat) setControl(event.code,keyMap[event.code]);
  }
});
window.addEventListener('keyup', event => { if (keyMap[event.code]) setControl(event.code); });
function focusLost() {
  if (race?.online) clearControls();
  else pause();
}
window.addEventListener('blur',focusLost);
document.addEventListener('visibilitychange', () => { if (document.hidden) focusLost(); });
window.addEventListener('resize',() => {
  if (byId('garage').open) return garage.draw();
  clearControls();
  view?.resize();
  repaint();
});

function advance(seconds) {
  if (!race || race.mode === 'paused' || race.mode === 'finished') return;
  if (race.online) return drawOnline(seconds);
  pendingTime += seconds;
  while (pendingTime >= 1/120) {
    stepRace(race,active,1/120,cue,steering);
    pendingTime -= 1/120;
    if (race.mode === 'finished') {
      finish();
      break;
    }
  }
  updateSound(race,active.has('brake'));
  repaint();
}

function frame(now) {
  advance(Math.min(0.18,Math.max(0,(now - lastFrame)/1000)));
  lastFrame = now;
  requestAnimationFrame(frame);
}

window.advanceTime = ms => {
  if (!Number.isFinite(ms) || ms <= 0) return;
  advance(ms/1000);
  lastFrame = performance.now();
};
window.render_game_to_text = () => {
  const number = v => Math.round(v*100)/100;
  if (!race) {
    const editing = byId('garage').open;
    return JSON.stringify({
      mode:editing ? 'garage' : byId('instructions').open ? 'instructions' : 'menu',
      course:courses[selected].id, settings:editing ? garage.preview : settings, friends:friends.state,
    });
  }
  const position = driver => ({
    paint:driver.paint,style:driver.style,number:driver.number,dnf:driver.dnf,
    distance:number(driver.distance),lane:number(driver.lane),speed:number(driver.speed),finished:driver.finish !== null,
  });
  return JSON.stringify({
    mode:race.mode, course:track.id, length:number(track.length), friends:friends.state,
    settings, signal:byId('signal').hidden ? null : byId('signal').dataset.light,
    axes:'m forward from start, lateral m right of center, x limits ±' + laneLimit.toFixed(3) + ', speed m/s',
    lap:race.lap,laps,rank:race.rank,time:number(race.time),countdown:number(race.countdown),
    player:position(race.player),rivals:race.drivers.slice(1).map(position),stars:race.stars,
    boost:number(race.boost),bump:number(race.bump),held:[...active],
    steering:number(steering),driftAngle:number(race.driftAngle),
    driftCharge:number(race.driftCharge),driftBoost:number(race.driftBoost),muted,
    turn:number(track.frame(race.player.distance).turn),
    items:track.items.filter(item => !race.collected.has(item)).map(item => ({
      kind:item.kind,distance:number(item.distance),lane:item.lane,
    })),
  });
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
requestAnimationFrame(frame);
