// 房間內的點位用 480 × 720 表示。close-up 中的修補和拼片位置
// 是相對於該物件圖像的百分比，讓落點與實際的零件對齊。
export const rooms = [
  { name: '客廳', art: 'room1', mess: 'dirty1', split: [303, 326, 279, 557], floorCuts: [0, 148, 217, 336, 480] },
  { name: '廚房', art: 'room3', mess: 'dirty3', split: [248, 274, 180, 594], floorCuts: [0, 132, 243, 321, 480] },
  { name: '臥室', art: 'room2', mess: 'dirty2', split: [293, 311, 290, 547], floorCuts: [0, 164, 267, 337, 480] },
];

export const levels = [
  {
    id: 'window', name: '花園窗戶', label: '窗戶', pin: [157, 277],
    repair: 'knock', part: '新玻璃',
  },
  {
    id: 'clock', name: '滴答掛鐘', label: '掛鐘', pin: [383, 241],
    sprite: [391, 33, 303, 304], repair: 'turn', repairHint: '轉緊鬆掉的螺絲',
    damage: [[29, 33], [72, 62], [31, 76]], part: '金色指針', pieces: [[50, 46, 26]],
  },
  {
    id: 'chair', name: '星星沙發', label: '沙發', pin: [137, 503],
    sprite: [728, 19, 356, 331], repair: 'sew', repairHint: '把沙發的破洞縫好',
    damage: [[17, 56], [71, 28], [60, 79]], part: '星星抱枕', pieces: [[58, 44, 18]],
  },
  {
    id: 'chest', name: '薄荷抽屜櫃', label: '抽屜櫃', pin: [369, 489],
    sprite: [18, 385, 322, 323], repair: 'glue', repairHint: '補好木板上的裂縫',
    damage: [[27, 27], [70, 50], [25, 71]], part: '圓把手',
    pieces: [[50, 28, 10], [50, 50, 10], [50, 72, 10]],
  },
  {
    id: 'shelf', name: '果醬小木架', label: '木架', pin: [129, 222],
    sprite: [353, 395, 377, 291], repair: 'turn', repairHint: '把搖晃的木架鎖緊',
    damage: [[13, 70], [86, 70]], part: '花紋拼片',
    pieces: [[23, 47, 11], [51, 44, 13], [80, 47, 11]],
  },
  {
    id: 'pot', name: '橡果銅鍋', label: '銅鍋', pin: [340, 229],
    sprite: [731, 379, 351, 319], repair: 'knock', repairHint: '敲平銅鍋的小凹洞',
    damage: [[32, 56], [65, 67], [55, 40]], part: '橡果圖案', pieces: [[50, 61, 17]],
  },
  {
    id: 'fridge', name: '冰涼小冰箱', label: '冰箱', pin: [89, 505],
    sprite: [51, 730, 257, 347], repair: 'turn', repairHint: '把門把鎖緊',
    damage: [[22, 34], [22, 58]], part: '小磁鐵',
    pieces: [[63, 24, 13], [77, 34, 11], [70, 64, 13]],
  },
  {
    id: 'oven', name: '餅乾烤箱', label: '烤箱', pin: [346, 522],
    sprite: [379, 741, 325, 331], repair: 'glue', repairHint: '補好烤箱門的裂縫',
    damage: [[36, 54], [66, 63]], part: '旋鈕',
    pieces: [[28, 18, 10], [50, 18, 10], [72, 18, 10]],
  },
  {
    id: 'fox', name: '小狐狸的畫', label: '相框', pin: [182, 256],
    sprite: [745, 742, 319, 310], repair: 'glue', repairHint: '黏好相框的接縫',
    damage: [[11, 21], [88, 71], [26, 87]], part: '小狐狸拼圖',
    pieces: [[35, 50, 14], [66, 48, 14], [51, 72, 11]],
  },
  {
    id: 'lamp', name: '花朵吊燈', label: '吊燈', pin: [379, 207],
    sprite: [37, 1090, 284, 352], repair: 'sew', repairHint: '把燈罩的破洞縫好',
    damage: [[24, 60], [75, 54]], part: '小花', pieces: [[49, 50, 16]],
  },
  {
    id: 'bed', name: '好夢小床', label: '小床', pin: [147, 457],
    sprite: [350, 1130, 370, 276], repair: 'sew', repairHint: '把棉被的破洞縫好',
    damage: [[38, 62], [62, 51], [82, 63]], part: '床腳花紋',
    pieces: [[18, 72, 10], [30, 77, 8]],
  },
  {
    id: 'horse', name: '搖搖木馬', label: '木馬', pin: [388, 456],
    sprite: [738, 1099, 338, 333], repair: 'knock', repairHint: '把突出的木釘敲回去',
    damage: [[35, 55], [70, 43], [47, 85]], part: '小金扣',
    pieces: [[13, 77, 10], [88, 78, 10]],
  },
];

export const styles = [
  { title: '蜂蜜花朵', color: '#ffc351', dark: '#9e4a18', light: '#fff8ae' },
  { title: '薄荷嫩葉', color: '#4bd3b1', dark: '#18635f', light: '#c4ffcb' },
  { title: '星光紫', color: '#bc8efa', dark: '#633a95', light: '#ffe0f5' },
];

export function stepsFor(level) {
  if (level.id === 'window') {
    return [
      ['tongs', '撿走垃圾', '點一下紙團和糖果紙，夾起來！'],
      ['sweep', '幫蟲蟲搬家', '掃過小蟲，送牠們回花園'],
      ['duster', '撢掉蜘蛛網', '刷過白白的蜘蛛網'],
      ['spray', '噴上泡泡', '每片玻璃都噴一下，泡軟泥巴'],
      ['scrape', '刮掉泥巴', '在玻璃上來回滑，刮出小花園'],
      ['brush', '刷亮窗框', '刷掉木框上的泥巴腳印'],
      ['knock', '輕敲裂痕', '點一下裂痕，只在遊戲裡敲喔！'],
      ['vacuum', '吸走碎片', '沿窗臺滑動，把小碎片吸乾淨'],
      ['glass', '裝上新玻璃', '拖玻璃到空格，也能直接點空格'],
      ['paint', '親手刷窗框', '先從下方挑一個喜歡的顏色'],
    ];
  }
  const wash = {
    pot: ['brush', '刷亮銅鍋', '來回刷掉鍋上的黑垢'],
    oven: ['scrape', '刮掉焦糖', '沿著烤箱門慢慢刮'],
    chair: ['brush', '刷洗沙發', '用刷子刷掉泥巴'],
    bed: ['brush', '清理棉被', '刷一刷髒髒的腳印'],
    fox: ['scrape', '擦亮圖畫', '在畫面上來回刮一刮'],
  };
  return [
    ['sweep', '掃走髒東西', '點一下或滑動，幫蟲蟲搬家'],
    wash[level.id] || ['sponge', '洗香香', '用海綿擦掉髒污'],
    [level.repair, { knock: '輕輕敲', sew: '縫一縫', glue: '黏一黏', turn: '轉一轉' }[level.repair], level.repairHint],
    ['piece', '裝回' + level.part, '拖到空格，或點一下空格'],
    ['paint', '挑選新造型', '選一個你喜歡的樣式'],
  ];
}
