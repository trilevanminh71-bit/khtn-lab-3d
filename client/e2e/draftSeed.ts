/**
 * e2e/draftSeed.ts — Dựng sẵn bản nháp bài chuẩn độ cho tài khoản thử, để kịch bản không phải đo lại từ đầu.
 */
import { expect, type Page } from '@playwright/test';

/**
 * Ghi thẳng vào bảng nháp của tài khoản thử. Mặc định: ba lần chuẩn độ đạt điểm cuối, đã viết kết quả và kết luận;
 * overshoot = mới làm tới bước đo, đang để sẵn 25 mL (đo là quá điểm cuối → hộp sự cố).
 */
export async function seedTitrationDraft(page: Page, overshoot = false): Promise<void> {
  await expect(page.locator('[role="dialog"][aria-labelledby="mode-title"]')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(
    (over) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('khtn-lab-3d');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const at = Date.now() - 600_000;
          const tx = open.result.transaction('accountDrafts', 'readwrite');
          tx.objectStore('accountDrafts').put({
            key: '10A1-HSTEST::hh10-chuan-do-permanganate',
            accountId: '10A1-HSTEST',
            pluginId: 'hh10-chuan-do-permanganate',
            pluginVersion: 2,
            params: { acid: 5, added: over ? 25 : 9.9 },
            trials: over ? [] : [1, 2, 3].map((index) => ({ index, params: { acid: 5, added: 9.9 }, values: { Vread: 9.9, endpoint: 1 }, at: at + index })),
            completedSteps: over ? ['s1', 's2', 's3'] : ['s1', 's2', 's3', 's4', 's5'],
            ppe: { goggles: true, gloves: true, labelCheck: true },
            notes: '',
            studentValue: over ? '' : '0,0990',
            conclusion: over ? '' : 'KMnO₄ là chất oxi hóa, Fe²⁺ là chất khử.',
            preAnswers: [1, 1, 1],
            postAnswers: [-1, -1, -1],
            startedAt: at,
            savedAt: Date.now()
          });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    overshoot
  );
}
