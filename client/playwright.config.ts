/**
 * playwright.config.ts — Kiểm thử giao diện tự động (E2E) chạy như người dùng thật trên bản build (vite preview).
 * Chạy: `npm run build && npm run test:e2e`. Cổng 4175 riêng để không đụng dev server 5175.
 * Chromium headless dùng SwiftShader (WebGL bằng CPU) để dựng được cảnh 3D trên máy CI không có GPU.
 */
import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.E2E_PORT === undefined ? 4175 : Number(process.env.E2E_PORT);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('E2E_PORT phải là cổng từ 1 đến 65535.');

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: process.env.E2E_PORT === undefined && !process.env.CI,
    timeout: 60_000
  }
});
