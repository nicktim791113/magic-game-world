import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { Script } from 'node:vm';
import { games } from './games.mjs';
import { root } from './project.mjs';

const dist = path.join(root, 'dist');
const mount = new URL('https://example.test/pages-prefix/');
const manifestLink = /<link\s+[^>]*rel=["']manifest["'][^>]*href=["']([^"']+)["']/i;
const fromDist = (file) => readFile(path.join(dist, file), 'utf8');

async function inspectManifest(html, url) {
  const link = manifestLink.exec(html);
  assert.ok(link, `缺少 manifest 連結 ${url.pathname}`);
  const manifestUrl = new URL(link[1], url);
  assert.equal(manifestUrl.origin, mount.origin);
  assert.ok(manifestUrl.pathname.startsWith(url.pathname), `manifest 超出遊戲路徑 ${manifestUrl}`);
  const manifest = JSON.parse(await fromDist(decodeURIComponent(manifestUrl.pathname.slice(mount.pathname.length))));
  for (const key of ['scope', 'start_url']) {
    const value = new URL(manifest[key], manifestUrl);
    assert.equal(value.origin, url.origin);
    assert.ok(value.pathname.startsWith(url.pathname), `${key} 超出應用路徑 ${value}`);
  }
  const start = new URL(manifest.start_url, manifestUrl);
  const appId = manifest.id ? new URL(manifest.id, start.origin) : start;
  assert.equal(appId.origin, url.origin);
  assert.ok(appId.pathname.startsWith(url.pathname), `PWA 身分超出應用路徑 ${appId}`);
  assert.ok(manifest.icons?.length, `缺少圖示 ${manifestUrl}`);
  for (const { src } of manifest.icons) {
    const icon = new URL(src, manifestUrl);
    assert.equal(icon.origin, url.origin);
    assert.ok(icon.pathname.startsWith(url.pathname), `圖示超出應用路徑 ${icon}`);
    const file = decodeURIComponent(icon.pathname.slice(mount.pathname.length));
    assert.ok((await stat(path.join(dist, file))).isFile(), `缺少圖示 ${file}`);
  }
}

const portal = await fromDist('index.html');
await inspectManifest(portal, mount);
const expected = games.map(({ slug }) => slug);
const links = [...portal.matchAll(/href="\.\/games\/([\w-]+)\/"/g)].map((match) => match[1]);
assert.deepEqual(links, expected);
const rootWorker = await fromDist('sw.js');
new Script(rootWorker, { filename: 'sw.js' });
assert.ok(!rootWorker.includes('/*WORLD_'), 'Service Worker 尚有未填入的建置變數');

for (const { slug } of games) {
  const folder = `games/${slug}/`;
  const html = await fromDist(folder + 'index.html');
  assert.ok(html.includes('data-world-home'), `缺少返回主入口 ${slug}`);
  await inspectManifest(html, new URL(folder, mount));
  assert.ok((await stat(path.join(dist, 'art', `${slug}.webp`))).size > 0, `缺少傳送門封面 ${slug}`);
  console.log(`入口、PWA 路徑、圖示、返回連結通過 ${slug}`);
}

const traffic = 'games/traffic-lane-defender/';
const sounds = JSON.parse(await fromDist(traffic + 'assets/sounds/vehicle-sounds.json'));
assert.equal(Object.keys(sounds).length, 10, '車道防衛隊的車聲清單不完整');
for (const sound of Object.values(sounds)) {
  const file = await stat(path.join(dist, traffic, sound));
  assert.ok(file.isFile() && file.size > 44, `缺少車聲成品 ${sound}，請先執行 npm run prepare:audio`);
}

const fruitEditor = await fromDist('games/magic-fruit-splash-breaker/js/editor.js');
assert.doesNotMatch(fruitEditor, /nicktim791113\.github\.io\/Magic-fruit-splash-breaker/i, '關卡分享圖仍包含舊網址');
