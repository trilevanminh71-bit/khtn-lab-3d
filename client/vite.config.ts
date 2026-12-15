/// <reference types="vitest" />
/**
 * Cấu hình Vite + PWA cho KHTN-Lab 3D.
 * - mode "usb": dùng base "./" để chạy từ USB qua server cục bộ (thư mục con bất kỳ).
 * - Workbox precache toàn bộ JS/CSS/HTML/ảnh → mở offline hoàn toàn sau lần tải đầu.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';

/** Cặp cổng cố định của dự án (5173/8000 dành cho dự án khác) */
const FRONTEND_PORT = 5175;
const BACKEND_URL = 'http://localhost:8001';

/**
 * Plugin nhỏ: chèn <link rel="preload"> cho các font dùng ngay ở Sảnh (Inter + Be Vietnam Pro 700, bộ latin + vietnamese),
 * dùng đúng tên tệp đã băm của bản build → chữ hiện đúng font sớm hơn, không nhấp nháy đổi font.
 */
function preloadLobbyFonts(): Plugin {
  let base = '/';
  const wanted = [
    /inter-vietnamese-wght-normal-.*\.woff2$/,
    /inter-latin-wght-normal-.*\.woff2$/,
    /be-vietnam-pro-vietnamese-700-normal-.*\.woff2$/,
    /be-vietnam-pro-latin-700-normal-.*\.woff2$/
  ];
  return {
    name: 'khtn-preload-lobby-fonts',
    apply: 'build',
    configResolved(cfg) {
      base = cfg.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const names = Object.keys(ctx.bundle ?? {});
        return wanted.flatMap((re) => {
          const file = names.find((n) => re.test(n));
          return file
            ? [{ tag: 'link', injectTo: 'head' as const, attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: base + file } }]
            : [];
        });
      }
    }
  };
}

export default defineConfig(({ mode }) => {
  const rootPath = mode === 'usb' ? '.' : '/';
  return {
  base: mode === 'usb' ? './' : '/',
  // Dev server: cố định 5175, báo lỗi thay vì tự nhảy cổng; proxy /api → backend 8001
  server: {
    host: true,
    port: FRONTEND_PORT,
    strictPort: true,
    proxy: { '/api': { target: BACKEND_URL, changeOrigin: true } }
  },
  preview: {
    host: true,
    port: FRONTEND_PORT,
    strictPort: true,
    proxy: { '/api': { target: BACKEND_URL, changeOrigin: true } }
  },
  plugins: [
    react(),
    preloadLobbyFonts(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png', 'favicon.ico', 'models/README.md'],
      manifest: {
        name: 'KHTN-Lab 3D — Phòng thí nghiệm ảo Lớp 10',
        short_name: 'KHTN-Lab 3D',
        description: 'Phòng thí nghiệm 3D ảo siêu nhẹ Vật lí – Hóa học – Sinh học Lớp 10, chạy offline.',
        id: rootPath,
        lang: 'vi',
        categories: ['education'],
        theme_color: '#0f766e',
        background_color: '#0b1220',
        display: 'standalone',
        orientation: 'any',
        start_url: rootPath,
        scope: rootPath,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' }
        ],
        shortcuts: [
          { name: 'Phòng Lab', short_name: 'Phòng Lab', description: 'Mở Phòng Lab 3D', url: rootPath, icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Cổng giáo viên', short_name: 'Giáo viên', description: 'Giao bài và xem kết quả lớp', url: rootPath === '/' ? '/giao-vien' : './giao-vien', icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] }
        ],
        screenshots: [
          { src: 'screenshots/lobby-wide.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Sảnh KHTN-Lab 3D' },
          { src: 'screenshots/lobby-narrow.png', sizes: '390x844', type: 'image/png', form_factor: 'narrow', label: 'Sảnh KHTN-Lab 3D trên điện thoại' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest,woff2,webp,jpg,jpeg}'],
        globIgnores: ['og-image.png', 'screenshots/**'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /\.(?:txt|xml|ico|png|webmanifest)$/],
        maximumFileSizeToCacheInBytes: 1024 * 1024
      }
    })
  ],
  build: {
    target: 'es2019',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          react: ['react', 'react-dom'],
          data: ['dexie', 'zustand']
        }
      }
    }
  },
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts']
  }
};
});
