/**
 * e2e/mobile-bench.spec.ts — Bàn thí nghiệm trên điện thoại dọc 360 px: tên bước hướng dẫn không bị cắt; đang đo thì bảng
 * dưới thu còn một dải để nhìn cảnh 3D (đo xong / có sự cố thì mở lại, mở tay được, tiêu điểm bàn phím không nhảy).
 */
import { expect, test, type Page } from '@playwright/test';
import { enterLesson, hud, openAsStudent, primary, skipPretest, wearPpe } from './helpers';

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

test('tên bước hướng dẫn dài hiện đủ, không bị cắt "…"', async ({ page }) => {
  test.setTimeout(120_000);
  await openAsStudent(page);
  await enterLesson(page, 'Hóa học', 'Chuẩn độ Fe²⁺ bằng KMnO₄');
  await skipPretest(page);
  const title = page.getByTestId('guided-coach').locator('button[aria-expanded] > span.min-w-0');
  await expect(title).toBeVisible();
  // Tên dài nhất cỡ này trong dữ liệu hướng dẫn
  await title.evaluate((el) => {
    el.textContent = 'Đo với nhiều giá trị biến trở';
  });
  // Không còn phần nào của tên bị giấu theo chiều ngang lẫn chiều dọc
  const hidden = await title.evaluate((el) => ({ wide: el.scrollWidth - el.clientWidth, tall: el.scrollHeight - el.clientHeight }));
  expect(hidden.wide).toBeLessThanOrEqual(1);
  expect(hidden.tall).toBeLessThanOrEqual(2);
});

/** Vào bài Biến thiên enthalpy (mỗi lần đo chạy hoạt cảnh 3 giây) tới đúng lúc nút chính là "Đo" */
async function readyToMeasure(page: Page, concentration?: string): Promise<void> {
  await openAsStudent(page);
  await enterLesson(page, 'Hóa học', 'Bài 17 – Biến thiên enthalpy');
  await skipPretest(page);
  await wearPpe(page);
  for (const label of ['Làm bước này', 'Làm bước này', 'Chỉnh xong']) {
    await expect(primary(page)).toContainText(label);
    if (label === 'Chỉnh xong' && concentration) {
      await hud(page).getByRole('button', { name: 'Mở thanh trượt để chỉnh' }).click();
      await hud(page).locator('[data-guide~="param-C"] input[type="range"]').fill(concentration);
    }
    await primary(page).click();
  }
  await expect(primary(page)).toHaveText(/Đo$/);
}

/** Đứng đồng hồ của trang (hoạt cảnh đo không tự xong) để kiểm tra bảng lúc đang đo mà không phải chạy đua với 3 giây */
const freeze = (page: Page): Promise<void> => page.clock.pauseAt(Date.now() + 60_000);

const height = async (page: Page, part: 'panel' | 'scene'): Promise<number> =>
  (await (part === 'panel' ? hud(page) : page.locator('[aria-label="Không gian thí nghiệm 3D"]')).boundingBox())!.height;

test('đang đo thì bảng dưới thu còn một dải, đo xong mở lại; tiêu điểm vẫn ở nút chính', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await readyToMeasure(page);
  const idleScene = await height(page, 'scene');
  await primary(page).focus();
  await freeze(page);
  await page.keyboard.press('Enter');
  await expect(hud(page)).toHaveAttribute('data-watching', 'true');
  await expect(primary(page)).toBeDisabled();
  await expect(primary(page)).toBeFocused();
  expect(await height(page, 'panel')).toBeLessThanOrEqual(90);
  expect(await height(page, 'scene')).toBeGreaterThan(idleScene + 100);
  await page.clock.resume();
  await expect(hud(page).getByText(/Số đo vừa có/)).toBeVisible({ timeout: 20_000 });
  await expect(hud(page)).not.toHaveAttribute('data-watching', 'true');
  await expect(primary(page)).toBeFocused();
  await expect(primary(page)).toBeEnabled();
});

test('đang đo vẫn mở bảng bằng tay được', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await readyToMeasure(page);
  await freeze(page);
  await primary(page).click();
  await expect(hud(page)).toHaveAttribute('data-watching', 'true');
  await hud(page).getByRole('button', { name: 'Mở đầy đủ bảng bài học' }).click();
  await expect(hud(page)).not.toHaveAttribute('data-watching', 'true');
  await expect(hud(page).getByRole('tab', { name: 'Làm thí nghiệm' })).toBeVisible();
});

test('đang đo mà có sự cố thì bảng không thu', async ({ page }) => {
  test.setTimeout(120_000);
  // Zn với CuSO₄ trên 0,9 M: vẫn đo nhưng có cảnh báo dung dịch nóng bắn
  await readyToMeasure(page, '1');
  await primary(page).click();
  await expect(primary(page)).toContainText('Đang đo');
  await expect(hud(page)).not.toHaveAttribute('data-watching', 'true');
});

test('phép đo ngắn (chuẩn độ, dưới 1 giây) không làm bảng sụp xuống rồi bật lên ngay', async ({ page }) => {
  test.setTimeout(120_000);
  await openAsStudent(page);
  await enterLesson(page, 'Hóa học', 'Chuẩn độ Fe²⁺ bằng KMnO₄');
  await skipPretest(page);
  await wearPpe(page);
  for (const label of ['Làm bước này', 'Làm bước này', 'Chỉnh xong']) {
    await expect(primary(page)).toContainText(label);
    await primary(page).click();
  }
  await expect(primary(page)).toHaveText(/Đo$/);
  // Ghi lại nếu bảng từng thu, dù chỉ trong chốc lát
  await hud(page).evaluate((el) => {
    new MutationObserver(() => {
      if (el.hasAttribute('data-watching')) el.setAttribute('data-was-watching', 'true');
    }).observe(el, { attributes: true, attributeFilter: ['data-watching'] });
  });
  await primary(page).click();
  await expect(hud(page).getByText(/Số đo vừa có/)).toBeVisible({ timeout: 40_000 });
  await expect(hud(page)).not.toHaveAttribute('data-was-watching', 'true');
});

test('số đo chưa ghi được: câu chỉ cách sửa và nút chính cùng nằm trọn trên màn hình', async ({ page }) => {
  test.setTimeout(120_000);
  await openAsStudent(page);
  await enterLesson(page, 'Hóa học', 'Chuẩn độ Fe²⁺ bằng KMnO₄');
  await skipPretest(page);
  await wearPpe(page);
  for (const label of ['Làm bước này', 'Làm bước này', 'Chỉnh xong']) {
    await expect(primary(page)).toContainText(label);
    await primary(page).click();
  }
  await expect(primary(page)).toHaveText(/Đo$/);
  await primary(page).click(); // 0 mL → chưa tới điểm cuối
  const reason = hud(page).getByRole('alert');
  await expect(reason).toBeVisible({ timeout: 40_000 });
  await expect(primary(page)).toContainText('Chỉnh thể tích');
  // Cả hai phải nằm trọn trong phần bảng đang thấy, không bị cắt ở mép dưới
  await expect(primary(page)).toBeInViewport({ ratio: 1 });
  await expect(reason).toBeInViewport({ ratio: 1 });
  expect((await reason.boundingBox())!.y).toBeLessThan((await primary(page).boundingBox())!.y);
});
