/**
 * e2e/vr.spec.ts — Nút "Kính VR" (WebXR).
 *  - Giả lập navigator.xr báo hỗ trợ immersive-vr → nút hiện trên thanh điều khiển mô phỏng; bấm → lõi 3D xin phiên
 *    'immersive-vr' với hệ 'local-floor' (giả lập từ chối → báo lỗi tiếng Việt, cảnh 3D trên màn hình vẫn chạy).
 *  - Không có navigator.xr (máy tính / điện thoại thường) → không có nút trên thanh, mục "⋯" hiện nút khóa kèm ghi chú.
 * Không có kính thật trong CI nên không kiểm thử được phần hiển thị trong kính (xem kiểm thử đơn vị core/xr/__tests__).
 */
import { expect, test, type Page } from '@playwright/test';

const PROFILE = { role: 'student', name: 'Nguyễn Văn An', classCode: '10A1', studentCode: 'HSTEST', autoCode: true, savedAt: 1 };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.addInitScript((p) => {
    localStorage.setItem('atomix_user_profile', JSON.stringify(p));
    localStorage.setItem('khtn-lab-settings', JSON.stringify({ showOnboarding: false }));
  }, PROFILE);
});

async function openLesson(page: Page): Promise<void> {
  await page.goto('/');
  const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
  await expect(chooser).toBeVisible({ timeout: 30_000 });
  await chooser.getByRole('button', { name: /Làm bài tập/ }).click();
  const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
  await expect(picker).toBeVisible();
  await picker.getByText('Bài 6 – Thực hành: Đo tốc độ', { exact: true }).click();
  await expect(picker).toHaveCount(0);
  const pre = page.locator('[role="dialog"][aria-label^="Bước 1/5 · Kiểm tra đầu giờ"]');
  await pre.waitFor({ state: 'visible', timeout: 25_000 }).catch(() => undefined);
  if (await pre.count()) await pre.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(page.getByRole('toolbar', { name: 'Điều khiển mô phỏng' })).toBeVisible();
}

test('Có kính WebXR: nút "Kính VR" hiện trên thanh, bấm thì xin phiên immersive-vr + local-floor', async ({ page }) => {
  await page.addInitScript(() => {
    const calls: Array<{ mode: string; init: unknown }> = [];
    (window as unknown as { __xrCalls: typeof calls }).__xrCalls = calls;
    const xr = {
      isSessionSupported: (mode: string) => Promise.resolve(mode === 'immersive-vr'),
      requestSession: (mode: string, init: unknown) => {
        calls.push({ mode, init });
        return Promise.reject(new Error('Người dùng chưa cho phép'));
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    };
    Object.defineProperty(navigator, 'xr', { value: xr, configurable: true });
  });
  await openLesson(page);
  const bar = page.getByRole('toolbar', { name: 'Điều khiển mô phỏng' });
  const vr = bar.getByRole('button', { name: 'Kính VR' });
  await expect(vr).toBeVisible();
  await expect(vr).toBeEnabled();
  await vr.click();
  const calls = await page.evaluate(() => (window as unknown as { __xrCalls: Array<{ mode: string; init: { requiredFeatures?: string[]; optionalFeatures?: string[] } }> }).__xrCalls);
  expect(calls.length).toBeGreaterThanOrEqual(1);
  expect(calls[0].mode).toBe('immersive-vr');
  expect(calls[0].init.requiredFeatures).toContain('local-floor');
  expect(calls[0].init.optionalFeatures).toContain('hand-tracking');
  // Bị từ chối → báo lỗi, cảnh 3D trên màn hình vẫn còn
  await expect(page.getByText(/Không vào được chế độ VR/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('canvas')].some((c) => c.clientWidth > 200))).toBe(true);
  // Mục "⋯" không còn nút khóa
  await bar.getByRole('button', { name: 'Thêm điều khiển' }).click();
  await expect(page.getByTestId('vr-unsupported')).toHaveCount(0);
});

test('Không có kính: không có nút trên thanh, mục "⋯" có nút Kính VR bị khóa kèm ghi chú', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', { value: undefined, configurable: true });
  });
  await openLesson(page);
  const bar = page.getByRole('toolbar', { name: 'Điều khiển mô phỏng' });
  await expect(bar.getByRole('button', { name: 'Kính VR' })).toHaveCount(0);
  await bar.getByRole('button', { name: 'Thêm điều khiển' }).click();
  const box = page.getByTestId('vr-unsupported');
  await expect(box.getByRole('button', { name: 'Kính VR' })).toBeDisabled();
  await expect(box).toContainText('Cần kính VR hỗ trợ WebXR (Meta Quest, Pico…) và mở trang bằng trình duyệt của kính');
});
