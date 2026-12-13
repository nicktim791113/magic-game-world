import { games } from './games.mjs';
import path from 'node:path';
import { gamePath, root, runNode } from './project.mjs';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('請用 npm run setup 安裝建置依賴。');

for (const { slug, vite } of games) {
  if (!vite) continue;
  console.log(`安裝 ${slug} 的鎖定依賴`);
  await runNode([npm, 'ci', '--no-audit', '--no-fund'], { cwd: gamePath(slug) });
}

await runNode([path.join(root, 'scripts', 'prepare-vehicle-audio.mjs')], { cwd: root });
