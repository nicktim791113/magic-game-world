import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { BlockList, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { root } from '../../../scripts/project.mjs';
import { createHub } from './hub.mjs';

const mount = '/magic-game-world/';
const gamePath = mount + 'games/toy-rally/';
const types = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
}));

function localPeers(host) {
  if (host === '127.0.0.1') return address => address === host;
  const privateRanges = new BlockList();
  privateRanges.addSubnet('10.0.0.0', 8);
  privateRanges.addSubnet('172.16.0.0', 12);
  privateRanges.addSubnet('192.168.0.0', 16);
  const adapter = Object.values(networkInterfaces()).flat()
    .find(entry => entry.family === 'IPv4' && entry.address === host && !entry.internal);
  if (!adapter?.cidr || !privateRanges.check(host)) {
    throw new Error('請指定這台電腦的區域網路 IPv4 位址，或用 127.0.0.1 本機試玩。');
  }
  const subnet = new BlockList();
  subnet.addSubnet(host, Number(adapter.cidr.split('/')[1]));
  return address => isIPv4(address) && subnet.check(address) && privateRanges.check(address);
}

// A single byte range also supports seeking through the other games’ audio.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

async function sendFile(request, response, dist, url) {
  if (!url.pathname.startsWith(mount)) return response.writeHead(404).end();
  let route;
  try {
    route = decodeURIComponent(url.pathname.slice(mount.length));
  } catch {
    return response.writeHead(400).end();
  }
  // Disallow hidden paths, Windows drive/stream syntax and decoded separators.
  if (/[\\:\x00]/.test(route) || route.split('/').some(segment => segment.startsWith('.'))) {
    return response.writeHead(404).end();
  }
  const directory = route.endsWith('/') || route === '';
  const file = await realpath(path.join(dist, route, directory ? 'index.html' : ''));
  if (!file.startsWith(dist + path.sep)) return response.writeHead(404).end();
  const info = await stat(file);
  if (info.isDirectory() && !directory) {
    return response.writeHead(301, { Location: url.pathname + '/' + url.search }).end();
  }
  const type = types.get(path.extname(file).toLowerCase());
  if (!info.isFile() || !type) return response.writeHead(404).end();
  const range = request.headers.range ? byteRange(request.headers.range, info.size) : undefined;
  if (range === null) {
    return response.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
  }
  const headers = {
    'Content-Type': type,
    'Content-Length': range ? range.end - range.start + 1 : info.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
  };
  if (range) headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + info.size;
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(file, range);
  response.once('close', () => stream.destroy());
  stream.on('error', () => response.destroy()).pipe(response);
}

export async function startLan({ host = '127.0.0.1', port = 8788 } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('請指定有效的連接埠。');
  const allowedPeer = localPeers(host);
  const dist = await realpath(path.join(root, 'dist')).catch(() => null);
  if (!dist || !(await stat(path.join(dist, 'games/toy-rally/index.html')).catch(() => null))?.isFile()) {
    throw new Error('請先在魔法遊戲世界專案根目錄執行 npm run build。');
  }

  function validHost(request) {
    return request.headersDistinct.host?.length === 1 && request.headers.host === authority;
  }

  async function serve(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (!validHost(request)) return response.writeHead(403).end();
    if (!['GET', 'HEAD'].includes(request.method)) {
      return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    }
    if (!request.url.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\')) {
      return response.writeHead(400).end();
    }
    const url = new URL(request.url, origin);
    if (url.pathname === '/') return response.writeHead(302, { Location: gamePath }).end();
    if (url.pathname === mount.slice(0, -1)) return response.writeHead(301, { Location: mount }).end();
    if (url.pathname === '/healthz' || url.pathname === '/lan-info') {
      const data = url.pathname === '/healthz' ? { ok: true } : { url: gameUrl };
      return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data));
    }
    if (url.pathname === '/join.svg') {
      const rooms = url.searchParams.getAll('room');
      if (rooms.length > 1 || (rooms.length && !/^\d{6}$/.test(rooms[0]))) {
        return response.writeHead(400).end();
      }
      const link = rooms.length ? gameUrl + '?room=' + rooms[0] : gameUrl;
      const qr = await QRCode.toString(link, { type: 'svg', margin: 4 });
      return response.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(qr);
    }
    return sendFile(request, response, dist, url);
  }

  const server = createServer((request, response) => {
    serve(request, response).catch(error => {
      if (response.headersSent) return response.destroy();
      const missing = ['ENOENT', 'ENOTDIR', 'ENAMETOOLONG'].includes(error.code);
      if (!missing) console.error(error.message);
      response.writeHead(missing ? 404 : 500).end();
    });
  });
  server.on('connection', socket => {
    if (!allowedPeer(socket.remoteAddress)) socket.destroy();
  });
  // Let tests reserve an ephemeral port directly, without a second bind.
  server.listen(port, host);
  await once(server, 'listening');
  const boundPort = server.address().port;
  const authority = boundPort === 80 ? host : host + ':' + boundPort;
  const origin = 'http://' + authority;
  const gameUrl = origin + gamePath;
  const hub = createHub();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/ws' || !validHost(request) || request.headers.origin !== origin) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
    sockets.handleUpgrade(request, socket, head, client => {
      client.on('error', () => client.terminate());
      hub.attach(client);
    });
  });

  function close() {
    const stopped = once(server, 'close');
    server.close();
    hub.close();
    sockets.close();
    return stopped;
  }
  return { url: gameUrl, close };
}

if (process.argv[1] && path.relative(process.argv[1], import.meta.filename) === '') {
  const { values } = parseArgs({
    options: { host: { type: 'string', default: '127.0.0.1' }, port: { type: 'string', default: '8788' } },
  });
  try {
    const { url, close } = await startLan({ host: values.host, port: Number(values.port) });
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    console.log(values.host === '127.0.0.1' ? '玩具飛車隊・本機試玩' : '玩具飛車隊・同一個 Wi-Fi 連線');
    console.log(url);
    console.log('按 Ctrl+C 關閉連線服務。');
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? '這個連接埠正在使用中，請換一個連接埠。' : error.message);
    process.exitCode = 1;
  }
}
