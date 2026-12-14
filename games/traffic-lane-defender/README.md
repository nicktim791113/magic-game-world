# 車道防衛隊 · Traffic Lane Defender

在海灣公路指揮兩端來車。看見紅色預警時，先找相鄰空位，移走其中一輛車。若空位還沒出現，可以先煞車，或讓外線的車暫停在路肩。每輛車安全離開畫面都會得分。

## 開始遊玩

1. 在「出發設定」選擇 2 至 5 線，或選「輪換」逐局切換。車速可調為 0.5 至 1.5 倍。新手可先試三線、1.0 倍。
2. 路障挑戰由玩家在開局前自行勾選。未勾選時，後期也不會出現路障。
3. 按「開始遊戲」。黃框表示目前選車，紅框與驚嘆號標出接近的對向車。邊緣箭頭和倒數線標示即將進入的車流。
4. 觸控或滑鼠在車身向上、向下滑動，每次只移動一線。外側還能停靠一輛車，再往內滑動就能回到路面。直向手機另有選車、換道與煞車鍵，橫向顯示較大的路面。

| 鍵盤 | 功能 |
| --- | --- |
| Tab、Shift + Tab | 下一輛、上一輛可見車輛 |
| ↑、↓ 或 W、S | 移到相鄰車道或路肩 |
| 空白鍵 | 讓選定車輛短暫減速 |
| E | 清除最早出現的路障，也可以直接點選特定路障 |
| P、Esc | 暫停或繼續，Esc 在全螢幕時優先離開全螢幕 |
| M、F | 切換靜音、全螢幕 |

- 安全通過累計連擊。連擊滿 5、12 時，通行得分分別變為 2、3 倍。避開已形成威脅的對向車並擦身而過，加 2 分及 2 連擊，每對車只計一次。
- 路障出現後有 0.65 秒緩衝。香蕉皮會迫使車輛嘗試安全換道，無空位時改為減速。垃圾袋會減速，油漬會加速。路障桶會留住車輛，直到玩家點桶放行。受困車仍會被其他車撞上。清除得 1 分，解救得 2 分。
- 「音量設定」分別調整音效和配樂，可切換動態配樂與原版配樂。主選單提供十種車聲試聽。暫停時可開啟說明或調整音量。
- 暖身、巡航、尖峰、極限分別從第 0、22、52、90 秒開始。每 35 秒轉換海港景色。按「結束」可提早結算，回設定畫面可返回魔法遊戲世界。

## 開發與檢查

依[根目錄規則](../../AGENTS.md)與[整合專案 README](../../README.md)處理工作目錄、備份、Git 及發布。只在魔法遊戲世界的 `games/traffic-lane-defender/` 修改原始碼。初次準備請從整合根目錄執行 `npm run setup`。完整建置、離線預覽、測試皆使用本專案。

```powershell
npm run build
npm run check
node --test games/traffic-lane-defender/scripts/physics.test.mjs
npm run preview -- --port 4196 --mount /magic-game-world/
```

在 [Pages 子路徑預覽](http://127.0.0.1:4196/magic-game-world/games/traffic-lane-defender/) 測試。需使用 HTTP 或 HTTPS。首次完整載入並等待 Service Worker 啟用後，可斷網重開。大廳和遊戲各自快取，須先各連線開啟一次。最高分、車道及音量沿用原瀏覽器儲存鍵，正式站與本機預覽分開存放。

驗收記錄和模擬參數見[驗收報告](驗收報告.md)。瀏覽器回歸使用 Playwright Chromium。必要時將環境變數 `PLAYWRIGHT_PATH` 指到已安裝的 playwright 套件目錄。在預覽執行中，從根目錄另一個終端機執行下列指令。

```powershell
node games/traffic-lane-defender/scripts/browser.test.cjs
node games/traffic-lane-defender/scripts/simulate.cjs --suite balance --seeds 40 --seconds 1200
```

## 程式與素材

- `index.html`、`assets/arcade.css` 和 `assets/game.js` 管理選單、觸控、鍵盤、暫停、存檔、固定時間步進及測試介面。
- `assets/traffic.js` 是瀏覽器與 Node 模擬共用的交通規則。使用 1440 × 810 世界座標，車輛以中心點定位。每秒 120 步。
- `assets/display.js` 和 `assets/scenery.js` 負責路面、日夜、車燈、輪胎、車身姿態、預警與特效。車種使用 `assets/cars/` 下十款獨立 PNG，保留原有圖集和 GIF 作為參考。海灣主視覺 `assets/bay.webp` 由圖像生成工具製作。字型授權見 [Noto](assets/noto-LICENSE.txt)。
- `assets/audio.js` 負責 Web Audio 引擎、動態編曲、音效與混音。十款 WAV 來自既有 [Mixkit 裁切紀錄](assets/sounds/vehicle-sounds-credits.json)，依根目錄流程還原。保留原版 `assets/music/toy-car-battle.mp3` 與交叉淡化播放。
- `manifest.webmanifest` 和 `service-worker.js` 管理安裝與離線。修改上線內容時，請更新快取版本，新增或移動資產也要同步檢查預載清單。若修改 HTML 的 Tailwind class，在本遊戲目錄執行下列命令，再回根目錄建置與驗證。

```sh
npm exec --yes --package=tailwindcss@3.4.17 -- tailwindcss --input scripts/tailwind-input.css --content index.html --output assets/tailwind.css --minify
```
