import { createHash, randomUUID } from 'node:crypto';
import { access, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { games } from './games.mjs';
import { gamePath, root, runNode } from './project.mjs';

const dist = path.join(root, 'dist');
const prefix = '.world-build-';
const staging = await mkdtemp(path.join(root, prefix));
const marker = '.magic-world-build';
const portal = path.join(root, 'portal');
const htmlCharacters = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = (value) => value.replace(/[&<>"]/g, (character) => htmlCharacters[character]);

const arrow = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function gameCard({ slug, title, description }) {
  return `<a class="portal-card" href="./games/${slug}/">
          <img src="./art/${slug}.webp" alt="" width="384" height="200" decoding="async">
          <span class="card-copy">
            <span class="card-title">${escapeHtml(title)}</span>
            <span class="card-description">${escapeHtml(description)}</span>
          </span>
          ${arrow}
        </a>`;
}

async function listFiles(directory, base = directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(absolute, base));
    else if (entry.isFile()) files.push(path.relative(base, absolute).split(path.sep).join('/'));
  }
  return files.sort();
}

async function buildPortal() {
  const template = await readFile(path.join(portal, 'index.html'), 'utf8');
  await writeFile(path.join(staging, 'index.html'), template.replace('<!--GAME_PORTALS-->', games.map(gameCard).join('\n        ')));
  for (const file of ['world.css', 'world.js', 'world.webmanifest', 'offline.html', 'art']) {
    await cp(path.join(portal, file), path.join(staging, file), { recursive: true });
  }

  const files = await listFiles(staging);
  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update('\0').update(await readFile(path.join(staging, file)));
  const version = hash.digest('hex').slice(0, 16);
  const worker = await readFile(path.join(portal, 'sw.template.js'), 'utf8');
  await writeFile(path.join(staging, 'sw.js'), worker
    .replace('/*WORLD_VERSION*/', JSON.stringify(version))
    .replace('/*WORLD_FILES*/', JSON.stringify(['./', ...files.map((file) => `./${file}`)])));
}

async function buildGame({ slug, files, vite }) {
  const source = gamePath(slug);
  const output = path.join(staging, 'games', slug);
  console.log(`建置 ${slug}`);
  if (vite) {
    const bin = path.join(source, 'node_modules', 'vite', 'bin', 'vite.js');
    try {
      await access(bin);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      throw new Error(`缺少 ${slug} 的依賴，請先執行 npm run setup。`, { cause: error });
    }
    await runNode([bin, 'build', '--outDir', output], {
      cwd: source,
      env: { ...process.env, MAGIC_GAME_BASE: './' },
    });
  } else {
    await mkdir(output, { recursive: true });
    for (const file of files) {
      await cp(path.join(source, file), path.join(output, file), { recursive: true });
    }
  }
  await access(path.join(output, 'index.html'));
}

function isMissing(error) {
  return error.code === 'ENOENT';
}

async function removeBuild(directory, expectedPrefix) {
  if (path.dirname(directory) !== path.resolve(root) || !path.basename(directory).startsWith(expectedPrefix)) {
    throw new Error(`拒絕刪除建置目錄以外的路徑 ${directory}`);
  }
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

async function moveBuild(from, to) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      // Windows may hold a short-lived handle while a preview or sync client reads a file.
      if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt === 7) {
        throw error;
      }
      await setTimeout(100 * (attempt + 1));
    }
  }
}

async function publishBuild() {
  let previous;
  try {
    await access(dist);
    try {
      await access(path.join(dist, marker));
    } catch (error) {
      if (!isMissing(error)) throw error;
      throw new Error('dist 內缺少本專案的建置標記，請先確認該資料夾的用途。', { cause: error });
    }
    previous = path.join(root, `.world-previous-${randomUUID()}`);
    await moveBuild(dist, previous);
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
  try {
    await moveBuild(staging, dist);
  } catch (error) {
    if (previous) await moveBuild(previous, dist);
    throw error;
  }
  if (previous) await removeBuild(previous, '.world-previous-');
}

try {
  await buildPortal();
  for (const game of games) await buildGame(game);
  await writeFile(path.join(staging, '.nojekyll'), '');
  await writeFile(path.join(staging, marker), 'magic-game-world\n');
  await publishBuild();
  console.log(`完成 ${games.length} 個入口。網站在 ${dist}`);
} finally {
  await removeBuild(staging, prefix);
}
