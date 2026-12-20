// Publish only runtime files. The editable sources, rules and tools stay in games/.
export const games = [
  {
    slug: 'magic-worker',
    title: '魔法小工人',
    description: '跳上平台、敲打機關，闖過玩具王國。',
    vite: true,
  },
  {
    slug: 'magic-castle',
    title: '魔法小皇宮',
    description: '走進童話城堡，挑戰九款小遊戲。',
    files: [
      'index.html', 'archery.html', 'cards.html', 'dressup.html', 'match.html',
      'math.html', 'maze.html', 'memory.html', 'race.html', 'tictactoe.html',
      'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons', 'assets/img', 'assets/sound',
    ],
  },
  {
    slug: 'magic-rpg',
    title: '魔法 RPG',
    description: '探索星球，迎接回合制戰鬥。',
    vite: true,
  },
  {
    slug: 'kingdom-kitchen-magic-pan',
    title: '王國廚房',
    description: '洗水果、切配料，動手做料理。',
    files: ['index.html', 'manifest.json', 'sw.js', 'assets'],
  },
  {
    slug: 'magic-fruit-splash-breaker',
    title: '水果打磚塊',
    description: '彈起球，把水果磚一一擊破。',
    files: ['index.html', 'style.css', 'js', 'assets', 'manifest.json', 'service-worker.js'],
  },
  {
    slug: 'magic-scoop-stack',
    title: '魔法疊疊冰',
    description: '抓準時機，疊高冰淇淋。',
    files: ['index.html', 'css', 'js', 'lib', 'assets', 'manifest.json', 'sw.js'],
  },
  {
    slug: 'rapunzel-magic-world',
    title: '樂佩的魔法世界',
    description: '點擊氣球、水果和字母闖關。',
    files: ['index.html', 'manifest.json', 'service-worker.js', 'assets'],
  },
  {
    slug: 'traffic-lane-defender',
    title: '車道防衛隊',
    description: '切換車道，避開迎面來車。',
    files: ['index.html', 'manifest.webmanifest', 'service-worker.js', 'assets'],
  },
  {
    slug: 'toy-rally',
    title: '玩具飛車隊',
    description: '開著小熊賽車，在三間房裡集星衝刺。',
    files: ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js', 'js', 'art', 'lib'],
  },
  {
    slug: 'sunny-fix',
    title: '暖暖修繕屋',
    description: '擦掉髒污、修好窗戶，讓小屋亮晶晶。',
    files: [
      'index.html', 'style.css', 'game.js', 'levels.js', 'scenes.js', 'window.js', 'tools.js',
      'audio.js', 'manifest.webmanifest', 'sw.js', 'art',
    ],
  },
];
