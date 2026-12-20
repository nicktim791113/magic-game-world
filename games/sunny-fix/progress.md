Original prompt: 為孩子設計第十款原創直式房屋改造 ASMR 遊戲。從窗戶開始，透過點按和拖曳清除蟲蟲、蜘蛛網與垃圾，逐步修復家具，選擇新造型並欣賞整新成果。提供多關卡、教學、音效開關與重玩。

## 暖暖修繕屋

- 整合基準 `184941d`，沿用根目錄靜態遊戲打包、相對網址及獨立的離線範圍。
- 設計三房十二關，先完成窗戶五步驟，再延伸到家具。從房間選物件，近景清理及修繕，選樣式後展示前後對照，回房繼續。
- 使用一個直式 Canvas 搭配 HTML 按鈕。Pointer Events 支援手指與滑鼠，幼兒可用點按替代拖曳。Web Audio 產生原創音效。
- 完成房間髒污與乾淨圖層、十二件物件、教學小貓、觸控和滑鼠操作、每步存檔、音效開關、前後對照及重玩。遞進式刮污以圖像透明度取樣，掃過大部分污面即可通過。
- 修正部分行動瀏覽器等候圖片解碼卡住、長螢幕近景比例、拖曳後首次點色票沒有反應等問題。支援 WebKit 缺少 Canvas 濾鏡時的上色與背景柔化。畫筆動畫呈現新造型，狐狸畫保留原本的圖案顏色。
- 遊戲內部的 `window.render_game_to_text()` 可取得物件、步驟、剩餘目標、進度及星數。座標原點在畫布左上角，向右與向下為正。可用 `window.advanceTime(ms)` 推進動畫，時間不會代替玩家完成操作。

## 發布前的本機驗收紀錄

- 根目錄建置與檢查通過，共十款。從 Pages 子路徑測試入口到遊戲再返回。十款各連線及離線走一次，均能往返。「樂佩的魔法世界」兩首原有串流音樂離線時請求失敗，與根目錄已知限制一致。
- 在 Chromium 模擬直式觸控，通過三個房間、十二件物品、點按和拖放、放錯重試、提示、重玩與 12 顆星。斷網可重開與繼續，重整後保留音效選擇、步驟、房間和完成紀錄。
- 滑鼠用 Chromium、WebKit 走完窗戶兩輪。確認不同窗框、前後比較、回房、重玩與重新載入。另以遊戲開發技能的 Playwright 用戶端驗證刮除痕跡與遊戲狀態。測試紀錄採瀏覽器模擬，未做手機實機安裝、觸控、喇叭試聽或正式站發布。
- 可重跑的測試放在 [tests/browser.mjs](tests/browser.mjs)，操作和實機驗收項目見 [README](README.md)。

## 窗戶十步版

- 以 `c36948c` 為基準，窗戶從五步擴充為十步，其他十一件仍保留原有關卡順序。
- 存檔沿用 `sunnyFix.v1`。舊窗戶的進度對應到新版步驟，保留房間、已選造型和音效設定。離線快取更新到 v8，收錄 `window.js`。
- 窗戶依序用夾子、掃把、除塵撢、噴霧、刮刀、毛刷、玩具槌、吸塵器、吸盤玻璃、油漆刷。視覺與碰撞共用工具作用點，拖動觸控時上移，放手後留在近景。滑鼠懸停與教學不計入進度。Web Audio 為各工具合成專屬聲響，拖曳時依材質和速度調整聲音。
- 本機第一輪整合驗證通過 Chromium 滑鼠十步、觸控十二關、斷網續關和返回。WebKit 桌面滑鼠跑完十步、重玩與對照。依畫面微調刷子、吸塵器及刮刀作用面。
- 定稿複驗通過根目錄 build/check、遊戲的 Playwright 滑鼠十步／觸控十二關、斷網續關與入口返回。另以 320 × 568 及 428 × 926 測試畫面和落點，驗證五個舊窗戶檢查點、已完成造型、其他物件存檔及靜音設定可讀。單檔 HTML 在 Chromium 斷網模式下能從第一步玩到第十步，使用獨立的 `sunnyFix.preview.v2` 存檔。
- 手機實機試玩時，請確認手指是否遮住工具作用點，並試聽敲擊和刮擦的音量。

## 插畫製作

以內建圖像生成工具製作專用素材。先繪製三間整新後的房間，再分別參照同一間的完成圖繪製髒亂版本。近景使用獨立物件圖集、木窗框和花園。整理圖像時使用 Sharp 壓縮為 WebP，從暖暖立繪輸出兩個 PNG 圖示，並以客廳和暖暖製作入口封面。互動工具、小手、蟲蟲、垃圾、玻璃裂紋與粒子由程式繪製。以下保留本版的生成提示，供後續擴充比對。

<details>
<summary>room1.webp</summary>

```text
Original portrait 2:3 children's mobile renovation game BACKGROUND illustration. One gorgeous cozy lived-in woodland cottage LIVING ROOM, seen close in straight-on frontal dollhouse view with some floor visible. It is morning on a lush spring day. Professionally art-directed, beautiful high-end hand-painted 3D game environment, chunky round toy shapes with detailed painterly textures, rich amber sun light and elegant cast shadows, peach wallpaper with tiny daisies, honey wood beams, curved window trim, mint pistachio and coral accents, very polished, saturated and cheerful yet harmonious. Make it feel like a picture from an enchanting animated movie. NO user interface, absolutely NO text, NO labels, NO characters. Full bleed art. The room must contain four large, distinct key objects, all fully visible and in separate areas.
Upper left: one huge rustic rounded square wooden 4-pane cross window, adorable cream curtains tied open, with glowing blue sky and green garden beyond. Upper right: a large round teal and gold old-fashioned wall clock. Lower left: one plush coral pink armchair with rounded arms and a yellow star cushion. Lower right: one narrow mint green wooden chest of drawers with brass knobs, a couple of books and a little flowerpot on top. All clearly visible. Center floor with a warm woven round rug. Small atmospheric finishing details: a few sunlit dust motes, trailing green leaves, little potted plants on edges, shiny floorboards, natural warm shadows. The four objects occupy the middle 75 percent of the illustration vertically; leave floor at bottom and beam/ceiling at top. NOT a flat vector, NOT photographic, NOT isometric. A delightfully sunny, clean and newly restored room, no mess, no dirt.
```

</details>

<details>
<summary>dirty1.webp</summary>

```text
Edit this exact children's game illustration to show the BEFORE state of this same room, abandoned for months. Preserve the exact perspective, framing, vivid warm colors, lighting, size and pixel position of every piece of furniture, the details of the original as closely as possible. Do not move things, do not zoom or mirror. Keep the image sweet, clear and charming for small children, daylight. The room is a big fun mess! Main window: stained dirty foggy turquoise glass with creamy brown muddy streaks, some spiderwebs hanging from the corners, obvious cracks in two lower panes. Clock: dusty, crook-handed, little cobwebs. Chair: small rips with fluffy cotton peeking through, chocolate smears on upholstery and a few leaves, cushion remains. Dresser: mud, a slightly open drawer and cobwebs. Scatter a modest amount of distinct, colorful, medium-sized cartoon rubbish like a few crumpled paper balls, a discarded soda can, candy wrappers and several dead leaves on the bare floor and rug. Keep the items individually recognizable. No characters, no insects (we will add animated ones in-game), no UI, no words, no changes to the canvas area or layout. Professional polished 3D cartoon toy-like hand-painted kids game.
```

</details>

<details>
<summary>room2.webp</summary>

```text
Create one portrait 2:3 children's mobile renovation game BACKGROUND illustration, full bleed. One gorgeous cozy woodland cottage CHILD’S BEDROOM, seen close in straight-on frontal dollhouse view with some floor visible. Beautiful expensive cartoon 3D game environment with soft handpainted textures, chunky rounded toy shapes, amber sunlight and elegant cast shadows, lilac wallpaper with tiny gold stars, warm honey wood beams, pastel blueberry blue and coral accents, polished and cheerful, rich colors, like an enchanting animated movie. NO interface or panels, NO characters, NO words or labels. Four large focal objects, all fully visible and in separate areas:
Upper left: one big adorable framed painting of a cute fox on wall, golden frame. Upper right: one lovely wide hanging pendant lamp with a bell-shaped yellow lampshade and a small tassel, clearly isolated against wall. Lower left: a small charming wooden child's bed with a blue patchwork quilt and plump pillow, from the side, fits within the left 60 percent of frame. Lower right: large classic wooden toy rocking horse with a red saddle facing left, separate from bed. A pretty rug spans the wood floor. Subtle finishing details: tall bright narrow window along far left edge casting sunlight into the room, greenery, lavender, blue and orange textiles, little stars and tiny clouds, magical cozy storybook atmosphere. The four focal objects occupy the middle 75 percent of the art vertically, leave floor at bottom and beam/ceiling at top. No characters or people, clean, newly restored, no mess.
```

</details>

<details>
<summary>dirty2.webp</summary>

```text
Edit this exact children's game illustration to show the BEFORE state of this very same room, abandoned for months. Preserve the exact perspective, framing, vivid warm colors, lighting, size and pixel position of every piece of furniture. Do not move things, do not zoom or mirror. Keep the image sweet, clear and charming for small children, daylight. The room is a big fun mess! Fox picture dusty with streaks, scratches and wispy corner cobwebs. Yellow lamp dusty, ripped with dangling threads and cobwebs. Bed: messy dirty quilt with a few holes and tufts of cotton coming out of the pillow, some green leaves, dusty blankets with brown pawprint stains. Rocking horse: scuffed old wood, mud, cobwebs. Scatter a modest amount of distinct, colorful, medium-sized cartoon rubbish on the floor and rug like crumpled paper balls, a discarded soda can, candy wrappers and several dead leaves. No characters, no insects (we will add animated ones in-game), no UI, no words, no changes to the canvas area or layout. Professional polished 3D cartoon toy-like hand-painted kids game.
```

</details>

<details>
<summary>room3.webp</summary>

```text
Create one vivid portrait 2:3 children's mobile renovation game BACKGROUND illustration, full bleed. One gorgeous cozy sunny woodland cottage KITCHEN, seen close in straight-on frontal dollhouse view with some floor visible. Beautiful expensive cartoon 3D game environment with soft hand painted textures, chunky rounded toy shapes, amber sunlight and elegant cast shadows, butter-yellow walls, warm honey wood beams, jade green subway tile backsplash and coral accents, polished and cheerful, rich colors, like an enchanting animated movie. NO interface or panels, NO characters, NO words or letters. Four LARGE focal objects, fully visible and in separate areas:
Upper left: one large wooden hanging wall shelf chunky shape with neatly arranged jars on the wall. Upper right: a wide copper cooking pot with side handles hanging by a hook on a brass wall rail. Lower left: a large nostalgic robin's egg blue retro refrigerator with silver handles and magnets, fully visible below the shelf. Lower right: a beautiful wide terracotta red vintage oven with a large black rounded glass door and brass knobs. A bright narrow window at far edge of room gives sunlight, potted herbs and flower details at edge. Visually balance the scene with the four named objects clear and clickable in their own quadrants. Leave space at top 10% and bottom 15% for ceiling and wood plank floor with a small gingham rug. Cosy magical ambience. Clean and newly restored. No dirt.
```

</details>

<details>
<summary>dirty3.webp</summary>

```text
Edit this exact children's game illustration to show the BEFORE state of this very same kitchen, abandoned for months. Preserve the exact perspective, framing, vivid warm colors, lighting, size and pixel position of every piece of furniture. Do not move things, do not zoom or mirror. Keep the image sweet, clear and charming for small children, daylight. The room is a big fun mess! Wall shelf is dusty and wobbly with cobwebs and spilling jam. Pot is a dirty copper with sticky dark scorch marks and dust. Mint refrigerator has lots of chocolate brown drips, smudges, streaks and cobwebs. Red oven has a cracked glass panel and black burnt cookie mess, cobwebs. Scatter a modest amount of distinct colorful medium-sized cartoon rubbish on the floor and rug like crumpled paper balls, a discarded soda can, banana peels, candy wrappers and several dead leaves. No characters, no insects (we will add animated ones in-game), no UI, no words, no changes to the canvas area or layout. Professional polished 3D cartoon toy-like hand-painted kids game.
```

</details>

<details>
<summary>items.webp</summary>

```text
A clean transparent GAME SPRITE SHEET in exactly 3 columns and 4 rows. Portrait aspect ratio 3:4. Exactly twelve isolated individual objects, one in the exact center of each equal square grid cell, no touching or overlaps, no grid lines, no text. Important each item must be fully visible, uniform spacing and padding. All viewed nearly STRAIGHT ON from the front with minimal perspective and no floor or surroundings. Exquisite polished premium cozy children's game art. Classic European woodland cottage furnishings. Delightful softly shaded 3D cartoon toys, very chunky, rounded varnished edges, golden sunlight from the upper left, rich saturated colors. Beautifully hand-painted details, dimension and soft highlights, soft shadowing on objects. Everything pristine, NEW. Transparent background.
Row 1 left: cute small honey colored house with red roof, chimney, blue windows and a tiny heart on door as an app icon. Row 1 center: round deep teal analog wall clock with gold details, two hands, dot markers only. Row 1 right: plush plump coral pink armchair with yellow star cushion.
Row 2 left: mint green three drawer wooden cabinet with golden round knobs. Row 2 center: wall mounted horizontal wooden shelf with big colorful ceramic jars. Row 2 right: ornate copper cauldron cooking pot with two brass handles and a lid.
Row 3 left: retro turquoise refrigerator with silver handles and magnets. Row 3 center: beautiful terracotta red baking oven with large dark glass door and brass knobs. Row 3 right: square gold framed portrait of an adorable orange fox on teal.
Row 4 left: yellow bell-shaped hanging lamp with scalloped mustard shade, short cord and a tiny tassel. Row 4 center: little wooden child's bed with blue patchwork quilt and plump pillow in side view. Row 4 right: wooden toy rocking horse with red saddle and brown mane facing left. PLEASE use EXACT 3 column by 4 row grid, 12 isolated objects. No backdrop, no floor.
```

</details>

<details>
<summary>view.webp</summary>

```text
Square original illustration as a background art asset for a high-end children's mobile game. An idyllic view of the countryside from a cottage on a sunny spring morning. A single tiny honey yellow village cottage with an orange tiled roof and chimney tucked amongst rounded tree canopies in the lower right, a sunny meadow, a ribbon of pale path, wildflowers, rolling lush green hills, distant soft blue mountains, and a wide, luminous sky containing a few puffy clouds. A few leaves hang into the scene from the top edge. Peaceful happy atmosphere, golden morning sunshine from the upper left. Beautifully art directed polished 3D cartoon storybook world, softly painted textures, soft shadows, delightful chunky rounded forms, bright turquoise sky, spring green grass, pink and yellow flowers. Very readable simple composition. Full bleed outdoor landscape only. NO interior, NO window, NO frames or borders, NO words, NO humans, no UI.
```

</details>

<details>
<summary>frame.webp</summary>

```text
Square game sprite of a single whole cozy pinewood cottage window frame seen EXACTLY square on, orthographic no angle whatsoever. Full object surrounded by a slim transparent margin. A SQUARE rounded chunky honey-gold wooden frame, thick cross-shaped wooden mullion exactly centered, divides the frame into a precise regular 2 by 2 grid of FOUR equal square panes. Panes are pale sky blue smooth flat featureless glass, each has the same size, nothing overlaps them. Outer frame about 9% of overall width; inner cross mullion about 5% wide. Rounded corners. Flat top with no arch and flat bottom, a little wooden sill along bottom. Beautiful luxurious tactile 3D cartoon game art, like a hand polished wooden toy with soft highlights, clearly visible yellow-brown wood grain and carved bevels, golden rounded screws in outer corners, delicious warm golden highlights from upper left and soft ambient shadows. Vintage miniature dollhouse storybook. Keep the silhouette uncomplicated and uncluttered. No curtains, no plants, no scenery, no extra details or ornaments or symbols, NO text, no perspective. Transparent background outside the window.
```

</details>

<details>
<summary>cat.webp</summary>

```text
Single original character cutout, transparent background, square. A delightful fluffy round little marmalade orange kitten handyman mascot with big sparkling chocolate eyes, creamy white face, curved peach smile, cute blush and springy whiskers, wearing a tiny mint turquoise work cap with an embroidered yellow daisy, a teal worker's apron with a golden button and a yellow neck scarf. Warm, adorable, glossy stylized 3-D children's game character, rounded and sculpted with plush hand-painted fur, smooth shadows, sophisticated premium animation movie render. Bust portrait, showing big head and two small white paws, one paw holds a little colorful yellow and aqua window squeegee up beside the face. Happy and looking at viewer. Silhouette fills canvas, everything visible within frame, isolated character on fully transparent background. No background, NO words, NO logos, no stickers, no borders or shadow on floor.
```

</details>
