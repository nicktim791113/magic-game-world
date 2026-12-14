import { colors, courses, styles } from './race.js';
import { homeAddress, homeCode, homeLink, official } from './home-link.js';
import { modelNames } from './garage.js';
import { enableSound, cue } from './sound.js';

const el = id => document.getElementById(id);
const errors = {
  busy:'這間房正在比賽，等朋友完賽再加入。',
  full:'這間房已經有 6 位車手囉！',
  missing:'查不到房間，請再跟朋友確認房號。',
  timeout:'有車手載入太久了，請大家重新準備。',
  left:'有車手已離開，請確認名單。',
  lost:'連線中斷，請確認電腦已開啟連線，並連上同一個 Wi-Fi。',
};
const roomTitle = course => courses.find(c => c.id === course).title;
const note = message => { el('room-status').textContent = message; };

function row(car, you, label, rank = '') {
  const line = document.createElement('div');
  line.className = 'driver-row';
  line.classList.toggle('me', car.id === you);
  const badge = document.createElement('b');
  badge.style.backgroundColor = '#' + colors[car.color].toString(16).padStart(6,'0');
  badge.textContent = car.id;
  const status = document.createElement('strong');
  status.textContent = label;
  const name = car.bot ? '電腦車' : modelNames[car.style] + (car.id === you ? '（我）' : '');
  line.append(rank, badge, name, status);
  return line;
}

// HTTPS never probes the home network. Only following an explicit choice
// leaves the public site. A QR fragment can prefill but cannot start a visit.
function configurePairing(course, settings) {
  const key = 'toyRally.home.v1';
  const panel = el('pair');
  const field = el('pair-code');
  const status = el('pair-status');
  let saved;
  function refresh() {
    try { saved = localStorage.getItem(key); } catch { /* Session only. */ }
    if (!homeAddress(saved)) saved = null;
    el('pair-settings').hidden = !saved;
  }
  function edit(code) {
    field.value = code || saved || '';
    status.textContent = code ? '已掃碼，請確認後進入。' : '電腦碼和 6 位數房號不同。';
    el('forget-pair').hidden = !saved;
    if (!panel.open) panel.showModal();
  }
  function visit(code) {
    const link = homeLink(code, course().id, settings);
    if (!link) {
      status.textContent = '請確認啟動視窗的電腦碼，這裡不用輸入房號。';
      field.focus();
      return;
    }
    saved = code;
    try { localStorage.setItem(key,code); } catch { /* Still allow the current trip. */ }
    el('pair-settings').hidden = false;
    panel.close();
    location.assign(link);
  }
  el('friends').onclick = () => saved ? visit(saved) : edit();
  el('pair-settings').onclick = () => edit();
  el('cancel-pair').onclick = () => panel.close();
  field.oninput = () => { field.value = field.value.replace(/\D/g,''); };
  el('pair-form').onsubmit = event => {
    event.preventDefault();
    visit(field.value);
  };
  el('forget-pair').onclick = () => {
    try { localStorage.removeItem(key); } catch { /* Session only. */ }
    saved = null;
    el('pair-settings').hidden = true;
    edit();
    status.textContent = '已忘記這台電腦。';
  };
  function scan() {
    if (!location.hash.startsWith('#pair=')) return;
    const code = location.hash.slice(6);
    history.replaceState(null,'',location.pathname + location.search);
    if (el('menu').hidden || document.querySelector('dialog[open]:not(#pair)')) return;
    if (homeAddress(code)) edit(code);
    else {
      edit();
      status.textContent = '無法辨識，請重新掃描電腦上的 QR Code。';
    }
  }
  refresh();
  scan();
  window.addEventListener('hashchange',scan);
  window.addEventListener('pageshow',refresh);
}

export function createFriends({ settings, course, restoreSelection, load, stop, frame, clock }) {
  const panel = el('club');
  const exit = el('quit-match');
  const field = el('code-input');
  const ready = el('ready');
  let socket, room, roster, section, timer, lastInput;
  let lastSteer = 0;
  function show(id, title) {
    section = id;
    for (const key of ['connect','lobby','podium']) el(key).hidden = key !== id;
    el('club-title').textContent = title;
    if (!panel.open) panel.showModal();
  }
  function pending(on) {
    el('create-room').disabled = el('join-room').disabled = on;
  }
  function open(message) {
    const preview = el('course-preview');
    preview.style.backgroundImage = 'url("./art/' + course().id + '.webp")';
    preview.textContent = course().title;
    pending(false);
    show('connect', '好友連線');
    note(message || '2～6 人同 Wi-Fi 對戰・先在選單選車和賽道');
  }
  function disconnect() {
    clearTimeout(timer);
    const old = socket;
    socket = room = lastInput = null;
    old?.close();
    if (roster) stop();
    roster = null;
    exit.close();
    panel.close();
  }
  function leaveWithError(reason) {
    disconnect();
    open(errors[reason] || errors.lost);
  }
  function lobby() {
    const host = room.you === room.host;
    const me = room.members.find(c => c.id === room.you);
    const all = room.members.length >= 2 && room.members.every(c => c.ready);
    show('lobby','好友房 · ' + room.members.length + ' / 6');
    el('room-code').textContent = room.code;
    const path = '/join.svg?room=' + room.code;
    if (el('invite').getAttribute('src') !== path) el('invite').src = path;
    el('join-url').textContent = location.host;
    el('room-course').textContent = roomTitle(room.course) + (room.fill ? ' · 補滿 6 台' : ' · 好友賽');
    el('members').replaceChildren(...room.members.map(car =>
      row(car,room.you,car.id === room.host ? '房主' : car.ready ? '已準備' : '等準備')));
    ready.textContent = host ? '開始比賽' : me.ready ? '取消準備' : '我準備好了';
    ready.disabled = host && !all;
    let text = host ? all ? '全員到齊，可以出發！' : '至少 2 人，全員準備好就能出發。'
      : me.ready ? '等待房主開始比賽…' : '準備好再按下按鈕。';
    if (me.color !== settings.color) text = '撞色囉！本場已換色。' + text;
    note(errors[room.notice] || text);
  }
  function send(data) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  }
  function receive(message) {
    if (message.type === 'error') return leaveWithError(message.reason);
    if (message.type === 'room') {
      clearTimeout(timer);
      room = message;
      if (section === 'podium') return;
      exit.close();
      if (roster) stop();
      roster = null;
      lobby();
    } else if (message.type === 'load') {
      roster = message.roster;
      lastInput = null;
      panel.close();
      section = 'race';
      if (!load(message.course, roster, room.you)) return disconnect();
      // Wait until the local 3D track is painted before starting the shared clock.
      const current = socket;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (current === socket && roster) send({ type:'loaded' });
      }));
    } else if (message.type === 'frame') {
      frame(message);
    } else if (message.type === 'results') {
      frame(message);
      exit.close();
      stop();
      const cars = message.cars.sort((a,b) => a.rank - b.rank);
      el('standings').replaceChildren(...cars.map(c => row(
        roster.find(driver => driver.id === c.id), room.you,
        c.dnf ? '未完賽' : clock(c.finish), c.dnf ? '—' : c.rank + '.')));
      roster = null;
      show('podium','好友賽成績');
      note(roomTitle(room.course) + ' · 3 圈');
    }
  }
  function connect(params) {
    if (socket) return;
    enableSound();
    pending(true);
    note('連線中…');
    const ws = socket = new WebSocket('ws://' + location.host + '/ws');
    timer = setTimeout(() => leaveWithError('lost'), 8500);
    ws.onopen = () => {
      if (socket === ws) send({ ...params, style:settings.style, color:settings.color });
    };
    ws.onmessage = event => {
      if (socket === ws) receive(JSON.parse(event.data));
    };
    ws.onclose = () => {
      if (socket === ws) leaveWithError('lost');
    };
  }

  el('create-room').onclick = () => connect({ type:'create',course:course().id,fill:el('fill').checked });
  field.oninput = () => { field.value = field.value.replace(/\D/g,''); };
  el('join-form').onsubmit = event => {
    event.preventDefault();
    connect({ type:'join',code:field.value });
  };
  ready.onclick = () => {
    enableSound();
    cue('select');
    const me = room.members.find(c => c.id === room.you);
    send(room.you === room.host ? { type:'start' } : { type:'ready', ready:!me.ready });
  };
  el('again').onclick = lobby;
  el('leave-room').onclick = el('exit-results').onclick = el('quit').onclick = disconnect;
  panel.oncancel = event => { event.preventDefault(); disconnect(); };
  el('stay').onclick = () => exit.close();
  window.addEventListener('pagehide', () => { if (socket) disconnect(); });

  if (location.protocol === 'http:' && (homeCode(location.hostname) || location.host === '127.0.0.1:8788')) {
    const button = el('friends');
    button.disabled = true;
    fetch('/lan-info', {cache:'no-store'}).then(res => res.ok && res.json()).then(info => {
      if (!info || info.url !== new URL('./',location.href).href) throw new Error('LAN unavailable');
      button.onclick = () => open();
      const invite = new URL(location.href).searchParams.get('room');
      const handoff = location.hash.startsWith('#play=');
      if (!handoff && !/^\d{6}$/.test(invite)) return;
      const params = new URLSearchParams(location.hash.slice(6));
      history.replaceState(null,'',location.pathname);
      if (document.querySelector('dialog[open]') || el('menu').hidden) return;
      if (handoff) {
        const index = courses.findIndex(c => c.id === params.get('course'));
        const style = params.get('style');
        const color = Number(params.get('color'));
        if (index >= 0 && styles.includes(style) && Number.isInteger(color) && colors[color] !== undefined) {
          restoreSelection(index,{ style, color });
        }
        document.querySelector('[data-world-home]').href = new URL('../../',official).href;
        open('已連上家中電腦。開房或輸入朋友的房號吧！');
      } else {
        field.value = invite;
        open('已填好房號，按「加入房間」就能進去。');
      }
    }).catch(() => configurePairing(course,settings)).finally(() => { button.disabled = false; });
  } else {
    configurePairing(course,settings);
  }

  return {
    confirmExit() { if (!exit.open) exit.showModal(); },
    input(steer, brake, boost = false) {
      steer = Math.round(steer * 100) / 100;
      // Cap continuous swipes on high-refresh displays. Always deliver a
      // release, brake change or boost immediately.
      const now = performance.now();
      if (!boost && lastInput?.brake === brake &&
          (lastInput.steer === steer || (steer !== 0 && now - lastSteer < 16))) return;
      lastSteer = now;
      lastInput = { steer, brake };
      send({ type:'input', steer, brake, boost });
    },
    get state() {
      return panel.open || roster ? { section, you:room?.you, players:room?.members.length } : undefined;
    },
  };
}
