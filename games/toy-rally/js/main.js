import { courses, createTrack, createRace, stepRace, useBoost, laps } from './race.js';
import { createView } from './scene.js';

const byId = id => document.getElementById(id);
const canvas = byId('road');
const hud = byId('hud');
const menu = byId('menu');
const pausePanel = byId('break');
const resultPanel = byId('result');
const bestKey = id => 'toyRally.best.v1.' + id;
const keyMap = {
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
  ArrowUp:'gas', KeyW:'gas', ArrowDown:'brake', KeyS:'brake', Space:'boost',
};
const held = new Map();
const active = new Set();
const markers = [];
let selected = 0;
let race, view, track, previousMode;
let lastFrame = 0, pendingTime = 0;
let audio, engine, volume;
let muted = false;

function best(id) {
  try { return Number(localStorage.getItem(bestKey(id))) || null; }
  catch { return null; }
}

function clock(seconds) {
  const two = n => String(n).padStart(2,'0');
  const ticks = Math.round(seconds * 100);
  return two(Math.floor(ticks / 6000)) + ':' + two(Math.floor(ticks / 100) % 60) + '.' + two(ticks % 100);
}

function enableSound() {
  if (muted || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    engine = audio.createOscillator();
    engine.type = 'triangle';
    volume = audio.createGain();
    volume.gain.value = 0;
    engine.connect(volume).connect(audio.destination);
    engine.start();
  }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function cue(event) {
  if (!audio || muted) return;
  const notes = {
    tick:[440], go:[880], star:[880,1320], lap:[660,880,1100], select:[740],
    finish:[523,659,784,1047,784,1047], turbo:[330,494,740], bump:[108,75],
  };
  notes[event].forEach((hz,i) => {
    const start = audio.currentTime + i * (event === 'finish' ? 0.13 : 0.068);
    const wave = audio.createOscillator();
    const gain = audio.createGain();
    wave.type = event === 'bump' ? 'triangle' : 'sine';
    wave.frequency.value = hz;
    gain.gain.setValueAtTime(0.001,start);
    gain.gain.exponentialRampToValueAtTime(0.105,start+0.016);
    gain.gain.exponentialRampToValueAtTime(0.001,start+0.24);
    wave.connect(gain).connect(audio.destination);
    wave.start(start);
    wave.stop(start+0.25);
  });
}

function engineVolume() {
  if (!audio) return;
  const moving = !muted && race?.mode === 'racing' && race.player.speed > 0.1;
  volume.gain.setTargetAtTime(moving ? 0.052 : 0, audio.currentTime,0.07);
  if (moving) engine.frequency.setTargetAtTime(52 + race.player.speed * 5, audio.currentTime,0.1);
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
    dot.setAttribute('stroke',i ? '#14224c' : '#fff');
    dot.setAttribute('stroke-width',1.2);
    markers.push(dot);
  });
  map.append(...markers.slice().reverse());
}

function repaint() {
  if (!race) return;
  view.draw(race);
  byId('rank').textContent = race.rank;
  byId('lap').textContent = '第 ' + race.lap + ' / ' + laps + ' 圈';
  byId('time').textContent = clock(race.time);
  byId('speed').firstElementChild.textContent = Math.round(race.player.speed * 3.6);
  const banner = byId('banner');
  const crossing = race.lap > 1 && race.time - race.lapStart < 1.15;
  banner.classList.toggle('crossing',crossing);
  if (race.countdown > 0) banner.textContent = Math.ceil(race.countdown);
  else if (race.time < 0.75) banner.textContent = '出發！';
  else if (crossing) banner.textContent = race.lap === laps ? '最後一圈！' : '第 ' + race.lap + ' 圈';
  else banner.textContent = '';
  byId('boost').classList.toggle('ready',race.stars === 3);
  byId('power').textContent = race.boost > 0 ? '衝刺中' : race.stars === 3 ? '加速！' : '集星加速';
  hud.classList.toggle('boosting',race.boost > 0);
  hud.classList.toggle('pickup',race.flash > 0);
  hud.classList.toggle('bump',race.bump > 0);
  Array.from(byId('stars').children).forEach((star,i) => star.classList.toggle('lit',i < race.stars));
  markers.forEach((dot,i) => {
    const {position} = track.frame(race.drivers[i].distance);
    dot.setAttribute('cx',position.x);
    dot.setAttribute('cy',position.z);
  });
}

function setControl(id, key) {
  // Consume taps immediately, even if the pointer is released before the next frame.
  if (key === 'boost') useBoost(race,cue);
  if (key) held.set(id,key);
  else held.delete(id);
  active.clear();
  for (const name of held.values()) active.add(name);
  for (const button of document.querySelectorAll('[data-key]')) {
    button.classList.toggle('held',active.has(button.dataset.key));
  }
}

function clearControls() {
  held.clear();
  setControl(null);
}

function showMenu() {
  pausePanel.close();
  resultPanel.close();
  race = null;
  engineVolume();
  clearControls();
  menu.hidden = false;
  hud.hidden = byId('pause').hidden = true;
  byId('help').hidden = false;
  choose(selected);
}

function start() {
  pausePanel.close();
  resultPanel.close();
  clearControls();
  enableSound();
  try {
    view ??= createView(canvas);
    if (track?.id !== courses[selected].id) track = createTrack(courses[selected]);
    race = createRace(track);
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
  cue('tick');
}

function pause() {
  if (!race || !['countdown','racing'].includes(race.mode)) return;
  previousMode = race.mode;
  race.mode = 'paused';
  engineVolume();
  clearControls();
  pausePanel.showModal();
}

function resume() {
  if (race?.mode !== 'paused') return;
  pausePanel.close();
  race.mode = previousMode;
  lastFrame = performance.now();
  document.activeElement?.blur();
}

function finish() {
  clearControls();
  const previous = best(track.id);
  byId('place').textContent = race.rank === 1 ? '冠軍！' : '第 ' + race.rank + ' 名';
  byId('total').textContent = clock(race.time);
  byId('course-name').textContent = track.title + '・' + laps + ' 圈完賽';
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
  enableSound();
  engineVolume();
  cue('select');
  byId('sound').querySelector('use').setAttribute('href',muted ? '#mute' : '#speaker');
  byId('sound').setAttribute('aria-label',muted ? '開啟音效' : '關閉音效');
};
byId('start').onclick = start;
byId('help').onclick = () => byId('instructions').showModal();
byId('pause').onclick = pause;
byId('resume').onclick = resume;
pausePanel.oncancel = event => { event.preventDefault(); resume(); };
resultPanel.oncancel = event => { event.preventDefault(); showMenu(); };
for (const button of document.querySelectorAll('.restart')) button.onclick = start;
for (const button of document.querySelectorAll('.choose')) button.onclick = showMenu;
for (const button of document.querySelectorAll('[data-key]')) {
  button.onpointerdown = event => {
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
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('resize',() => { view?.resize(); repaint(); });

function advance(seconds) {
  if (!race || race.mode === 'paused' || race.mode === 'finished') return;
  pendingTime += seconds;
  while (pendingTime >= 1/120) {
    stepRace(race,active,1/120,cue);
    pendingTime -= 1/120;
    if (race.mode === 'finished') {
      finish();
      break;
    }
  }
  engineVolume();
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
  if (!race) return JSON.stringify({mode:byId('instructions').open ? 'instructions' : 'menu',course:courses[selected].id});
  const position = driver => ({
    distance:number(driver.distance),lane:number(driver.lane),speed:number(driver.speed),finished:driver.finish !== null,
  });
  return JSON.stringify({
    mode:race.mode, course:track.id, length:number(track.length),
    axes:'m forward from start, lateral m right of center, x limits ±4.12, speed m/s',
    lap:race.lap,laps,rank:race.rank,time:number(race.time),countdown:number(race.countdown),
    player:position(race.player),rivals:race.drivers.slice(1).map(position),stars:race.stars,
    boost:number(race.boost),bump:number(race.bump),held:[...active],
    turn:number(track.frame(race.player.distance).turn),
    items:track.items.filter(item => !race.collected.has(item)).map(item => ({
      kind:item.kind,distance:number(item.distance),lane:item.lane,
    })),
  });
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
requestAnimationFrame(frame);
