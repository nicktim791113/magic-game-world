import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { root } from './project.mjs';

const { values } = parseArgs({
  options: { port: { type: 'string', default: '4173' }, mount: { type: 'string', default: '/' } },
});
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(values.mount)) {
  throw new Error('請用 / 或 /專案名稱/ 型式指定 --mount，名稱採英數、底線或連字號。');
}
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('請指定有效的連接埠。');
const dist = path.join(root, 'dist');
await stat(path.join(dist, 'index.html')).catch((cause) => {
  throw new Error('找不到已建置的入口，請先執行 npm run build。', { cause });
});

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
};

function requestRange(value, size) {
  if (!value) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2]) || size === 0) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

async function serve(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const url = new URL(request.url, 'http://127.0.0.1');
  if (values.mount !== '/' && (url.pathname === '/' || url.pathname === values.mount.slice(0, -1))) {
    response.writeHead(302, { Location: values.mount + url.search }).end();
    return;
  }
  if (!url.pathname.startsWith(values.mount)) {
    response.writeHead(404).end();
    return;
  }

  const encodedPath = url.pathname.slice(values.mount.length);
  let route;
  try {
    route = decodeURIComponent(encodedPath);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (route.includes('\\') || route.includes('\0') || route.split('/').some((part) => part.startsWith('.'))) {
    response.writeHead(404).end();
    return;
  }

  let file = path.resolve(dist, route);
  if (file !== dist && !file.startsWith(dist + path.sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    let info = await stat(file);
    if (info.isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        response.writeHead(301, { Location: url.pathname + '/' + url.search }).end();
        return;
      }
      file = path.join(file, 'index.html');
      info = await stat(file);
    }
    if (!info.isFile()) {
      response.writeHead(404).end();
      return;
    }

    const range = requestRange(request.headers.range, info.size);
    if (range === null) {
      response.writeHead(416, { 'Content-Range': `bytes */${info.size}` }).end();
      return;
    }
    const headers = {
      'Content-Type': mimeTypes[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': range ? range.end - range.start + 1 : info.size,
      'Cache-Control': 'no-cache',
      'Accept-Ranges': 'bytes',
    };
    if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD') {
      response.end();
    } else {
      const stream = createReadStream(file, range);
      response.once('close', () => stream.destroy());
      stream.on('error', () => response.destroy()).pipe(response);
    }
  } catch (error) {
    const status = ['ENOENT', 'ENOTDIR'].includes(error.code) ? 404 : 500;
    if (status === 500) console.error(error);
    response.writeHead(status).end();
  }
}

createServer((request, response) => {
  serve(request, response).catch((error) => {
    console.error(error);
    if (response.headersSent) response.destroy();
    else response.writeHead(500).end();
  });
}).listen(port, '127.0.0.1', () => {
  console.log(`魔法遊戲世界預覽 http://127.0.0.1:${port}${values.mount}`);
});
