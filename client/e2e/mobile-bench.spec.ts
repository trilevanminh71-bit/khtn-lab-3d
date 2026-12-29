/**
 * e2e/mobile-bench.spec.ts — Bàn thí nghiệm trên điện thoại dọc 360 px: tên bước hướng dẫn không bị cắt.
 */
import { expect, test } from '@playwright/test';
import { enterLesson, openAsStudent, skipPretest } from './helpers';

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true });

test('tên bước hướng dẫn dài hiện đủ, không bị cắt "…"', async ({ page }) => {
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
