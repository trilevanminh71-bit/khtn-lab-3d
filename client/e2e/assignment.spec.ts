/**
 * e2e/assignment.spec.ts — Giao bài không cần máy chủ: giáo viên tạo link / mã QR, học sinh mở link (điền sẵn lớp,
 * đăng nhập, vào thẳng bài), nháp bài khác còn nguyên, hạn chỉ để nhắc, link lạ / hỏng, mất mạng, 360 px, bàn phím,
 * tiếng Anh.
 */
import { expect, test, type Page } from '@playwright/test';
import { answerPostQuiz, enterLesson, hud, openAsStudent, primary, rateSurvey, readTable, skipPretest, wearPpe } from './helpers';
import { seedTitrationDraft } from './draftSeed';

const TITRATION_ID = 'hh10-chuan-do-permanganate';
const TITRATION = 'Chuẩn độ Fe²⁺ bằng KMnO₄';
const NOTE = 'Đo đủ 3 lần, nhớ đeo kính.';
const PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };

/** Mốc giao (phút) mặc định của link thử: 10 phút trước, nên bài nộp trong lúc chạy test đều tính là nộp sau khi giao */
const ISSUED_MIN = Math.floor(Date.now() / 60_000) - 10;
const code = (over: Record<string, unknown> = {}): string =>
  Buffer.from(JSON.stringify({ v: 1, b: TITRATION_ID, l: '10A1', h: '2099-12-31', n: NOTE, t: ISSUED_MIN, ...over }), 'utf8').toString('base64url');
const link = (over: Record<string, unknown> = {}): string => `/#giao=${code(over)}`;

const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png`, fullPage: true });
};

/** Máy không có máy chủ, không hiện tour; có `profile` thì coi như đã đăng nhập sẵn */
async function prepare(page: Page, profile?: Record<string, unknown>): Promise<void> {
  await page.route('**/api/**', (route) => route.abort());
  await page.addInitScript((p) => {
    if (p) localStorage.setItem('atomix_user_profile', JSON.stringify(p));
    const s = JSON.parse(localStorage.getItem('khtn-lab-settings') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('khtn-lab-settings', JSON.stringify({ ...s, showOnboarding: false }));
  }, profile ?? null);
}
const student = (classCode = '10A1') => ({ role: 'student', name: 'Nguyễn Văn An', classCode, studentCode: 'HSTEST', autoCode: true, savedAt: 1 });

async function openTeacher(page: Page, tab = /Giao bài/): Promise<void> {
  await prepare(page, { role: 'teacher', name: 'Cô Lan', savedAt: 1 });
  await page.addInitScript(() => sessionStorage.setItem('atomix_pin_until', String(Date.now() + 20 * 60_000)));
  await page.goto('/giao-vien');
  await page.getByRole('navigation', { name: /Mục Cổng giáo viên|Teacher Portal/i }).getByRole('button', { name: tab }).click();
}

const strip = (page: Page) => page.getByRole('region', { name: 'Bài được giao' });
const pretest = (page: Page) => page.locator('[role="dialog"][aria-label^="Bước 1/5 · Kiểm tra đầu giờ"]');
const chooser = (page: Page) => page.locator('[role="dialog"][aria-labelledby="mode-title"]');

test.describe('Giáo viên giao bài', () => {
  test('tạo link và mã QR, sao chép, tải, in; đếm bài nộp của lớp kể từ lúc giao', async ({ page, context }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openTeacher(page);
    await page.getByLabel('Bài thí nghiệm').selectOption(TITRATION_ID);
    await page.getByLabel('Lớp', { exact: true }).fill('10a1');
    await page.getByLabel(/^Hạn nộp/).fill('2099-12-31');
    await page.getByLabel(/^Lời dặn/).fill(NOTE);
    await page.getByRole('button', { name: 'Tạo link giao bài' }).click();

    const box = page.getByRole('textbox', { name: 'Link giao bài' });
    await expect(box).toHaveValue(/#giao=/);
    const url = await box.inputValue();
    expect(new URL(url).pathname).toBe('/');
    const wire = JSON.parse(Buffer.from(url.split('#giao=')[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    expect(wire).toEqual({ v: 1, b: TITRATION_ID, l: '10A1', h: '2099-12-31', n: NOTE, t: expect.any(Number) });
    // Mốc giao trong link = phút vừa tạo link
    expect(Math.abs((wire.t as number) - Date.now() / 60_000)).toBeLessThan(3);
    await expect(page.getByRole('img', { name: 'Mã QR giao bài' })).toBeVisible();
    await expect(page.getByText(/localhost/).first()).toBeVisible();

    await page.getByRole('button', { name: 'Sao chép link' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Tải mã QR' }).click();
    expect((await download).suggestedFilename()).toBe(`giao-bai-10A1-${TITRATION_ID}.png`);
    await page.getByRole('button', { name: 'In mã QR' }).click();
    await expect(page.locator('iframe[aria-hidden="true"]')).toHaveCount(1);
    await shot(page, 'giao-bai-giao-vien');

    await expect(page.getByText('Đã nộp: 0 học sinh lớp 10A1')).toBeVisible();
    await expect(page.getByText(/đang có trên máy này/)).toBeVisible();
    // Bài nộp đến sau lúc giao (ví dụ quét QR) được đếm khi mở lại cổng
    await page.evaluate(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('khtn-lab-3d');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const tx = open.result.transaction('submissions', 'readwrite');
            tx.objectStore('submissions').add({ uid: 'u1', pluginId: id, studentName: 'Trần Bình', studentCode: 'HS1', classCode: '10A1', score: 80, preScore: 1, preMax: 3, postScore: 2, postMax: 3, resultValue: 0.1, trueValue: 0.1, relErrorPercent: 1, misconceptions: [], likert: [], durationSec: 300, createdAt: Date.now() + 1000, synced: true, source: 'qr' });
            tx.oncomplete = () => {
              open.result.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      TITRATION_ID
    );
    await page.reload();
    await page.getByRole('navigation', { name: 'Mục Cổng giáo viên' }).getByRole('button', { name: /Giao bài/ }).click();
    await expect(page.getByText('Đã nộp: 1 học sinh lớp 10A1')).toBeVisible();

    await page.getByRole('button', { name: /^Xóa bài đã giao/ }).click();
    await page.getByRole('alertdialog').or(page.getByRole('dialog', { name: /Xóa bài đã giao/ })).getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(page.getByText('Chưa giao bài nào trên máy này.')).toBeVisible();
  });

  test('làm được chỉ bằng bàn phím trên màn 360 px, lớp sai thì báo ngay', async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext(PHONE);
    const page = await context.newPage();
    await openTeacher(page);
    const lesson = page.getByLabel('Bài thí nghiệm');
    await lesson.focus();
    await lesson.selectOption(TITRATION_ID);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Lớp', { exact: true })).toBeFocused();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('abc');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'Lớp gồm số khối' })).toBeVisible();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('10A1');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Link và mã QR' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: 'Link giao bài' })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, 'giao-bai-giao-vien-360');
    await context.close();
  });
});

test('cổng giáo viên tiếng Anh: mục Giao bài không còn chữ Việt ngoài lời dặn', async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => localStorage.setItem('atomix_lang', 'en'));
  await openTeacher(page, /^Assign$/);
  await page.getByLabel('Experiment').selectOption(TITRATION_ID);
  await page.getByLabel('Class', { exact: true }).fill('10A1');
  await page.getByLabel(/^Due date/).fill('2020-01-05');
  await page.getByLabel(/^Teacher's note/).fill(NOTE);
  await page.getByRole('button', { name: 'Create assignment link' }).click();
  await expect(page.getByRole('img', { name: 'Assignment QR code' })).toBeVisible();
  await expect(page.getByText('Students of class 10A1 who submitted: 0')).toBeVisible();
  await expect(page.getByText('(past due)')).toBeVisible();
  await shot(page, 'giao-bai-giao-vien-en');
  const leftovers = await page.locator('main').evaluate((main, note) => {
    const text = [...main.querySelectorAll<HTMLElement>('h2, h3, p, label, button, a, li, span, option, optgroup')]
      .flatMap((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent ?? '').concat(el.getAttribute('aria-label') ?? '', el.getAttribute('label') ?? ''))
      .filter((t) => !t.includes(note) && /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(t));
    return [...new Set(text)];
  }, NOTE);
  expect(leftovers).toEqual([]);
});

test.describe('Học sinh mở link', () => {
  test('điện thoại: điền sẵn lớp, đăng nhập rồi vào thẳng bài, hiện hạn và lời dặn, vẫn kiểm tra đầu giờ', async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext(PHONE);
    const page = await context.newPage();
    await prepare(page);
    await page.goto(link());
    await expect(strip(page)).toContainText(TITRATION);
    await expect(strip(page)).toContainText('Hạn nộp: 31/12/2099');
    await expect(strip(page)).toContainText(NOTE);
    await expect(page.locator('#lg-class')).toHaveValue('10A1');
    expect(new URL(page.url()).hash).toBe('');
    await shot(page, 'giao-bai-sanh-360');

    await page.locator('#lg-name').fill('Lê Thị Hoa');
    await page.locator('#lg-name').press('Enter');
    await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
    await expect(pretest(page)).toHaveAttribute('aria-label', /Chuẩn độ/);
    await expect(chooser(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Vào đúng bài rồi thì thẻ gọn lại; lời dặn mở khi bấm
    await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
    await expect(strip(page)).toContainText(NOTE);
    await strip(page).getByRole('button', { name: 'Ẩn lời dặn' }).click();
    await expect(hud(page)).toContainText(TITRATION);
    // Bước an toàn vẫn giữ nguyên
    await expect(page.locator('[data-tour="ppe"]').getByRole('button', { name: 'Đeo kính', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, 'giao-bai-trong-lab-360');
    // Xoay ngang: thẻ không chiếm chỗ của bảng bài và thanh bảo hộ
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator('[data-tour="ppe"]').getByRole('button', { name: 'Đeo kính', exact: true })).toBeInViewport();
    await expect(hud(page)).toBeInViewport();
    expect((await strip(page).boundingBox())?.height ?? 999).toBeLessThanOrEqual(390 * 0.3 + 1);
    await shot(page, 'giao-bai-trong-lab-ngang');
    await strip(page).getByRole('button', { name: 'Đóng thông tin bài được giao' }).click();
    await expect(strip(page)).toHaveCount(0);
    await context.close();
  });

  test('đang đăng nhập và có nháp: mở đúng bài được giao, nháp bài khác còn nguyên, quá hạn vẫn làm được', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, student());
    await page.goto('/');
    await seedTitrationDraft(page);
    await page.goto(link({ b: 'vl10-gia-toc-roi-tu-do', h: '2020-01-05', n: '' }));
    await expect(strip(page)).toContainText('Đang làm với tên:');
    await expect(strip(page).getByText('Nguyễn Văn An')).toBeVisible();
    await strip(page).getByRole('button', { name: 'Đúng, vào bài' }).click({ timeout: 60_000 });
    await expect(strip(page)).toContainText('Quá hạn');
    await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Escape');
    const drafts = await readTable<{ pluginId: string; trials: unknown[] }>(page, 'accountDrafts');
    expect(drafts.find((d) => d.pluginId === TITRATION_ID)?.trials).toHaveLength(3);

    // Mở tiếp link của bài có nháp ngay trên tab đang chạy (không tải lại) → làm tiếp đúng nháp
    await page.evaluate((h) => { window.location.hash = h; }, `giao=${code()}`);
    await strip(page).getByRole('button', { name: 'Đúng, vào bài' }).click();
    await expect(hud(page)).toContainText(TITRATION);
    await expect(hud(page).getByRole('button', { name: 'Ghi kết quả của em' })).toBeVisible();
  });

  test('máy dùng chung: đăng xuất rồi bạn khác đăng nhập trên cùng tab vẫn tới thẳng bài được giao', async ({ page }) => {
    test.setTimeout(150_000);
    await prepare(page);
    await page.goto(link());
    const enterAs = async (name: string): Promise<void> => {
      await expect(strip(page)).toContainText('tới thẳng bài này');
      await page.locator('#lg-name').fill(name);
      await page.locator('#lg-name').press('Enter');
      await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
      await expect(pretest(page)).toHaveAttribute('aria-label', /Chuẩn độ/);
      await expect(chooser(page)).toHaveCount(0);
      await page.keyboard.press('Escape');
    };
    await enterAs('Lê Thị Hoa');
    await page.getByRole('button', { name: /^Tài khoản:/ }).click();
    await page.getByRole('menuitem', { name: 'Đăng xuất' }).click();
    await enterAs('Trần Văn Bình');
  });

  test('máy dùng chung: mở link khi còn đăng nhập tên bạn trước thì hỏi trước, chưa khôi phục nháp', async ({ browser }) => {
    test.setTimeout(150_000);
    const context = await browser.newContext(PHONE);
    const page = await context.newPage();
    await prepare(page, student());
    await page.goto('/');
    await seedTitrationDraft(page);
    await page.goto(link({ n: LONG_NOTE }));
    const yes = strip(page).getByRole('button', { name: 'Đúng, vào bài' });
    await expect(yes).toBeVisible({ timeout: 60_000 });
    await expect(strip(page)).toContainText('Đang làm với tên:');
    await expect(strip(page).getByText('Nguyễn Văn An')).toBeInViewport();
    await expect(yes).toBeInViewport();
    await expect(strip(page).getByRole('button', { name: 'Không phải em? Đổi tài khoản' })).toBeInViewport();
    await expect(chooser(page)).toHaveCount(0);
    await expect(pretest(page)).toHaveCount(0);
    await expect(hud(page).getByRole('button', { name: 'Ghi kết quả của em' })).toHaveCount(0);
    await shot(page, 'soat-sau-hoi-ten-360');

    await yes.click();
    await expect(hud(page).getByRole('button', { name: 'Ghi kết quả của em' })).toBeVisible();

    // Bạn khác mở link ở tab mới rồi bấm đổi tài khoản: ô họ tên để trống cho bạn ấy gõ
    const other = await context.newPage();
    await prepare(other, student());
    await other.goto(link());
    await strip(other).getByRole('button', { name: 'Không phải em? Đổi tài khoản' }).click({ timeout: 60_000 });
    await expect(other.locator('#lg-name')).toHaveValue('');
    await expect(other.locator('#lg-class')).toHaveValue('10A1');
    await context.close();
  });

  test('bấm đổi tài khoản rồi đóng sảnh mà không đăng nhập: lần ra sảnh sau thẻ lại hỏi đúng tên đang dùng', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, student());
    await page.goto(link());
    await strip(page).getByRole('button', { name: 'Không phải em? Đổi tài khoản' }).click({ timeout: 60_000 });
    await expect(page.locator('#lg-name')).toHaveValue('');
    // Chuyển tab Giáo viên rồi quay lại trong cùng lần ra sảnh: vẫn đang đổi tài khoản
    await page.getByRole('tab', { name: 'Giáo viên' }).click();
    await page.getByRole('tab', { name: 'Học sinh' }).click();
    await expect(page.locator('#lg-name')).toHaveValue('');
    await page.getByRole('button', { name: 'Quay lại Lab' }).click();
    await page.getByRole('button', { name: 'Ra sảnh / Đổi tài khoản' }).click();
    // Có bài được giao: ô họ tên để trống (máy dùng chung), em nhận đúng tên ở thẻ thì vào thẳng bài
    await expect(page.locator('#lg-name')).toHaveValue('');
    await expect(strip(page)).toContainText('Đang làm với tên:');
    await expect(strip(page).getByText('Nguyễn Văn An')).toBeVisible();
    await strip(page).getByRole('button', { name: 'Đúng, vào bài' }).click();
    await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
  });

  test('khác lớp: không tự mở bài, đổi tài khoản thì lớp được điền sẵn', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, student('10A2'));
    await page.goto(link());
    await expect(strip(page)).toContainText('Bài này giao cho lớp 10A1, em đang đăng nhập lớp 10A2.');
    await expect(chooser(page)).toHaveCount(0);
    await expect(pretest(page)).toHaveCount(0);
    // Vẫn mở bài: thẻ thu gọn nhưng còn nhắc là bài của lớp khác
    await strip(page).getByRole('button', { name: 'Mở bài này' }).click();
    await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Escape');
    await expect(strip(page)).toContainText('Khác lớp');
    await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
    await strip(page).getByRole('button', { name: 'Đổi tài khoản' }).click();
    await expect(page.locator('#lg-class')).toHaveValue('10A1');
    // Không điền tên đang dùng: bấm "Vào" luôn thì không được thành tài khoản mới ở lớp khác
    await expect(page.locator('#lg-name')).toHaveValue('');
  });

  test('máy dùng chung: bạn trùng mã học sinh ở lớp khác không bị thấy là đã nộp', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, student('10A2'));
    await page.goto(link());
    await expect(strip(page)).toContainText('em đang đăng nhập lớp 10A2', { timeout: 60_000 });
    // Bạn 10A1 cùng mã HSTEST đã nộp bài này trên cùng máy, sau lúc giao
    await page.evaluate(
      (id) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('khtn-lab-3d');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const tx = open.result.transaction('submissions', 'readwrite');
            tx.objectStore('submissions').add({ uid: 'ban-10a1', pluginId: id, studentName: 'Trần Bình', studentCode: 'HSTEST', classCode: '10A1', score: 80, preScore: 1, preMax: 3, postScore: 2, postMax: 3, resultValue: 0.1, trueValue: 0.1, relErrorPercent: 1, misconceptions: [], likert: [], durationSec: 300, createdAt: Date.now(), synced: true, source: 'local' });
            tx.oncomplete = () => {
              open.result.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      TITRATION_ID
    );
    await page.reload();
    await strip(page).getByRole('button', { name: 'Mở bài này' }).click({ timeout: 60_000 });
    await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
    await page.keyboard.press('Escape');
    await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
    await expect(strip(page)).toContainText(NOTE);
    await expect(strip(page)).not.toContainText(/Đã nộp|Em đã nộp bài này/);
  });

  test('máy không có bài được giao: báo dễ hiểu và cho chọn bài khác', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, student());
    await page.goto(link({ b: 'tu-tao-bai-cua-thay' }));
    await expect(strip(page)).toContainText('Máy này không có bài được giao', { timeout: 60_000 });
    await strip(page).getByRole('button', { name: 'Chọn bài khác' }).click();
    await expect(page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' })).toBeVisible();
  });

  test('link hỏng: báo ở sảnh, đăng nhập bình thường', async ({ page }) => {
    await prepare(page);
    await page.goto('/#giao=khong-phai-link');
    await expect(strip(page)).toContainText('Link giao bài bị lỗi hoặc không đầy đủ.');
    await expect(page.locator('#lg-class')).toHaveValue('');
  });

  test('lời dặn có thẻ HTML chỉ hiện thành chữ', async ({ page }) => {
    await prepare(page);
    await page.goto(link({ n: '<img src=x onerror="window.__xss=1">' }));
    await expect(strip(page)).toContainText('<img src=x onerror=');
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test('tiếng Anh: chữ của ứng dụng được dịch, lời dặn giữ nguyên', async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page);
    await page.addInitScript(() => localStorage.setItem('atomix_lang', 'en'));
    await page.goto(link({ h: '2020-01-05' }));
    const card = page.getByRole('region', { name: 'Assigned lesson' });
    await expect(card).toContainText('Due date: 05/01/2020', { timeout: 30_000 });
    await expect(card).toContainText('It is past the due date, but you can still do and submit it.');
    await expect(card).toContainText(NOTE);
    await expect(card).not.toContainText('Lời dặn');
  });

  test('app đã cài: mất mạng vẫn mở được link', async ({ page, context }) => {
    test.setTimeout(150_000);
    await prepare(page);
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await expect.poll(() => page.evaluate(async () => !!(await caches.match('index.html', { ignoreSearch: true }))), { timeout: 60_000 }).toBe(true);
    await page.reload();
    await context.setOffline(true);
    await page.goto(link());
    await expect(strip(page)).toContainText(TITRATION);
    await expect(page.locator('#lg-class')).toHaveValue('10A1');
  });
});

/** Lời dặn dài nhất giáo viên gõ được (200 kí tự) */
const LONG_NOTE = 'Đo đủ ba lần, ghi số liệu cẩn thận, nhớ đeo kính và găng tay trong suốt buổi. '.repeat(3).slice(0, 199) + '.';

// 660 px: điện thoại còn thanh địa chỉ của trình duyệt; 740 px: toàn màn hình
for (const height of [660, 740]) {
  test.describe(`Thẻ bài được giao trên điện thoại 360 × ${height}`, () => {
    test.use({ viewport: { width: 360, height }, isMobile: true, hasTouch: true });

    test('vào đúng bài thì thẻ gọn một dòng, nút chính nằm trong màn; lời dặn mở khi bấm', async ({ page }) => {
      test.setTimeout(150_000);
      await prepare(page);
      await page.goto(link({ h: '2020-01-05', n: LONG_NOTE }));
      await page.locator('#lg-name').fill('Lê Thị Hoa');
      await page.locator('#lg-name').press('Enter');
      await skipPretest(page);
      await wearPpe(page);
      const button = primary(page);
      await expect(button).toHaveText(/Làm bước này/);
      await expect(strip(page)).toContainText('Quá hạn');
      await expect(strip(page)).not.toContainText(LONG_NOTE);
      expect((await strip(page).boundingBox())?.height ?? 999).toBeLessThanOrEqual(56);
      const box = (await button.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      await shot(page, `soat-sau-the-gon-360x${height}`);

      await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
      await expect(strip(page)).toContainText(LONG_NOTE);
      await expect(strip(page)).toContainText('Đã quá hạn, em vẫn làm và nộp được.');
      await shot(page, `soat-sau-the-mo-360x${height}`);
      await strip(page).getByRole('button', { name: 'Ẩn lời dặn' }).click();
      await expect(strip(page)).not.toContainText(LONG_NOTE);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}

test('đổi phần # ngay trên tab đang làm bài: không bị coi là nút lùi', async ({ page }) => {
  test.setTimeout(150_000);
  await openAsStudent(page);
  await enterLesson(page, 'Hóa học', TITRATION);
  await skipPretest(page);
  const ask = page.getByRole('dialog', { name: 'Ra sảnh?' });
  const setHash = (hash: string): Promise<void> => page.evaluate((h) => { window.location.hash = h; }, hash);

  // Hộp đang mở không bị đóng, cũng không có câu hỏi nào đè lên
  await page.locator('header[data-tour="navbar"]').getByRole('button', { name: 'Trợ giúp', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'Trung tâm hướng dẫn' });
  await expect(help).toBeVisible();
  await setHash('muc-khong-lien-quan');
  await page.waitForTimeout(500);
  await expect(help).toBeVisible();
  await expect(ask).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);

  // Dán link giao bài khác, rồi link kịch bản hỏng
  await setHash(`giao=${code({ b: 'vl10-gia-toc-roi-tu-do' })}`);
  await expect(strip(page)).toBeVisible();
  await page.waitForTimeout(500);
  await expect(ask).toHaveCount(0);
  await page.keyboard.press('Escape');
  await setHash('sb=hong');
  await page.waitForTimeout(500);
  await expect(ask).toHaveCount(0);

  // Nút lùi thật vẫn hỏi như cũ
  await page.locator('header[data-tour="navbar"]').click({ position: { x: 5, y: 5 } });
  await page.goBack();
  await expect(ask).toBeVisible();
});

test('nộp xong thẻ ghi "Đã nộp", tải lại và mở lại bài vẫn thấy; link hỏng mở sau không làm mất bài đang chờ', async ({ page }) => {
  test.setTimeout(150_000);
  await openAsStudent(page);
  await seedTitrationDraft(page);
  await enterLesson(page, 'Hóa học', TITRATION);
  await page.evaluate((h) => { window.location.hash = h; }, `giao=${code()}`);
  await expect(strip(page)).toBeVisible();
  await expect(strip(page)).not.toContainText('Đã nộp');

  await page.evaluate(() => { window.location.hash = 'giao=hong'; });
  await expect(strip(page)).toContainText('Link mới lỗi');
  await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
  await expect(strip(page)).toContainText('Link vừa mở bị lỗi');
  await expect(strip(page)).toContainText(NOTE);
  await strip(page).getByRole('button', { name: 'Ẩn lời dặn' }).click();

  await hud(page).getByRole('button', { name: 'Ghi kết quả của em' }).click();
  await hud(page).locator('[data-guide~="report"]').click();
  await answerPostQuiz(page);
  await rateSurvey(page, 4);
  const sheet = page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
  await sheet.getByRole('button', { name: 'Xác nhận nộp bài' }).click();
  await expect(sheet.getByTestId('result-card')).toBeVisible();
  await expect(strip(page)).toContainText('Đã nộp');

  await page.reload();
  await expect(strip(page)).toContainText('Đã nộp', { timeout: 60_000 });
  // Bài đã nộp: mở lại là bàn mới, thẻ vẫn nhắc là đã nộp rồi
  await page.keyboard.press('Escape');
  await expect(chooser(page)).toHaveCount(0);
  await strip(page).getByRole('button', { name: 'Mở bài này' }).click();
  await expect(pretest(page)).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press('Escape');
  await expect(strip(page)).toContainText('Đã nộp');
  await strip(page).getByRole('button', { name: 'Xem lời dặn' }).click();
  await expect(strip(page)).toContainText(/Em đã nộp bài này ngày \d\d\/\d\d/);

  // Giao lại bài này với mốc giao SAU bài đã nộp: bài nộp cũ không tính, hạn nộp vẫn hiện
  const setHash = (hash: string): Promise<void> => page.evaluate((h) => { window.location.hash = h; }, hash);
  await setHash(`giao=${code({ t: Math.floor(Date.now() / 60_000) + 5 })}`);
  await expect(strip(page)).toContainText('Hạn 31/12');
  await expect(strip(page)).not.toContainText('Đã nộp');
  // Link không ghi mốc giao: không khẳng định đã nộp, hạn vẫn hiện
  await setHash(`giao=${code({ t: undefined, n: 'Link cũ không có mốc giao' })}`);
  await expect(strip(page)).toContainText('Hạn 31/12');
  await expect(strip(page)).not.toContainText('Đã nộp');
  // Mốc giao lạ: bị coi là link hỏng, vẫn giữ bài đang chờ
  await setHash(`giao=${code({ t: 'hom-qua' })}`);
  await expect(strip(page)).toContainText('Link mới lỗi');
  await setHash(`giao=${code({ t: 1e15 })}`);
  await expect(strip(page)).toContainText('Link mới lỗi');
  // Giao lại với mốc giao trước bài đã nộp: thẻ đọc lại được bài đã nộp
  await setHash(`giao=${code({ t: ISSUED_MIN - 1 })}`);
  await expect(strip(page)).toContainText('Đã nộp');
});
