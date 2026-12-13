import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// 整合建置使用相對路徑，讓入口可部署到任意 GitHub Pages 子目錄。
const REPO_NAME = "magic-rpg";

export default defineConfig(({ command }) => ({
  base: process.env.MAGIC_GAME_BASE ?? (command === "build" ? `/${REPO_NAME}/` : "/"),
  server: { open: false },
  // Workbox 只會免除帶有雜湊的 bundles/ 檔案的快取版本檢查。
  // 固定檔名的 public/assets/ 圖片每次換圖都會更新快取。
  build: { assetsDir: "bundles" },
  plugins: [
    VitePWA({
      registerType: "autoUpdate", // 有新版本時自動更新
      includeAssets: ["icon-192.png", "icon-512.png", "icon-512-maskable.png"],
      manifest: {
        name: "星界旅人 Astral Voyager",
        short_name: "星界旅人",
        description: "一款太空探險 RPG —— 駕著太空船，航向每一顆未知的星球。",
        lang: "zh-Hant",
        theme_color: "#0b1f3a",
        background_color: "#05080f",
        display: "fullscreen",
        orientation: "landscape",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // 把這些檔案都快取起來，沒網路也能玩
        globPatterns: ["**/*.{js,css,html,png,svg,woff2}"],
      },
    }),
  ],
}));
