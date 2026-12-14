import assert from 'node:assert/strict';
import { once } from 'node:events';
import { get } from 'node:http';
import { after, before, test } from 'node:test';
import QRCode from 'qrcode';
import { WebSocket } from 'ws';
import { startLan } from './lan.mjs';

let lan, origin, wsUrl;
before(async () => {
  lan = await startLan({ port: 0 });
  origin = new URL(lan.url).origin;
  wsUrl = origin.replace('http:', 'ws:') + '/ws';
});
after(() => lan?.close());

test('loopback address, entry redirect, health and join link agree', async () => {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const response = await fetch(origin, { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(new URL(response.headers.get('location'), origin).href, lan.url);
  assert.equal(lan.url, origin + '/magic-game-world/games/toy-rally/');
  assert.deepEqual(await (await fetch(origin + '/healthz')).json(), { ok: true });
  assert.deepEqual(await (await fetch(origin + '/lan-info')).json(), { url: lan.url });
  await assert.rejects(startLan({ host: '0.0.0.0', port: 0 }), /IPv4/);
});

test('QR encodes only the local game and an optional six-digit room', async () => {
  for (const query of ['', '?room=000007']) {
    const response = await fetch(origin + '/join.svg' + query);
    assert.equal(response.headers.get('content-type'), 'image/svg+xml');
    assert.equal(await response.text(), await QRCode.toString(lan.url + query, { type: 'svg', margin: 4 }));
  }
  for (const room of ['', '12345', '1234567', '123abc', '123456&room=654321']) {
    assert.equal((await fetch(origin + '/join.svg?room=' + room)).status, 400);
  }
});

test('built site supports directory indexes and ranges without exposing source files', async () => {
  const home = origin + '/magic-game-world/';
  const response = await fetch(home);
  assert.equal(response.status, 200);
  assert((await response.text()).includes('./games/toy-rally/'));
  assert((await (await fetch(lan.url)).text()).includes('data-world-home'));
  const module = lan.url + 'js/race.js';
  const head = await fetch(module, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /^text\/javascript/);
  const partial = await fetch(module, { headers: { Range: 'bytes=10-19' } });
  assert.equal(partial.status, 206);
  assert.equal((await partial.arrayBuffer()).byteLength, 10);
  const invalid = await fetch(module, { headers: { Range: 'bytes=20-19' } });
  assert.equal(invalid.status, 416);
  for (const path of ['games/', '.magic-world-build', 'games/toy-rally/server/lan.mjs', '..%2Fpackage.json']) {
    assert.equal((await fetch(home + path)).status, 404);
  }
  assert.equal((await fetch(lan.url, { method: 'POST' })).status, 405);
});

test('HTTP and WebSocket reject mismatched hosts and WS requires a same-origin handshake', async () => {
  const headers = { Host: 'localhost:' + new URL(origin).port };
  const request = get(origin + '/lan-info', { headers });
  const [response] = await once(request, 'response');
  response.resume();
  assert.equal(response.statusCode, 403);
  for (const options of [{}, { origin: 'http://' + headers.Host }, { origin, headers }]) {
    const denied = new WebSocket(wsUrl, options);
    await assert.rejects(once(denied, 'open'), /403/);
  }
  const socket = new WebSocket(wsUrl, { origin });
  await once(socket, 'open');
  socket.close();
  await once(socket, 'close');
});
