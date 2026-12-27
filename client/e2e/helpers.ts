/**
 * e2e/helpers.ts — Thao tác dùng chung cho kịch bản luồng học sinh: đăng nhập sẵn, mở bài, đeo bảo hộ, làm trắc nghiệm,
 * đọc IndexedDB của ứng dụng (bài nộp, hàng đợi gửi) để kiểm tra dữ liệu thật chứ không chỉ chữ trên màn hình.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export const PROFILE = { role: 'student', name: 'Nguyễn Văn An', classCode: '10A1', studentCode: 'HSTEST', autoCode: true, savedAt: 1 };

/** Không có máy chủ + đăng nhập sẵn + tắt tour */
export async function openAsStudent(page: Page): Promise<void> {
  await page.route('**/api/**', (route) => route.abort());
  await page.addInitScript((p) => {
    localStorage.setItem('atomix_user_profile', JSON.stringify(p));
    const s = JSON.parse(localStorage.getItem('khtn-lab-settings') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('khtn-lab-settings', JSON.stringify({ ...s, showOnboarding: false }));
  }, PROFILE);
  await page.goto('/');
}

export async function pickLesson(page: Page, subject: string, title: string): Promise<void> {
  const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
  await expect(picker).toBeVisible();
  await picker.getByRole('tab', { name: subject }).click();
  // Bài còn nháp có thêm một thẻ "đang làm dở" cùng tên → bấm mục trong danh sách (sau cùng)
  await picker.getByText(title, { exact: true }).last().click();
  await expect(picker).toHaveCount(0);
}

export async function enterLesson(page: Page, subject: string, title: string): Promise<void> {
  const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
  await expect(chooser).toBeVisible({ timeout: 60_000 });
  await chooser.getByRole('button', { name: /Làm bài tập/ }).click();
  await pickLesson(page, subject, title);
}

/** Hộp kiểm tra đầu giờ: bỏ qua (có xác nhận) */
export async function skipPretest(page: Page): Promise<void> {
  const pre = page.locator('[role="dialog"][aria-label^="Bước 1/5 · Kiểm tra đầu giờ"]');
  await expect(pre).toBeVisible({ timeout: 25_000 });
  await pre.getByRole('button', { name: 'Bỏ qua bước này' }).click();
  await page.getByRole('dialog', { name: /Bỏ qua bài kiểm tra đầu giờ/ }).getByRole('button', { name: 'Bỏ qua bước này' }).click();
  await expect(pre).toHaveCount(0);
}

/** Đeo kính, găng và đọc nhãn trên thanh bảo hộ */
export async function wearPpe(page: Page): Promise<void> {
  const bar = page.locator('[data-tour="ppe"]');
  for (const name of ['Đeo kính', 'Đeo găng']) await bar.getByRole('button', { name, exact: true }).click();
  await bar.getByRole('button', { name: 'Đọc nhãn', exact: true }).click();
  await page.getByRole('button', { name: 'Tôi đã đọc kĩ nhãn' }).click();
}

export const hud = (page: Page): Locator => page.locator('aside[data-tour="hud"]');
export const primary = (page: Page): Locator => hud(page).locator('[data-guide~="primary"]');

/** Trả lời đủ câu hỏi sau thí nghiệm rồi nộp */
export async function answerPostQuiz(page: Page): Promise<void> {
  const dlg = page.getByRole('dialog', { name: 'Câu hỏi sau thí nghiệm' });
  await expect(dlg).toBeVisible();
  for (const q of await dlg.getByRole('group').all()) await q.getByRole('radio').first().check();
  await dlg.getByRole('button', { name: 'Nộp bài kiểm tra' }).click();
}

export async function rateSurvey(page: Page, stars = 4): Promise<void> {
  const sheet = page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
  for (const row of await sheet.getByRole('radiogroup').all()) await row.getByRole('radio', { name: `${stars} sao` }).click();
}

/** Đọc cả một bảng IndexedDB của ứng dụng */
export async function readTable<T>(page: Page, table: string): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open('khtn-lab-3d');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => {
            open.result.close();
            resolve(req.result);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    table
  ) as Promise<T[]>;
}
