import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// ============================================================
// Vite 設定檔
// ------------------------------------------------------------
// 整合建置使用相對路徑，讓入口可部署到任意 GitHub Pages 子目錄。
// 各遊戲的 PWA 啟動路徑和 service worker 範圍跟隨同一個 base。
// ============================================================
const base = process.env.MAGIC_GAME_BASE ?? "/magic-worker/";

export default defineConfig({
  base,
  server: { open: false },
  plugins: [
    // vite-plugin-pwa：自動產生 manifest 與 service worker，
    // 讓這個網頁可以「安裝成 App」並支援離線。
    VitePWA({
      registerType: "autoUpdate", // 有新版本時自動更新
      includeAssets: ["favicon.svg", "apple-touch-icon-180.png"],
      manifest: {
        name: "魔法小工人 Magic Worker",
        short_name: "魔法小工人",
        description: "一個 2.5D 橫向捲軸闖關小遊戲",
        lang: "zh-Hant",
        theme_color: "#4a90d9",
        background_color: "#05080f",
        display: "standalone", // 像 App 一樣全螢幕、沒有瀏覽器網址列
        orientation: "landscape",
        start_url: base,
        scope: base,
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
    }),
  ],
});
