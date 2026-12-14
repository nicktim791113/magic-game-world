import { randomInt } from 'node:crypto';
import { colors, styles, courses } from '../js/race.js';
import { createMatch } from './match.mjs';

const maxCars = 6;
function seat(roster, choice, bot = false) {
  let id = 1;
  while (roster.some(car => car.id === id)) id++;
  let color = choice.color;
  while (roster.some(car => car.color === color)) color = (color + 1) % colors.length;
  return { id, color, style:choice.style, bot };
}

function send(client, message) {
  const ws = client.ws;
  if (ws.readyState !== 1) return;
  if (ws.bufferedAmount > 256 * 1024) return ws.terminate();
  ws.send(JSON.stringify(message));
}

function broadcast(room, message) {
  for (const client of room.clients) send(client, message);
}

function lobby(room, notice = '') {
  room.phase = 'lobby';
  room.match = null;
  const members = room.clients.map((client, i) => ({ ...client.car, ready:!i || client.ready }));
  for (const client of room.clients) {
    send(client, { type:'room', code:room.code, you:client.car.id, host:members[0].id,
      course:room.course, fill:room.fill, members, notice });
  }
}

function reset(room, notice) {
  for (const client of room.clients) client.ready = false;
  lobby(room, notice);
}

export function createHub() {
  const rooms = new Map();
  const connections = new Set();

  function leave(client) {
    if (!connections.delete(client)) return;
    const room = client.room;
    if (!room) return;
    room.clients.splice(room.clients.indexOf(client), 1);
    if (!room.clients.length) rooms.delete(room.code);
    else if (room.phase === 'racing') room.match.drop(client.car.id);
    else if (room.phase === 'loading') reset(room, 'left');
    else if (room.phase === 'lobby') lobby(room, 'left');
  }

  function receive(client, msg) {
    const fail = reason => send(client, { type:'error', reason });
    let room = client.room;
    if (!room) {
      if (!styles.includes(msg.style) || !Number.isInteger(msg.color) ||
          msg.color < 0 || msg.color >= colors.length) return fail('invalid');
      if (msg.type === 'create') {
        if (!courses.some(c => c.id === msg.course)) return fail('invalid');
        let code;
        do code = String(randomInt(100000, 1000000)); while (rooms.has(code));
        room = { code, course:msg.course, fill:msg.fill === true, clients:[] };
        rooms.set(code, room);
      } else if (msg.type === 'join') {
        room = rooms.get(msg.code);
        if (!room) return fail('missing');
        if (room.phase !== 'lobby') return fail('busy');
        if (room.clients.length >= maxCars) return fail('full');
      } else return fail('invalid');
      client.room = room;
      client.car = seat(room.clients.map(c => c.car), msg);
      room.clients.push(client);
      lobby(room);
      return;
    }
    if (room.phase === 'lobby') {
      if (msg.type === 'ready' && client !== room.clients[0]) {
        client.ready = msg.ready === true;
        lobby(room);
      } else if (msg.type === 'start' && client === room.clients[0]) {
        if (room.clients.length < 2 || room.clients.slice(1).some(c => !c.ready)) return lobby(room);
        const roster = room.clients.map(c => c.car);
        while (room.fill && roster.length < maxCars) {
          roster.push(seat(roster, { color:0, style:styles[roster.length % styles.length] }, true));
        }
        room.phase = 'loading';
        room.match = createMatch(room.course, roster);
        room.deadline = performance.now() + 30000;
        for (const c of room.clients) c.loaded = false;
        broadcast(room, { type:'load', course:room.course, roster });
      }
    } else if (room.phase === 'loading' && msg.type === 'loaded') {
      client.loaded = true;
      if (room.clients.every(c => c.loaded)) {
        room.phase = 'racing';
        room.last = performance.now();
        broadcast(room, { type:'frame', ...room.match.snapshot() });
      }
    } else if (room.phase === 'racing' && msg.type === 'input') {
      room.match.input(client.car.id, msg);
    }
  }

  const timer = setInterval(() => {
    const now = performance.now();
    for (const room of rooms.values()) {
      if (room.phase === 'loading' && now >= room.deadline) reset(room, 'timeout');
      if (room.phase !== 'racing') continue;
      room.match.advance(Math.min(0.25, (now - room.last) / 1000));
      room.last = now;
      const done = room.match.done;
      broadcast(room, { type:done ? 'results' : 'frame', ...room.match.snapshot() });
      // Players can read their own results at leisure, then ready up again.
      if (done) reset(room);
    }
  }, 50);
  const heartbeat = setInterval(() => {
    for (const client of connections) {
      if (!client.alive || !client.room) client.ws.terminate();
      else if (client.ws.readyState === 1) {
        client.alive = false;
        client.ws.ping();
      }
    }
  }, 12000);
  function attach(ws) {
    if (connections.size >= 36) return ws.close(1013);
    const client = { ws, alive:true, ready:false };
    connections.add(client);
    ws.on('pong', () => { client.alive = true; });
    ws.on('close', () => leave(client));
    let next = performance.now() + 1000;
    let count = 0;
    ws.on('message', (data, binary) => {
      if (performance.now() >= next) {
        next = performance.now() + 1000;
        count = 0;
      }
      if (binary || ++count > 120) return ws.close(1008);
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return ws.close(1007); }
      if (!msg || typeof msg.type !== 'string') return ws.close(1008);
      receive(client, msg);
    });
  }
  return {
    attach,
    close() {
      clearInterval(timer);
      clearInterval(heartbeat);
      for (const { ws } of connections) ws.terminate();
      connections.clear();
      rooms.clear();
    },
  };
}
