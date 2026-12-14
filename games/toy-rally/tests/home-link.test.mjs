import assert from 'node:assert/strict';
import test from 'node:test';
import { homeAddress, homeCode, homeLink, official } from '../js/home-link.js';

// Synthetic range endpoints and octet carries only. No host or network discovery.
const ranges = [
  { prefix: [192, 168], first: 10 ** 4, size: 2 ** 16, digits: 5 },
  { prefix: [172, 16], first: 10 ** 6, size: 2 ** 20, digits: 7 },
  { prefix: [10, 0], first: 10 ** 7, size: 2 ** 24, digits: 8 },
];
const garage = { color: 7, style: 'rally' };

test('三種私人網段的首尾、跨位與中段均可往返配對碼', () => {
  for (const { prefix, first, size, digits } of ranges) {
    for (const offset of [0, 255, 256, size / 2, size - 1]) {
      const ip = [
        prefix[0], prefix[1] + Math.floor(offset / 65536),
        Math.floor(offset / 256) % 256, offset % 256,
      ].join('.');
      const code = homeCode(ip);
      assert.equal(code, String(first + offset));
      assert.equal(code.length, digits);
      assert.equal(homeAddress(code), ip);
    }
    assert.equal(homeAddress(String(first - 1)), null);
    assert.equal(homeAddress(String(first + size)), null);
  }
});

test('外部位址、回送位址、格式錯誤及超出私人區段的位址無法編碼', () => {
  for (const host of [
    'example.com', '203.0.113.20', '127.0.0.1', '169.254.0.1', '::1',
    '9.255.255.255', '11.0.0.0', '172.15.255.255', '172.32.0.0',
    '192.167.255.255', '192.169.0.0', '10.0.0.256', '10.0.0.-1',
    '10.00.0.1', '10.0.1', '10.0.0.1:8788', '10.0.0.1.example.com',
  ]) assert.equal(homeCode(host), null);
});

test('六位房號與其他無效輸入都無法產生連線網址', () => {
  const valid = String(ranges[0].first);
  for (const value of [
    null, undefined, Number(valid), '', '111111', '999999', '1e4', '00000',
    '0' + valid, ' ' + valid, valid + ' ', valid + '@example.com', 'https://example.com/',
  ]) {
    assert.equal(homeAddress(value), null);
    assert.equal(homeLink(value, 'lounge', garage), null);
  }
});

test('家用連結固定連接埠和遊戲路徑，車庫與賽道選擇放在網址片段', () => {
  const path = '/magic-game-world/games/toy-rally/';
  assert.equal(official, 'https://nicktim791113.github.io' + path);
  const address = [172, 31, 255, 255].join('.');
  const code = homeCode(address);
  const base = 'http://' + address + ':8788' + path;
  assert.equal(homeLink(code, 'bedroom', garage), base + '#play=course=bedroom&color=7&style=rally');
  const course = '廚房 & #/場地';
  const url = new URL(homeLink(code, course, garage));
  assert.equal(url.origin + url.pathname + url.search, base);
  assert.deepEqual([...new URLSearchParams(url.hash.slice('#play='.length))], [
    ['course', course], ['color', '7'], ['style', 'rally'],
  ]);
});
