/**
 * e2e/student-shell.spec.ts — Khung học sinh trên bản build: thẻ kết quả sau khi nộp, thông báo và thanh trên cùng ở
 * màn hẹp, bàn phím ở hộp "Chọn cách làm", làm tiếp bài dở, hướng dẫn lần đầu và nút lùi của trình duyệt.
 * Bài chuẩn độ được dựng sẵn bằng một bản nháp đủ số liệu để không phải đo lại từ đầu ở mỗi kịch bản.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seedTitrationDraft } from './draftSeed';
import { answerPostQuiz, enterLesson, hud, openAsStudent, primary, rateSurvey, readTable, skipPretest, wearPpe } from './helpers';

const SUBJECT = 'Hóa học';
const TITRATION = 'Chuẩn độ Fe²⁺ bằng KMnO₄';
/** Chụp ảnh đối chiếu khi đặt biến SHOT_DIR; bình thường không làm gì */
const shot = async (page: Page, name: string): Promise<void> => {
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}.png` });
};

const PHONE = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true };

/** Mở bài dựng sẵn rồi đi tới phiếu báo cáo, đã chấm đủ khảo sát */
async function openFilledReport(page: Page): Promise<Locator> {
  await openAsStudent(page);
  await seedTitrationDraft(page);
  await enterLesson(page, SUBJECT, TITRATION);
  await hud(page).getByRole('button', { name: 'Ghi kết quả của em' }).click();
  await hud(page).locator('[data-guide~="report"]').click();
  await answerPostQuiz(page);
  await rateSurvey(page, 4);
  return page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
}

test.describe('Nộp bài trên điện thoại 360 × 740', () => {
  test.use(PHONE);

  test('thấy ngay thẻ kết quả ở chỗ đang nhìn và đi tiếp được sang bài sau', async ({ page }) => {
    const sheet = await openFilledReport(page);
    await sheet.getByRole('button', { name: 'Xác nhận nộp bài' }).click();
    const card = sheet.getByTestId('result-card');
    await expect(card).toBeInViewport({ ratio: 1 });
    await expect(card).toContainText('/100');
    await expect(card).toContainText('Em làm tốt');
    await expect(card).toContainText('Nên sửa');
    await shot(page, 'sau-4-the-ket-qua-360');
    // Phiếu in giữ nguyên: thẻ kết quả nằm ngoài vùng được in
    await expect(page.locator('#print-report [data-testid="result-card"]')).toHaveCount(0);
    const next = card.getByRole('button', { name: /Bài tiếp theo/ });
    await expect(next).toBeInViewport({ ratio: 1 });
    await next.click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /Kiểm tra đầu giờ/ })).toBeVisible({ timeout: 40_000 });
    await expect(page.getByRole('dialog', { name: /Kiểm tra đầu giờ/ })).not.toContainText(TITRATION);
  });
});

test.describe('Thông báo nổi trên điện thoại 360 × 740', () => {
  test.use(PHONE);

  test('đang có hộp sự cố thì không chồng thêm thông báo', async ({ page }) => {
    test.setTimeout(120_000);
    await openAsStudent(page);
    await seedTitrationDraft(page, true);
    await enterLesson(page, SUBJECT, TITRATION);
    await primary(page).click();
    const incident = page.locator('section[data-tour="canvas"] [role="alert"]').first();
    await expect(incident).toBeVisible({ timeout: 40_000 });
    // Đếm ngay (không chờ thử lại): thông báo tự tắt sau vài giây nên chờ lâu là luôn "đạt"
    expect(await page.locator('[data-toast-region] > *').count()).toBe(0);
    await shot(page, 'sau-3-su-co-khong-bi-che-360');
  });

  test('làm xong một bước: thanh hướng dẫn báo, không thêm thông báo "Xong: …"', async ({ page }) => {
    test.setTimeout(120_000);
    await openAsStudent(page);
    await enterLesson(page, SUBJECT, TITRATION);
    await skipPretest(page);
    await wearPpe(page);
    const toasts = page.locator('[data-toast-region] > *');
    await primary(page).click();
    await page.waitForTimeout(250);
    expect(await toasts.filter({ hasText: 'Xong:' }).count()).toBe(0);
    expect(await toasts.count()).toBeLessThanOrEqual(1);
  });
});

/** Các cặp điều khiển trên thanh trên cùng đang đè lên nhau hoặc tràn ra ngoài màn hình */
async function headerClashes(page: Page): Promise<string[]> {
  return page.locator('header[data-tour="navbar"]').evaluate((header) => {
    const items = [...header.querySelectorAll<HTMLElement>('button, [role="status"], span.line-clamp-2')]
      .filter((el) => el.offsetParent !== null && !el.closest('[role="menu"]'))
      .map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30), box: el.getBoundingClientRect() }));
    const out: string[] = [];
    items.forEach((a, i) => {
      if (a.box.left < -0.5 || a.box.right > window.innerWidth + 0.5) out.push(`${a.name} tràn khỏi màn hình`);
      for (const b of items.slice(i + 1)) {
        const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 1 && y > 1) out.push(`${a.name} ↔ ${b.name}: ${Math.round(x)} px`);
      }
    });
    return out;
  });
}

const HEADER_CASES = [
  { width: 360, height: 740, scale: 1 },
  { width: 844, height: 390, scale: 1 },
  { width: 911, height: 512, scale: 1.25 },
  { width: 768, height: 1024, scale: 1.25 },
  { width: 1024, height: 768, scale: 1.25 },
  { width: 1280, height: 800, scale: 1 }
];

test.describe('Thanh trên cùng', () => {
  for (const c of HEADER_CASES) {
    test(`không đè nhau ở ${c.width}×${c.height}, cỡ chữ ${c.scale * 100}%`, async ({ page, context }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: c.width, height: c.height });
      await page.addInitScript((scale) => localStorage.setItem('khtn-lab-settings', JSON.stringify({ fontScale: scale })), c.scale);
      await openAsStudent(page);
      await seedTitrationDraft(page);
      await enterLesson(page, SUBJECT, TITRATION);
      // Trường hợp chật nhất: có cả chip "Đã lưu" và chip mất mạng
      if (c.width >= 768) await expect(page.locator('header [role="status"][aria-label^="Đã lưu"]')).toBeVisible({ timeout: 20_000 });
      await context.setOffline(true);
      await expect(page.locator('header [title^="Không có mạng"]')).toBeVisible();
      await shot(page, `sau-5-thanh-tren-${c.width}x${c.height}-${c.scale * 100}`);
      expect(await headerClashes(page)).toEqual([]);
    });
  }
});

/** Laptop ở trường thường rộng 1280 hoặc 1366 px: nút Trợ giúp phải nằm ngay trên thanh, kể cả lúc chật nhất */
test.describe('Nút Trợ giúp trên laptop', () => {
  const LONG_NAME = { role: 'student', name: 'Nguyễn Hoàng Thanh Phương Anh', classCode: '10A1', studentCode: 'HSTEST' };
  // 1242 px: sát ngưỡng 76rem, lúc nút Trợ giúp vừa hiện ra nên chật nhất
  for (const width of [1242, 1280, 1366]) {
    for (const lang of ['VI', 'ENG'] as const) {
      test(`thấy được ở ${width} px, giao diện ${lang}, không đè nút nào`, async ({ page, context }) => {
        test.setTimeout(180_000);
        await page.setViewportSize({ width, height: 768 });
        await openAsStudent(page);
        await page.addInitScript((p) => localStorage.setItem('atomix_user_profile', JSON.stringify(p)), LONG_NAME);
        await page.reload();
        await seedTitrationDraft(page);
        await enterLesson(page, SUBJECT, TITRATION);
        await expect(page.locator('header [role="status"][aria-label^="Đã lưu"]')).toBeVisible({ timeout: 20_000 });
        const header = page.locator('header[data-tour="navbar"]');
        // Đổi ngôn ngữ khi còn mạng: từ điển tiếng Anh tải lười
        if (lang === 'ENG') {
          await header.getByRole('button', { name: 'ENG' }).click();
          await expect(header.getByRole('button', { name: 'Help', exact: true })).toBeVisible({ timeout: 60_000 });
        }
        await context.setOffline(true);
        // Chip mất mạng (trạng thái "Đã lưu" cũng là chip nhưng có role="status")
        await expect(header.locator('.chip:not([role="status"])')).toBeVisible();
        const help = header.getByRole('button', { name: lang === 'VI' ? 'Trợ giúp' : 'Help', exact: true });
        await expect(help).toBeVisible();
        await shot(page, `tro-giup-${width}-${lang}`);
        expect(await headerClashes(page)).toEqual([]);
        // Bản thử chưa chắc đã precache xong: có mạng lại rồi mới tải hộp hướng dẫn (chunk tải lười)
        await context.setOffline(false);
        await help.click();
        await expect(page.getByRole('dialog', { name: lang === 'VI' ? 'Trung tâm hướng dẫn' : 'Help center' })).toBeVisible();
      });
    }
  }
});

test.describe('Hộp "Chọn cách làm" bằng bàn phím', () => {
  const chooser = (page: Page): Locator => page.locator('[role="dialog"][aria-labelledby="mode-title"]');
  const focusInside = (page: Page): Promise<boolean> => page.evaluate(() => !!document.activeElement?.closest('[aria-labelledby="mode-title"]'));

  test('tự nhận tiêu điểm, Tab xoay vòng trong hộp và Esc đóng', async ({ page }) => {
    await openAsStudent(page);
    await expect(chooser(page)).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => focusInside(page)).toBe(true);
    await expect(chooser(page).getByRole('button', { name: /Làm bài tập/ })).toBeFocused();
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => (document.activeElement?.closest('[aria-labelledby="mode-title"], [data-toast-region]') ? 'trong' : document.activeElement?.outerHTML.slice(0, 200)))).toBe('trong');
    }
    await page.keyboard.press('Escape');
    await expect(chooser(page)).toHaveCount(0);
  });
});

test.describe('Làm tiếp và điểm cao nhất', () => {
  test.use(PHONE);
  const chooser = (page: Page): Locator => page.locator('[role="dialog"][aria-labelledby="mode-title"]');

  test('có bài làm dở thì làm tiếp được ngay; nộp xong danh sách bài ghi điểm cao nhất', async ({ page }) => {
    test.setTimeout(120_000);
    await openAsStudent(page);
    await seedTitrationDraft(page);
    await page.reload();
    const resume = chooser(page).getByRole('button', { name: /Làm tiếp: / });
    await expect(resume).toContainText(TITRATION, { timeout: 60_000 });
    await expect(resume).toBeFocused();
    await shot(page, 'sau-D-lam-tiep-360');
    await resume.click();
    await hud(page).getByRole('button', { name: 'Ghi kết quả của em' }).click();
    await hud(page).locator('[data-guide~="report"]').click();
    await answerPostQuiz(page);
    await rateSurvey(page, 4);
    const sheet = page.getByRole('dialog', { name: 'Phiếu báo cáo thí nghiệm' });
    await sheet.getByRole('button', { name: 'Xác nhận nộp bài' }).click();
    const card = sheet.getByTestId('result-card');
    await expect(card).toBeVisible();
    const score = /(\d+)\/100/.exec((await card.innerText()).replace(/\s+/g, ''))![1];
    await card.getByRole('button', { name: 'Chọn bài khác' }).click();
    const row = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' }).locator('li', { hasText: TITRATION });
    await expect(row).toContainText(`Cao nhất ${score}/100`);
    await shot(page, 'sau-D-diem-cao-nhat-360');
  });

  test('tài khoản khác trên cùng máy không thấy bài làm dở', async ({ page }) => {
    await openAsStudent(page);
    await seedTitrationDraft(page);
    await page.addInitScript(() => localStorage.setItem('atomix_user_profile', JSON.stringify({ role: 'student', name: 'Trần Thị Bình', classCode: '10A1', studentCode: 'HSKHAC', autoCode: true, savedAt: 2 })));
    await page.reload();
    await expect(chooser(page)).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await expect(chooser(page).getByRole('button', { name: /Làm tiếp: / })).toHaveCount(0);
  });
});

/** Diện tích phần thẻ hướng dẫn đè lên vùng đang được chỉ */
async function tourOverlap(page: Page): Promise<number> {
  const a = (await page.getByTestId('tour-card').boundingBox())!;
  const b = (await page.getByTestId('tour-target').boundingBox())!;
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
}

for (const size of [PHONE, { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false }]) {
  test.describe(`Hướng dẫn lần đầu ${size.viewport.width} × ${size.viewport.height}`, () => {
    test.use(size);

    test('chỉ hiện khi đã vào bài, tối đa hai bước, không che chỗ đang chỉ', async ({ page }) => {
      test.setTimeout(120_000);
      await openAsStudent(page);
      await page.addInitScript(() => localStorage.setItem('khtn-lab-settings', JSON.stringify({ showOnboarding: true })));
      await page.reload();
      const tour = page.getByRole('dialog', { name: 'Hướng dẫn nhanh' });
      const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
      await chooser.getByRole('button', { name: /Làm bài tập/ }).click({ timeout: 60_000 });
      const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
      await expect(picker).toBeVisible();
      await expect(tour).toHaveCount(0);
      await picker.getByRole('tab', { name: SUBJECT }).click();
      await picker.getByText(TITRATION, { exact: true }).last().click();
      await expect(tour).toContainText('1/2');
      await expect(tour).toContainText('kiểm tra');
      await expect.poll(() => tourOverlap(page)).toBe(0);
      await shot(page, `sau-10-huong-dan-1-${size.viewport.width}`);
      await tour.getByRole('button', { name: 'Tiếp' }).click();
      await expect(tour).toContainText('2/2');
      await expect(tour).toContainText('bảo hộ');
      await expect.poll(() => tourOverlap(page)).toBe(0);
      await shot(page, `sau-10-huong-dan-2-${size.viewport.width}`);
      await tour.getByRole('button', { name: 'Bắt đầu' }).click();
      await expect(tour).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: /Kiểm tra đầu giờ/ })).toBeVisible();
    });
  });
}

/** Thông báo nổi đang đè lên tiêu đề, ô nhập hay nút ở chân hộp thoại đang mở */
async function toastCovers(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const toasts = [...document.querySelectorAll('[data-toast-region] > *')].map((t) => t.getBoundingClientRect());
    if (!toasts.length) return ['không còn thông báo nào để kiểm tra'];
    const dialog = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].pop()!;
    return [...dialog.querySelectorAll('header, input, footer button')]
      .filter((el) => toasts.some((t) => {
        const b = el.getBoundingClientRect();
        return Math.min(t.right, b.right) - Math.max(t.left, b.left) > 1 && Math.min(t.bottom, b.bottom) - Math.max(t.top, b.top) > 1;
      }))
      .map((el) => `${el.tagName} ${(el.textContent ?? el.getAttribute('placeholder') ?? '').slice(0, 30)}`);
  });
}

for (const size of [PHONE, { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false }]) {
  test.describe(`Thông báo khi đang mở hộp thoại ${size.viewport.width} × ${size.viewport.height}`, () => {
    test.use(size);

    test('không đè tiêu đề, ô tìm hay nút ở chân hộp', async ({ page }) => {
      test.setTimeout(120_000);
      // Giữ thông báo lâu hơn (3 / 4,5 giây → 60 giây): máy dựng 3D bằng CPU mở hộp thoại chậm hơn đời sống của nó
      await page.addInitScript(() => {
        const real = window.setTimeout.bind(window);
        window.setTimeout = ((fn: TimerHandler, ms?: number) => real(fn, ms === 3000 || ms === 4500 ? 60_000 : ms)) as typeof window.setTimeout;
      });
      await openAsStudent(page);
      await seedTitrationDraft(page);
      await enterLesson(page, SUBJECT, TITRATION);
      // Thông báo "Đã mở lại bài" còn đang hiện → mở Trợ giúp (điện thoại: trong Menu; laptop: nút trên thanh)
      if (size.isMobile) {
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('menuitem', { name: /Trợ giúp/ }).click();
      } else await page.locator('header[data-tour="navbar"]').getByRole('button', { name: 'Trợ giúp', exact: true }).click();
      await expect(page.locator('[role="dialog"][aria-modal="true"] input').first()).toBeVisible();
      const covers = await toastCovers(page);
      await shot(page, `sau-15-thong-bao-va-hop-thoai-${size.viewport.width}`);
      expect(covers).toEqual([]);
    });
  });
}

test.describe('Nút đủ lớn để chạm trên điện thoại', () => {
  test.use(PHONE);
  const height = async (l: Locator): Promise<number> => (await l.boundingBox())!.height;

  test('chip lớp ở sảnh và nút đóng hộp thoại cao ít nhất 40 px', async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort());
    await page.goto('/');
    const chips = page.locator('[aria-label="Gợi ý lớp"] button');
    await expect(chips.first()).toBeVisible();
    for (const chip of await chips.all()) expect(await height(chip)).toBeGreaterThanOrEqual(40);
    await shot(page, 'sau-16-sanh-360');
    await openAsStudent(page);
    const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
    await expect(chooser).toBeVisible({ timeout: 60_000 });
    expect(await height(chooser.getByRole('button', { name: /Đóng/ }))).toBeGreaterThanOrEqual(40);
    await chooser.getByRole('button', { name: /Làm bài tập/ }).click();
    const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
    expect(await height(picker.getByRole('button', { name: 'Đóng', exact: true }))).toBeGreaterThanOrEqual(40);
  });
});

test('chữ vừa gõ ở ô kết luận còn nguyên khi tải lại ngay', async ({ page }) => {
  test.setTimeout(120_000);
  await openAsStudent(page);
  await seedTitrationDraft(page);
  await enterLesson(page, SUBJECT, TITRATION);
  await hud(page).getByRole('button', { name: 'Ghi kết quả của em' }).click();
  // Gõ từng phím như học sinh rồi tải lại sau 0,2 giây (chưa tới chu kì tự lưu 5 giây)
  await page.locator('#conclusion').fill('');
  await page.locator('#conclusion').pressSequentially('Điểm cuối có màu hồng nhạt bền.', { delay: 20 });
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.locator('[role="dialog"][aria-labelledby="mode-title"]')).toBeVisible({ timeout: 60_000 });
  const drafts = await readTable<{ conclusion: string }>(page, 'accountDrafts');
  expect(drafts.map((d) => d.conclusion)).toEqual(['Điểm cuối có màu hồng nhạt bền.']);
});

test.describe('Nút lùi của trình duyệt', () => {
  test.use(PHONE);

  test('đóng hộp thoại đang mở, hết hộp thì hỏi "Ra sảnh?" chứ không thoát app', async ({ page }) => {
    test.setTimeout(120_000);
    await openAsStudent(page);
    await enterLesson(page, SUBJECT, TITRATION);
    await skipPretest(page);
    const app = page.locator('header[data-tour="navbar"]');
    await page.getByRole('button', { name: /^Đổi bài/ }).click();
    const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
    await expect(picker).toBeVisible();
    await page.goBack();
    await expect(picker).toHaveCount(0);
    await expect(app).toBeVisible();
    await page.goBack();
    const ask = page.getByRole('dialog', { name: 'Ra sảnh?' });
    await expect(ask).toBeVisible();
    await shot(page, 'sau-13-hoi-ra-sanh-360');
    // Lùi lần nữa = đóng câu hỏi, vẫn ở trong bài
    await page.goBack();
    await expect(ask).toHaveCount(0);
    await expect(app).toBeVisible();
    await page.goBack();
    await ask.getByRole('button', { name: 'Ra sảnh', exact: true }).click();
    await expect(page.locator('#lobby-title')).toBeVisible();
  });
});

// Địa chỉ còn phần # không phải link giao bài / kịch bản: nút lùi thật vẫn phải đóng hộp rồi hỏi "Ra sảnh?"
test.describe('Nút lùi khi địa chỉ còn phần #', () => {
  const cases: { name: string; start: string | null }[] = [
    { name: '#main-content (mục neo của liên kết "Bỏ qua")', start: '/#main-content' },
    { name: '#giao%3D… (dấu = bị ứng dụng khác mã hóa nên không nhận ra là link)', start: '/#giao%3Dabc' },
    { name: '#xyz (đổi sau khi trang đã mở)', start: null }
  ];
  for (const { name, start } of cases) {
    test(`địa chỉ ${name}: lùi đóng hộp Trợ giúp rồi hỏi "Ra sảnh?"; dán link khác không bị coi là lùi`, async ({ page }) => {
      test.setTimeout(120_000);
      await openAsStudent(page);
      if (start) {
        await page.goto(start);
        await page.reload();
      }
      const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
      await expect(chooser).toBeVisible({ timeout: 60_000 });
      await page.keyboard.press('Escape');
      await expect(chooser).toHaveCount(0);
      if (!start) await page.evaluate(() => { window.location.hash = 'xyz'; });
      const help = page.getByRole('dialog', { name: 'Trung tâm hướng dẫn' });
      const ask = page.getByRole('dialog', { name: 'Ra sảnh?' });
      await page.locator('header[data-tour="navbar"]').getByRole('button', { name: 'Trợ giúp', exact: true }).click();
      await expect(help).toBeVisible();

      // Dán link hỏng vào thanh địa chỉ: hộp đang mở không bị đóng, không có câu hỏi nào đè lên
      await page.evaluate(() => { window.location.hash = 'sb=hong'; });
      await page.waitForTimeout(500);
      await expect(help).toBeVisible();
      await expect(ask).toHaveCount(0);

      // Nút lùi thật vẫn đóng hộp, rồi hỏi như cũ
      await page.goBack();
      await expect(help).toHaveCount(0);
      await expect(ask).toHaveCount(0);
      await page.goBack();
      await expect(ask).toBeVisible();
    });
  }
});
