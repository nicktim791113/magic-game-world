# 王國廚房 · 皇家小主廚

在魔法遊戲世界的整合專案維護。這一版使用 A＋B 皇家玩具風的 2.5D 美術、直橫向排版和單指操作。主要畫面是單一 canvas，程式依功能拆在 `assets/game/`。

## 如何試玩

選料理後按「開始做菜」。搓洗食材，依提示剝葉、去蒂或切小塊。將三份食材放入鍋或碗，加入液體，在鍋裡畫圈，舀起後送到客人的金色餐墊。每次上菜獲得一張對應貼紙。

- 六道料理有皇家玉米濃湯、蜜煮蘋果、香蕉牛奶、草莓優格、鮮榨柳橙汁、田園蔬菜湯。柳橙汁用果瓣擠汁，蔬菜湯分別處理紅蘿蔔、番茄、蘑菇。
- 拖曳時以手指或手指上方的食材觸及目標。也可以先點物件，再點亮圈。備料可點按，攪拌可按三次「幫我攪拌」。
- 最先按下的手指控制動作。放錯位置會彈回，畫面旋轉或手勢被取消時不會自動把手上的食材放進鍋裡。
- 右上喇叭控制旁白及操作音效，音符控制配樂。旁白使用裝置提供的中文語音，離線可用性視裝置而定。
- 左上箭頭回到選餐畫面，選餐畫面的房子返回魔法遊戲世界。單檔試玩版沒有入口連結，請在支援本機 HTML 的瀏覽器開啟。
- 貼紙與聲音偏好沿用 `kingdomKitchenStickers` 和 `kingdomKitchenAudio`。支援舊版布林值、數字和帶 count 欄位的貼紙。存檔以瀏覽器與來源區分，單檔、本機預覽和正式站各自獨立。

## 整合版測試

在專案根目錄建置及預覽。這些指令不會發布到正式站。

```powershell
npm run build
npm run check
node scripts/preview.mjs --port 4286 --mount /magic-game-world/
```

用另一個終端機進入本遊戲目錄，安裝 package-lock.json 內的測試相依套件及 Playwright 的 Chromium，執行下列指令。

```powershell
$env:MAGIC_KITCHEN_TEST_URL = 'http://127.0.0.1:4286/magic-game-world/games/kingdom-kitchen-magic-pan/'
npm run test:flow
npm run test:responsive
npm run test:edge
```

- `test:flow` 驗收六道料理、貼紙和音量設定。`test:responsive` 驗收觸控橫直向、雙指及手勢中斷。`test:edge` 另驗證本遊戲的 Service Worker、離線遊玩、旋轉、攪拌方向、慣性與失手復位。
- 可設定 `MAGIC_KITCHEN_SCREENSHOTS` 為截圖目錄，或執行 `node _shot.cjs` 留下玉米濃湯流程截圖。
- `assets/game/layout.js` 的 CSS 像素矩形和橢圓同時供繪圖、命中測試及 `render_game_to_text()` 使用。`motion.js` 在標準化湯面上處理角速度、阻尼、碰撞和邊界。每次調整 `game.js` 載入的圖片，請同步檢查 `assets/royal/`、`sw.js` 快取清單及版本。
- 本遊戲的開發、提交和發布依根目錄 AGENTS.md。原本的獨立 Pages 已停用。