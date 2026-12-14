import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createHub } from './hub.mjs';

// The real hub consumes WebSocket messages and broadcasts serialized frames.
// Stand in only for the transport and clock, leaving the full match running.
class Peer extends EventEmitter {
  readyState = 1;
  bufferedAmount = 0;
  messages = [];

  get last() { return this.messages.at(-1); }
  send(data) { this.messages.push(JSON.parse(data)); }
  ping() { this.emit('pong'); }
  request(type, fields = {}) {
    this.emit('message', Buffer.from(JSON.stringify({ type, ...fields })), false);
  }
  terminate() {
    this.readyState = 3;
    this.emit('close');
  }
}

function room(t, count, fill = false) {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setInterval'] });
  const hub = createHub();
  t.after(() => hub.close());
  function advance(ms) {
    for (let elapsed = 0; elapsed < ms; elapsed += 50) {
      now += 50;
      t.mock.timers.tick(50);
    }
  }
  const choice = { color: 7, style: 'sport' };
  const host = new Peer();
  hub.attach(host);
  host.request('create', { ...choice, course: 'lounge', fill });
  const { code } = host.last;
  function join() {
    const peer = new Peer();
    hub.attach(peer);
    peer.request('join', { ...choice, code });
    return peer;
  }
  const peers = [host, ...Array.from({ length: count - 1 }, join)];
  return { peers, join, advance, code };
}

test('房間最多六人，同色要求會自動分配車色，離開後釋放名額', t => {
  const { peers, join, code } = room(t, 6);
  assert.match(code, /^\d{6}$/);
  const members = peers[0].last.members;
  assert.equal(members.length, 6);
  assert.equal(new Set(members.map(member => member.color)).size, 6);
  assert.equal(new Set(peers.map(peer => peer.last.you)).size, 6);
  assert.deepEqual(join().last, { type: 'error', reason: 'full' });
  peers[3].terminate();
  const replacement = join();
  assert.equal(replacement.last.members.length, 6);
  assert.equal(new Set(replacement.last.members.map(member => member.id)).size, 6);
  for (const peer of peers) peer.terminate();
  replacement.terminate();
  assert.deepEqual(join().last, { type: 'error', reason: 'missing' });
});

test('至少兩人且全員就緒才能由房主開賽，電腦補位到六台', t => {
  const { peers: [host], join } = room(t, 1, true);
  host.request('start');
  assert.equal(host.last.type, 'room');
  const guest = join();
  guest.request('ready', { ready: true });
  guest.request('start');
  assert.equal(host.last.type, 'room');
  guest.request('ready', { ready: false });
  host.request('start');
  assert.equal(host.last.type, 'room');
  guest.request('ready', { ready: true });
  host.request('start');
  assert.equal(host.last.type, 'load');
  assert.deepEqual(host.last, guest.last);
  assert.deepEqual(host.last.roster.map(car => car.bot), [false, false, true, true, true, true]);
  assert.equal(new Set(host.last.roster.map(car => car.color)).size, 6);
});

test('等待所有真人載入，共享三秒倒數、賽車狀態及音效，開賽後暫停加入', t => {
  const { peers: [host, guest], advance, join } = room(t, 2);
  guest.request('ready', { ready: true });
  host.request('start');
  assert.equal(host.last.roster.length, 2);
  assert.equal(join().last.reason, 'busy');
  host.request('loaded');
  host.request('loaded');
  advance(2000);
  assert.equal(host.last.type, 'load');
  guest.request('loaded');
  assert.equal(host.last.type, 'frame');
  assert.equal(host.last.countdown, 3);
  assert.deepEqual(host.last, guest.last);
  assert.equal(join().last.reason, 'busy');
  advance(3000);
  assert.equal(host.last.time, 0);
  assert.equal(host.last.countdown, 0);
  assert.deepEqual(host.last.cars[0].events, ['go']);
  assert.deepEqual(guest.last, host.last);
  guest.request('input', { brake: true });
  advance(500);
  assert.ok(host.last.cars[0].speed > 0);
  assert.equal(host.last.cars[1].speed, 0);
  assert.deepEqual(guest.last, host.last);
});

test('舊房主離開後由下一人接手，載入中斷會重設準備狀態', t => {
  const { peers: [host, next, guest, late] } = room(t, 4);
  host.terminate();
  assert.equal(next.last.host, next.last.you);
  assert.equal(next.last.notice, 'left');
  guest.request('ready', { ready: true });
  late.request('ready', { ready: true });
  next.request('start');
  assert.equal(guest.last.type, 'load');
  next.request('loaded');
  late.terminate();
  assert.equal(guest.last.type, 'room');
  assert.equal(guest.last.notice, 'left');
  assert.deepEqual(guest.last.members.map(member => member.ready), [true, false]);
});

test('載入逾時後返回原房間，重新載入仍須等所有玩家完成', t => {
  const { peers: [host, guest], advance, code } = room(t, 2);
  guest.request('ready', { ready: true });
  host.request('start');
  host.request('loaded');
  advance(30000);
  assert.equal(guest.last.type, 'room');
  assert.equal(guest.last.code, code);
  assert.equal(guest.last.notice, 'timeout');
  guest.request('ready', { ready: true });
  host.request('start');
  guest.request('loaded');
  assert.equal(guest.last.type, 'load');
  host.request('loaded');
  assert.equal(guest.last.countdown, 3);
});

test('開賽後房主離線列未完賽，其餘玩家收到相同排名並在原房間再賽', t => {
  const { peers: [host, next, guest], advance, code } = room(t, 3);
  const hostId = host.last.you;
  next.request('ready', { ready: true });
  guest.request('ready', { ready: true });
  host.request('start');
  for (const peer of [host, next, guest]) peer.request('loaded');
  advance(5000);
  host.terminate();
  advance(50);
  assert.equal(guest.last.cars.find(car => car.id === hostId).dnf, true);
  advance(65000);
  const results = guest.messages.at(-2);
  assert.equal(results.type, 'results');
  assert.deepEqual(results, next.messages.at(-2));
  assert.equal(results.cars[0].rank, 3);
  assert.equal(results.cars[0].finish, null);
  assert.ok(results.cars.slice(1).every(car => car.finish > 0 && !car.dnf));
  assert.equal(next.last.type, 'room');
  assert.equal(next.last.code, code);
  assert.equal(next.last.host, next.last.you);
  assert.deepEqual(next.last.members.map(member => member.ready), [true, false]);
  guest.request('ready', { ready: true });
  next.request('start');
  assert.equal(next.last.roster.length, 2);
  next.request('loaded');
  guest.request('loaded');
  assert.equal(next.last.countdown, 3);
  assert.ok(next.last.cars.every(car => !car.dnf && car.finish === null));
  assert.deepEqual(guest.last, next.last);
});
