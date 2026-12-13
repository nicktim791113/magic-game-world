# 王國廚房：我的魔法平底鍋

2-3 歲幼兒向的互動料理小遊戲原型。這一版聚焦完整料理回合：選水果、接單、洗水果、切水果、下鍋、攪拌、獎勵。

目前水果：蘋果、香蕉、草莓、橘子。

## Play

https://nicktim791113.github.io/kingdom-kitchen-magic-pan/

## Run

Open `index.html` directly, or serve the folder with a static server:

```powershell
python3 -m http.server 5173
```

## 魔法遊戲世界整合版

整合版由共同專案根目錄建置及發布。完整料理流程與響應式測試預設使用上述本機網址。測試共同入口部署版本時，把 `MAGIC_KITCHEN_TEST_URL` 設成王國廚房的完整網址。

```powershell
$env:MAGIC_KITCHEN_TEST_URL = 'http://127.0.0.1:5173/magic-game-world/games/kingdom-kitchen-magic-pan/'
npm run test:flow
npm run test:responsive
```
