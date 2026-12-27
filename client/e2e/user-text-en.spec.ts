/**
 * e2e/user-text-en.spec.ts — Giao diện tiếng Anh không được đụng vào chữ người dùng viết:
 * tên học sinh, kết luận, ghi chép và nội dung bài giáo viên soạn hiện đúng nguyên văn, phần khung phiếu vẫn là tiếng Anh.
 */
import { expect, test } from '@playwright/test';
import { photogateSpeedPlugin } from '../src/plugins/physics/photogateSpeed';
import { enterLesson, hud, openAsStudent, skipPretest } from './helpers';

// Các chữ này đều có trong từ điển VI → EN hoặc khớp một mẫu dịch, nên không đánh dấu là bị đổi ngay
const NAME = 'Đạt';
const CONCLUSION = 'Trong thí nghiệm này: lực cản tăng khi tốc độ tăng.';
const NOTES = 'nhiệt độ, nồng độ, xúc tác';
const LESSON = { ...photogateSpeedPlugin, id: 'gv-e2e', source: 'wizard', title: 'Nồng độ', shortTitle: 'Nhiệt độ', objectives: ['Khối lượng'], result: { ...photogateSpeedPlugin.result, label: 'Gia tốc' } };

test('phiếu thí nghiệm ở chế độ English giữ nguyên chữ của học sinh và giáo viên', async ({ page }) => {
  test.setTimeout(150_000);
  await openAsStudent(page);
  await page.addInitScript((name) => {
    const p = JSON.parse(localStorage.getItem('atomix_user_profile') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('atomix_user_profile', JSON.stringify({ ...p, name }));
  }, NAME);
  // Ứng dụng đã tạo xong cơ sở dữ liệu → thêm bài của giáo viên rồi tải lại
  await expect(page.locator('[role="dialog"][aria-labelledby="mode-title"]')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(
    (plugin) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('khtn-lab-3d');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('customPlugins', 'readwrite');
          tx.objectStore('customPlugins').put({ id: plugin.id, plugin, source: plugin.source, updatedAt: 1 });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    LESSON
  );
  await page.reload();
  await enterLesson(page, 'Vật lí', LESSON.shortTitle);
  await skipPretest(page);

  await page.getByRole('button', { name: 'Công cụ', exact: true }).click();
  await page.getByRole('button', { name: 'Sổ tay' }).click();
  await page.getByPlaceholder(/Ghi chép hiện tượng/).fill(NOTES);
  await page.getByRole('button', { name: 'Đóng công cụ' }).click();
  await hud(page).getByRole('tab', { name: 'Kết quả' }).click();
  await page.locator('#conclusion').fill(CONCLUSION);

  await page.getByRole('button', { name: 'ENG', exact: true }).click();
  await expect(hud(page).getByRole('tab', { name: 'Result' })).toBeVisible();
  await expect(page.getByTestId('hud-lesson-title')).toHaveText(LESSON.shortTitle);
  await hud(page).getByText('Need help?').click();
  await hud(page).getByRole('button', { name: 'Print or save the report' }).click();

  const sheet = page.locator('#print-report');
  await expect(sheet.getByText('Student:')).toBeVisible();
  for (const text of [NAME, LESSON.title, LESSON.objectives[0], LESSON.result.label, CONCLUSION, NOTES]) await expect(sheet.getByText(text, { exact: true })).toBeVisible();
});
