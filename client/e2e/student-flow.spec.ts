/**
 * e2e/student-flow.spec.ts — Luồng học sinh trọn vẹn trên bản build: chuẩn độ trên điện thoại từ đeo bảo hộ tới nộp bài,
 * làm lại bài đã nộp (hai lượt = hai bài, đều nằm trong hàng đợi gửi), bật KHKT khi form nhập tay đang hiện,
 * và Tủ dụng cụ đang đóng không giữ nút bấm được bằng bàn phím.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerPostQuiz, enterLesson, hud, openAsStudent, pickLesson, primary, rateSurvey, readTable, skipPretest, wearPpe } from './helpers';

const SUBJECT = 'Hóa học';
const TITRATION = 'Chuẩn độ Fe²⁺ bằng KMnO₄';
const CONCLUSION = 'KMnO₄ là chất oxi hóa, Fe²⁺ là chất khử; tại điểm cuối dung dịch hồng nhạt bền, từ đó tính được nồng độ.';
const PRE = '[role="dialog"][aria-label^="Bước 1/5 · Kiểm tra đầu giờ"]';
/** Dấu trừ trong nhãn dùng chung cho mọi lần đọc số: "Số đọc burette = 9,85 mL" */
const reading = async (page: Page): Promise<string> => (/burette = ([\d,.]+) mL/.exec(await hud(page).innerText()) ?? ['', ''])[1];

/** Bốn thao tác đầu của bài chuẩn độ, tới lần đo đầu tiên (0 mL → chưa ghi được) */
async function firstMeasure(page: Page): Promise<void> {
  await primary(page).click(); // chạm chai acid
  await expect(primary(page)).toContainText('Làm bước này');
  await primary(page).click(); // đặt bình nón
  await expect(primary(page)).toContainText('Chỉnh xong');
  await primary(page).click(); // lượng acid
  await expect(primary(page)).toHaveText(/Đo$/);
  await primary(page).click();
}

/** Chờ hoạt cảnh đo xong: có số đo và nút chính bấm được */
async function settled(page: Page): Promise<void> {
  await expect(hud(page).getByText(/Số đo vừa có/)).toBeVisible({ timeout: 40_000 });
}

async function inViewport(page: Page, items: Locator): Promise<void> {
  const width = page.viewportSize()!.width;
  for (const el of await items.all()) {
    const box = (await el.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
  }
}

/** Nhập kết quả tính từ thể tích, viết kết luận, mở phiếu */
async function writeResult(page: Page, volume: string): Promise<void> {
  await page.locator('#student-value').fill(((5 * 0.02 * Number(volume.replace(',', '.'))) / 10).toFixed(4).replace('.', ','));
  await page.locator('#conclusion').fill(CONCLUSION);
  await hud(page).locator('[data-guide~="report"]').click();
  await answerPostQuiz(page);
}

interface Row {
  uid: string;
  synced?: boolean;
  likert?: number[];
  sheet?: { conclusion: string };
}

type IdbAdd = typeof IDBObjectStore.prototype.add;
/** Bộ nhớ trình duyệt đầy: mọi lần ghi bài nộp đều lỗi, các bảng khác vẫn ghi được */
async function breakStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { idbAdd?: IdbAdd };
    const add = (w.idbAdd ??= IDBObjectStore.prototype.add);
    IDBObjectStore.prototype.add = function (this: IDBObjectStore, ...a) {
      if (this.name === 'submissions') throw new DOMException('đầy', 'QuotaExceededError');
      return add.apply(this, a);
    };
  });
}

async function fixStorage(page: Page): Promise<void> {
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = (window as unknown as { idbAdd: IdbAdd }).idbAdd;
  });
}

/** Nháp còn nguyên và còn đó cả sau một chu kì tự lưu 5 giây */
async function expectDraft(page: Page): Promise<void> {
  await page.waitForTimeout(6000);
  const drafts = await readTable<{ trials: unknown[]; conclusion: string }>(page, 'accountDrafts');
  expect(drafts).toHaveLength(1);
  expect(drafts[0].trials.length).toBeGreaterThanOrEqual(3);
  expect(drafts[0].conclusion).toBe(CONCLUSION);
}

/** Bài mở lại từ nháp có thể không hỏi lại bài đầu giờ */
async function skipPretestIfShown(page: Page): Promise<void> {
  if (await page.locator(PRE).waitFor({ timeout: 8000 }).then(() => true, () => false)) await skipPretest(page);
}

test.describe('Điện thoại 390 × 844', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('chuẩn độ Fe²⁺ từ đầu tới lúc nộp chỉ bằng chạm', async ({ page }) => {
    test.setTimeout(300_000);
    await openAsStudent(page);
    await enterLesson(page, SUBJECT, TITRATION);
    await skipPretest(page);
    // Q15: cả ba nút bảo hộ (và nút giải thích) nằm trọn trong màn hình
    await inViewport(page, page.locator('[data-tour="ppe"] button'));
    await wearPpe(page);
    await inViewport(page, page.locator('[data-tour="ppe"] button'));
    // Q5: thanh điều khiển không bị cắt, cả trước lần đo đầu lẫn khi có thêm nút "Xem lại"
    const bar = page.getByRole('toolbar', { name: 'Điều khiển mô phỏng' });
    const overflow = (): Promise<number> => bar.evaluate((e) => e.scrollWidth - e.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await firstMeasure(page);
    await settled(page);
    await expect(bar.getByRole('button', { name: 'Xem lại' })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);

    // Q1, Q2: từ lần đo hỏng, mở thanh trượt thấy ngay, chỉnh tới khi đạt điểm cuối
    const slider = page.locator('#param-added');
    const plus = page.getByRole('button', { name: /^Tăng một nấc: Thể tích KMnO₄/ });
    const minus = page.getByRole('button', { name: /^Giảm một nấc: Thể tích KMnO₄/ });
    let lo = 0;
    let hi = 25;
    let v = 0;
    for (let i = 0; i < 14; i++) {
      await settled(page);
      const text = await hud(page).innerText();
      if (/Ghi vào bảng/.test(text)) break;
      if (/Chưa tới điểm cuối/.test(text)) lo = v;
      else hi = v;
      // Câu chỉ cách sửa đứng trên nút chính, học sinh thấy ngay không phải cuộn; màu ghi bằng chữ, không ghi 0/1
      const why = hud(page).getByRole('alert');
      await expect(why).toBeInViewport({ ratio: 1 });
      expect((await why.boundingBox())!.y).toBeLessThan((await primary(page).boundingBox())!.y);
      await expect(hud(page).getByText(/Màu dung dịch = (Chưa hồng|Quá đậm)/)).toBeVisible();
      // Số đo bị từ chối: nút chính tự đổi thành việc cần làm và đưa tới đúng thanh trượt
      await expect(primary(page)).toContainText('Chỉnh thể tích KMnO₄');
      await primary(page).click();
      await expect(slider).toBeInViewport({ ratio: 1 });
      const next = Math.round((lo + hi) * 10) / 20;
      await slider.fill(next.toFixed(2));
      // Nấc 0,05 mL chỉnh bằng nút − / + (ngón tay không kéo chính xác được)
      await expect(plus).toBeInViewport();
      await plus.click();
      await minus.click();
      await expect(slider).toHaveValue(String(next));
      if (i === 0) await expect(page.getByTestId('hud-lesson-title')).toHaveText(TITRATION);
      await hud(page).getByRole('region', { name: 'Thông số' }).getByRole('button', { name: 'Đo lại', exact: true }).click();
      // Số đọc có sai số ngẫu nhiên, lệch thể tích thật tối đa một vạch 0,05 mL
      await expect.poll(async () => Math.abs(Number((await reading(page)).replace(',', '.')) - next)).toBeLessThan(0.055);
      v = next;
    }
    const volume = await reading(page);
    for (let i = 1; i <= 3; i++) {
      await settled(page);
      await primary(page).click();
      if (i < 3) await primary(page).click();
    }
    await expect(primary(page)).toContainText('Đủ số lần đo');
    await primary(page).click();
    await primary(page).click();
    await expect(page.locator('#student-value')).toBeVisible();
    // Q8: đếm kí tự ngay khi viết
    await page.locator('#conclusion').fill('Quá ngắn');
    await expect(page.getByTestId('conclusion-count')).toContainText('8/40');
    await expect(page.locator('#conclusion-help')).toContainText('chất oxi hóa, chất khử, điểm cuối, nồng độ');
    await writeResult(page, volume);

    const sheet = page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
    const banner = sheet.getByTestId('submit-banner');
    const confirm = sheet.getByRole('button', { name: 'Xác nhận nộp bài' });
    // Q7: nói rõ chưa nộp, đưa tới đúng câu khảo sát còn thiếu; khảo sát vẫn bắt buộc
    await expect(banner).toContainText('CHƯA nộp bài');
    await expect(confirm).toBeDisabled();
    await banner.getByRole('button', { name: 'Tới câu chưa chấm' }).click();
    await expect(sheet.getByRole('radiogroup').first()).toBeInViewport();
    await expect(sheet.getByRole('radiogroup').first().getByRole('radio', { name: '1 sao' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(sheet.getByRole('radiogroup').first().getByRole('radio', { name: '5 sao' })).toBeChecked();
    await rateSurvey(page, 4);
    await sheet.getByRole('textbox', { name: /Góp ý thêm/ }).fill('Rất hay');
    // Q13: tên trục tung không đè lên số vạch chia
    const overlap = await sheet.locator('svg[role="group"]').first().evaluate((svg) => {
      const texts = [...svg.querySelectorAll('text')];
      const title = texts.find((t) => t.getAttribute('transform')?.startsWith('rotate'))!.getBoundingClientRect();
      return texts.filter((t) => t.getAttribute('text-anchor') === 'end' && !t.getAttribute('transform')).some((t) => t.getBoundingClientRect().left < title.right);
    });
    expect(overlap).toBe(false);

    // Bộ nhớ trình duyệt lỗi: không được coi là đã nộp, nháp còn nguyên, báo lỗi phải nằm trong màn hình
    await breakStorage(page);
    await confirm.click();
    await expect(banner).toContainText('Chưa lưu được bài trên máy này');
    await expect(banner).toBeInViewport({ ratio: 1 });
    await expect(sheet.getByAltText('Mã QR nộp bài')).toBeVisible();
    await expect(sheet.getByText(/Đáp án đúng cho bộ số của em/)).toHaveCount(0);
    expect(await readTable(page, 'submissions')).toHaveLength(0);
    await expectDraft(page);
    // Thử lại vẫn lỗi: được báo ngay, chưa khép lượt làm
    await banner.getByRole('button', { name: 'Thử lưu lại' }).click();
    await expect(page.getByText('Vẫn chưa lưu được trên máy này.', { exact: false })).toBeVisible();
    await sheet.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(hud(page).getByRole('button', { name: 'Xem phiếu báo cáo' })).toHaveCount(0);
    await expect(hud(page).getByRole('button', { name: 'Làm lại bài này' })).toHaveCount(0);

    // Tải lại trang: mở tiếp đúng bài làm dở, sửa được và nộp lại
    await page.reload();
    await enterLesson(page, SUBJECT, TITRATION);
    await skipPretestIfShown(page);
    await page.getByRole('button', { name: 'Mở đầy đủ bảng bài học' }).click();
    await hud(page).getByRole('tab', { name: 'Kết quả' }).click();
    await expect(page.locator('#conclusion')).toHaveValue(CONCLUSION);
    await hud(page).locator('[data-guide~="report"]').click();
    await answerPostQuiz(page);
    await rateSurvey(page, 4);
    await sheet.getByRole('textbox', { name: /Góp ý thêm/ }).fill('Rất hay');
    await breakStorage(page);
    await confirm.click();
    await expect(banner).toContainText('Chưa lưu được bài trên máy này');

    // Sửa kết luận sau khi lưu hỏng: phiếu phải lấy bản mới, vẫn giữ số sao và góp ý
    await sheet.getByRole('button', { name: 'Đóng', exact: true }).click();
    await page.locator('#conclusion').fill(`${CONCLUSION} Đã sửa.`);
    await hud(page).locator('[data-guide~="report"]').click();
    await expect(banner).toContainText('CHƯA nộp bài');
    await expect(sheet.getByRole('radio', { name: '4 sao', checked: true })).toHaveCount(5);
    await confirm.click();
    await expect(banner).toContainText('Chưa lưu được bài trên máy này');

    // Bộ nhớ hết lỗi: một lần bấm là lưu được, lúc đó mới khép lượt làm và xóa nháp
    await fixStorage(page);
    await banner.getByRole('button', { name: 'Thử lưu lại' }).click();
    await expect(banner).toContainText('Đã nộp bài');
    const stored = await readTable<Row>(page, 'submissions');
    expect(stored).toHaveLength(1);
    expect(stored[0].sheet?.conclusion).toContain('Đã sửa.');
    await expect.poll(async () => (await readTable(page, 'accountDrafts')).length).toBe(0);
    expect(await readTable(page, 'syncQueue')).toHaveLength(1);

    // Q6: mở lại phiếu vẫn thấy đã nộp và đúng số sao, góp ý
    await sheet.getByRole('button', { name: 'Đóng', exact: true }).click();
    await hud(page).getByRole('button', { name: 'Xem phiếu báo cáo' }).first().click();
    await expect(banner).toContainText('Đã nộp bài');
    await expect(sheet.getByRole('radio', { name: '4 sao', checked: true })).toHaveCount(5);
    await expect(sheet.getByRole('textbox', { name: /Góp ý thêm/ })).toHaveValue('Rất hay');
  });

  test('Tủ dụng cụ đang đóng: không còn nút nào nhận được tiêu điểm bàn phím', async ({ page }) => {
    await openAsStudent(page);
    const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
    await expect(chooser).toBeVisible({ timeout: 30_000 });
    await chooser.getByRole('button', { name: /tự do/i }).first().click();
    const open = page.getByRole('button', { name: 'Mở Tủ dụng cụ' });
    const sheet = page.locator('aside[aria-label="Tủ dụng cụ thí nghiệm tự do"]');
    await expect(open).toHaveAttribute('aria-expanded', 'false');
    const focusable = (): Promise<boolean> =>
      sheet.evaluate((el) =>
        [...el.querySelectorAll<HTMLElement>('button, input, select, a[href]')].some((b) => {
          b.focus();
          return document.activeElement === b;
        })
      );
    expect(await focusable()).toBe(false);
    await open.click();
    await expect.poll(focusable).toBe(true);
  });
});

test('làm lại bài đã nộp (chọn lại trong danh sách, nút "Làm lại bài này", rồi tải lại trang) → mỗi lượt một bài nộp, đều nằm trong hàng đợi', async ({ page }) => {
  test.setTimeout(540_000);
  await openAsStudent(page);
  await enterLesson(page, SUBJECT, TITRATION);
  let volume = '';
  const attempt = async (): Promise<void> => {
    // Bỏ qua bài đầu giờ = bước đã bỏ qua được lưu lại theo lượt làm
    await skipPretestIfShown(page);
    await wearPpe(page);
    await firstMeasure(page);
    await settled(page);
    let lo = 0;
    let hi = 25;
    // Lượt sau cùng học sinh thì cùng nồng độ ẩn → dùng lại thể tích đã tìm được
    for (let i = 0; i < 14 && !/Ghi vào bảng/.test(await hud(page).innerText()); i++) {
      const next = volume ? Number(volume.replace(',', '.')) : Math.round((lo + hi) * 10) / 20;
      await page.getByRole('button', { name: /^Bỏ lần này/ }).click();
      await page.locator('#param-added').fill(next.toFixed(2));
      await primary(page).click();
      await settled(page);
      if (/Chưa tới điểm cuối/.test(await hud(page).innerText())) lo = next;
      else hi = next;
    }
    volume = await reading(page);
    for (let i = 1; i <= 3; i++) {
      await settled(page);
      await primary(page).click();
      if (i < 3) await primary(page).click();
    }
    await expect(primary(page)).toContainText('Đủ số lần đo');
    await hud(page).getByRole('tab', { name: 'Kết quả' }).click();
    await writeResult(page, volume);
    const sheet = page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
    await sheet.getByRole('button', { name: 'Tới câu chưa chấm' }).click();
    await expect(sheet.getByRole('radiogroup').first()).toBeInViewport();
    await rateSurvey(page);
    await sheet.getByRole('button', { name: 'Xác nhận nộp bài' }).click();
    await expect(sheet.getByAltText('Mã QR nộp bài')).toBeVisible();
    await sheet.getByRole('button', { name: 'Đóng', exact: true }).click();
  };
  const expectStored = async (n: number): Promise<void> => {
    await expect.poll(async () => (await readTable<Row>(page, 'submissions')).length).toBe(n);
    const uids = (await readTable<Row>(page, 'submissions')).map((r) => r.uid).sort();
    expect(new Set(uids).size).toBe(n);
    expect((await readTable<Row>(page, 'syncQueue')).map((r) => r.uid).sort()).toEqual(uids);
  };

  await attempt();
  await expectStored(1);

  // Chọn lại đúng bài vừa nộp trong danh sách: hỏi có làm lại không, bấm Hủy thì bài vẫn ở trạng thái đã nộp
  await hud(page).getByRole('button', { name: /^Đổi bài/ }).click();
  const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
  await picker.getByText(TITRATION, { exact: true }).last().click();
  const redo = page.getByRole('dialog', { name: 'Làm lại bài này?' });
  await expect(redo).toBeVisible();
  await redo.getByRole('button', { name: 'Hủy' }).click();
  await expect(redo).toHaveCount(0);
  await expect(picker).toBeVisible();
  await expectStored(1);
  // Lần này đồng ý ngay trong danh sách: danh sách đóng lại, bảng số liệu trống, làm và nộp thành bài thứ hai
  await picker.getByText(TITRATION, { exact: true }).last().click();
  await redo.getByRole('button', { name: 'Làm lượt mới' }).click();
  await expect(redo).toHaveCount(0);
  await expect(picker).toHaveCount(0);
  await expect(hud(page).getByRole('button', { name: 'Làm lại bài này' })).toHaveCount(0);
  await attempt();
  await expectStored(2);

  await hud(page).getByRole('button', { name: 'Làm lại bài này' }).click();
  await page.getByRole('dialog', { name: 'Làm lại bài này?' }).getByRole('button', { name: 'Làm lượt mới' }).click();
  await attempt();
  await expectStored(3);

  await page.reload();
  await enterLesson(page, SUBJECT, TITRATION);
  await attempt();
  await expectStored(4);
});

test('bật rồi tắt KHKT khi bảng số liệu đang mở: form nhập tay hiện / ẩn, giao diện không sập', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openAsStudent(page);
  await enterLesson(page, 'Vật lí', 'Bài 6 – Thực hành: Đo tốc độ');
  await skipPretest(page);
  await hud(page).getByRole('tab', { name: /Bảng số liệu/ }).click();
  const add = hud(page).getByRole('button', { name: 'Thêm hàng' });
  await expect(add).toHaveCount(0);
  const toggle = async (name: string): Promise<void> => {
    await page.getByRole('button', { name: /menu/i }).first().click();
    await page.getByRole('menuitem', { name }).click();
  };
  await toggle('Chế độ KHKT');
  await page.getByRole('dialog').locator('input').first().fill('2026');
  await page.keyboard.press('Enter');
  await expect(add).toBeVisible();
  await add.click();
  await expect(hud(page).getByRole('button', { name: 'Lưu hàng' })).toBeVisible();
  // Đổi sang bài không cho nhập tay (chuẩn độ) rồi tắt KHKT
  await hud(page).getByRole('button', { name: /^Đổi bài/ }).click();
  await pickLesson(page, SUBJECT, TITRATION);
  await skipPretest(page);
  await hud(page).getByRole('tab', { name: /Bảng số liệu/ }).click();
  await expect(add).toHaveCount(0);
  await toggle('Tắt chế độ KHKT');
  await expect(hud(page)).toBeVisible();
  expect(errors).toEqual([]);
});
