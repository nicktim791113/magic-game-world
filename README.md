# 魔法遊戲世界

從同一個入口進入八款現有遊戲。每款遊戲都收在 `games/` 底下，保有自己的原始碼、頁面、存檔與離線範圍。魔法小皇宮的九個小遊戲仍由原本的城堡選單進入。

[遊戲網站](https://nicktim791113.github.io/magic-game-world/)

## 本機開發

需要 Node.js 22.12 以上以及 npm。在此資料夾執行下列指令。

```powershell
npm run setup
npm run dev
```

瀏覽 [本機遊戲世界](http://127.0.0.1:4173/)。`setup` 安裝兩個 Vite 遊戲的鎖定依賴，`dev` 建置所有遊戲並啟動本機伺服器。修改後執行 `npm run build` 即可在已開啟的預覽重新整理。兩個 Vite 遊戲也能在各自的資料夾執行 `npm run dev` 即時預覽。

乾淨的 checkout 第一次執行 `setup` 時，需要連線與 FFmpeg 來準備車道防衛隊的車聲。已有完整車聲時會沿用現有檔案。GitHub Actions 會準備這些音效並併入遊戲成品，Git 儲存庫只追蹤來源與裁切資料。授權依 [Mixkit 音效授權](https://mixkit.co/license/modal/sfxFree/)。

| 想修改 | 位置 |
|---|---|
| 入口版面、文字、安裝說明 | [portal/](portal/) |
| 八扇門的名稱、路徑和靜態遊戲發布清單 | [scripts/games.mjs](scripts/games.mjs) |
| 各遊戲程式與資產 | [games/](games/) |
| 共用工作方式 | [AGENTS.md](AGENTS.md) |
| 來源版本、各遊戲工作規則與測試方式 | [整合盤查](docs/整合盤查.md) |

## 驗證與發布

```powershell
npm run build
npm run check
npm run preview -- --port 4174 --mount /magic-game-world/
```

[Pages 子路徑預覽](http://127.0.0.1:4174/magic-game-world/) 模擬專案型 GitHub Pages。相同的 `dist/` 可部署在網站根目錄或子路徑。

[GitHub Actions 發布流程](.github/workflows/pages.yml) 隨新儲存庫的 `main` 分支建置、驗證並部署 `dist/`。「魔法遊戲世界」入口和八個 `games/` 路徑由同一個 Pages 網址提供。流程依照 [GitHub Pages 自訂工作流程文件](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 安裝、離線和存檔

- 主入口可安裝成「魔法遊戲世界」。各遊戲也保有原來的個別 PWA 設定。進入任一遊戲的主選單可循「返回遊戲世界」回到共同入口。魔法小皇宮內的小遊戲先回城堡選單。
- 入口只快取自己的版面、封面和安裝素材。各遊戲第一次連線開啟後建立自己的離線快取，建議等第一次載入完成再離線。樂佩的離線下載約 71 MiB，其他遊戲如操作特定模式需要的素材未預載，會在連線使用時按原有策略載入。
- 樂佩的遊戲可離線啟動。背景音樂和字母歌曲維持原有的瀏覽器串流方式，斷網時可能無法播放。
- 同一瀏覽器設定檔、同一 HTTPS 網域下，既有遊戲存檔可按原存檔鍵讀取。切換網域、瀏覽器設定檔或從本機預覽切到線上會使用不同的瀏覽器儲存空間。
- 整合站與舊站共用網域。舊站部分 Service Worker **重新啟用時**可能清掉同網域的快取，屆時須重新建立整合站的離線快取。已有進度使用的是瀏覽器的存檔空間。各自專用網域可完全隔離這項影響。

## 入口素材

入口插畫、遊戲傳送門封面與 PWA 圖示由內建圖像生成工具製作，網頁文字與控制項由 HTML 呈現。原遊戲素材與授權紀錄各自跟隨原始碼。入口內用的 Noto Serif TC 字型採用 [SIL OFL](portal/art/Noto-Serif-TC-OFL.txt)。
