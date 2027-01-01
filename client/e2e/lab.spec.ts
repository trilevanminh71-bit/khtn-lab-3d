/**
 * e2e/lab.spec.ts — Kịch bản kiểm thử giao diện chính của KHTN-Lab 3D (chạy như học sinh thật trên bản build).
 * Máy chủ /api bị chặn để kết quả ổn định (kiểm tra đúng nhánh "không có máy chủ": Trợ lý dùng gợi ý có sẵn).
 * Bao phủ các lỗi trong báo cáo Test Web STEM 06/12 để không tái phát: Trợ lý Bài 6, cổng bảo hộ, giao diện điện thoại,
 * cùng luồng Sảnh → đăng nhập → Phòng Lab và Thí nghiệm tự do (kịch bản chia sẻ + phản ứng trộn chất).
 */
import { expect, test, type Page } from '@playwright/test';
import { encodeScenario } from '../src/utils/sandboxScenario';
import { openAsStudent } from './helpers';

const PROFILE = { role: 'student', name: 'Nguyễn Văn An', classCode: '10A1', studentCode: 'HSTEST', autoCode: true, savedAt: 1 };

test.beforeEach(async ({ page }) => {
  // Không có máy chủ: mọi lời gọi /api đều thất bại ngay
  await page.route('**/api/**', (route) => route.abort());
});

/** Đăng nhập sẵn (hồ sơ trong localStorage) và tắt tour hướng dẫn */
async function asStudent(page: Page): Promise<void> {
  await page.addInitScript((p) => {
    localStorage.setItem('atomix_user_profile', JSON.stringify(p));
    const s = JSON.parse(localStorage.getItem('khtn-lab-settings') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('khtn-lab-settings', JSON.stringify({ ...s, showOnboarding: false }));
  }, PROFILE);
}

/** Chờ Phòng Lab (tải lười) hiện hộp "Chọn cách làm" rồi chọn "Làm bài tập".
 *  Vừa đăng nhập chưa có bài nào được mở → danh sách bài tự hiện; chọn bài (mặc định Bài 6) hoặc lesson = null để đóng danh sách. */
async function enterExercise(page: Page, lesson: { subject?: string; title: string } | null = { title: 'Bài 6 – Thực hành: Đo tốc độ' }): Promise<void> {
  const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
  await expect(chooser).toBeVisible({ timeout: 30_000 });
  await chooser.getByRole('button', { name: /Làm bài tập/ }).click();
  await expect(chooser).toHaveCount(0);
  const picker = page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' });
  await expect(picker).toBeVisible();
  if (!lesson) {
    await picker.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(picker).toHaveCount(0);
    return;
  }
  if (lesson.subject) await picker.getByRole('tab', { name: lesson.subject }).click();
  await picker.getByText(lesson.title, { exact: true }).click();
  await expect(picker).toHaveCount(0);
  await closePretest(page);
}

/** Vào bài, hộp "Bước 1/5 · Kiểm tra đầu giờ" tự hiện giữa màn hình → đóng (làm sau) để thao tác Phòng Lab */
async function closePretest(page: Page): Promise<void> {
  const pre = page.locator('[role="dialog"][aria-label^="Bước 1/5 · Kiểm tra đầu giờ"]');
  await pre.waitFor({ state: 'visible', timeout: 25_000 }).catch(() => undefined);
  if (await pre.count()) {
    await pre.getByRole('button', { name: 'Đóng', exact: true }).click();
    await expect(pre).toHaveCount(0);
  }
}

test('Sảnh nhẹ (không tải 3D) → đăng nhập học sinh → Phòng Lab có cảnh 3D và thẻ tên', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lobby-title')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  // Máy chủ bị chặn → báo ngoại tuyến nhưng vẫn vào được
  await expect(page.getByTestId('server-status')).toHaveAttribute('data-status', 'offline');
  await page.locator('#lg-name').fill('Nguyễn Văn An');
  await page.locator('#lg-class').fill('10A1');
  await page.getByRole('button', { name: /Vào phòng thí nghiệm/ }).click();
  await enterExercise(page, null);
  // Lần đầu: tour hướng dẫn chỉ hiện khi đã vào bài (chưa chọn bài thì chưa có gì để chỉ) → bấm Bỏ qua
  const tour = page.getByRole('dialog', { name: 'Hướng dẫn nhanh' });
  await expect(tour).toHaveCount(0);
  await page.getByRole('button', { name: 'Chọn bài', exact: true }).click();
  await page.getByRole('dialog', { name: 'Chọn bài thí nghiệm' }).getByText('Bài 6 – Thực hành: Đo tốc độ', { exact: true }).click();
  await expect(tour).toBeVisible();
  await tour.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
  await expect(tour).toHaveCount(0);
  // Cảnh 3D đã dựng: có canvas WebGL kích thước thật trong khung thí nghiệm
  await expect
    .poll(() => page.evaluate(() => [...document.querySelectorAll('canvas')].some((c) => c.clientWidth > 200 && c.clientHeight > 150)), { timeout: 30_000 })
    .toBe(true);
  await expect(page.getByText('Nguyễn Văn An • 10A1')).toBeVisible();
});

test('Trợ lý dự phòng Bài 6 gợi ý đúng v = s/t (không còn g = 2s/t²)', async ({ page }) => {
  await asStudent(page);
  await page.goto('/');
  await enterExercise(page);
  await page.getByRole('button', { name: 'Công cụ' }).click();
  await page.getByRole('button', { name: /Hỏi trợ lý AI/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Trợ lý gợi ý' });
  await drawer.getByRole('button', { name: 'Công thức nào cần dùng?' }).click();
  await expect(drawer).toContainText('v = s/t', { timeout: 20_000 });
  await expect(drawer).not.toContainText('2s/t²');
});

test('Cổng bảo hộ: hiện tiến độ và bấm "Chỉ cho em" làm thanh bảo hộ nhấp nháy', async ({ page }) => {
  await asStudent(page);
  await page.goto('/');
  await enterExercise(page, { subject: 'Sinh học', title: 'Bài 18 – Nguyên phân, giảm phân' });
  const banner = page.getByRole('status').filter({ hasText: /Bảo hộ 0\/\d/ });
  await expect(banner).toBeVisible();
  // Hiệu ứng tự gỡ sau 2,2 s nên máy tải nặng có thể dò trễ: ghi lại ngay lúc lớp được gắn, theo dõi từ TRƯỚC khi bấm
  const bar = page.locator('[data-tour="ppe"]');
  await expect(bar).not.toHaveClass(/ppe-flash/);
  await bar.evaluate((el) => {
    new MutationObserver(() => {
      if (el.classList.contains('ppe-flash')) el.setAttribute('data-flashed', '1');
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  });
  await banner.click();
  await expect(bar).toHaveAttribute('data-flashed', '1');
});

test('Thí nghiệm tự do: mở kịch bản qua link, rót hóa chất thấy phản ứng mất màu và sổ phản ứng', async ({ page }) => {
  const code = encodeScenario({
    name: 'Kiểm thử phản ứng',
    items: ['coc-thuy-tinh', 'chai-kmno4', 'chai-h2so4', 'chai-h2o2'],
    pos: [[-1, 0, 0.35], [-1.5, 0, -0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5]],
    links: [-1, -1, -1, -1]
  });
  await page.goto(`/#sb=${code}`);
  // Người nhận link mở web lần đầu: tour hướng dẫn hiện trước → bỏ qua
  const tour = page.getByRole('dialog', { name: 'Hướng dẫn nhanh' });
  await expect(tour).toBeVisible({ timeout: 30_000 });
  await tour.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
  const table = page.getByRole('region', { name: 'Dụng cụ trên bàn' });
  await expect(table).toContainText(/Trên bàn: 4\/\d+/);
  // Nút chọn dụng cụ trên bàn có dạng "▸ Tên" (đang thu gọn) / "▾ Tên" (đang mở)
  const pick = (name: string) => table.getByRole('button', { name: new RegExp(`^[▸▾] ${name}`) });
  // Mở nắp 3 chai
  for (const name of ['Dung dịch potassium', 'Dung dịch sulfuric', 'Dung dịch hydrogen']) {
    await pick(name).click();
    await page.getByRole('switch').filter({ hasText: 'Đang đậy' }).first().click();
    await expect(page.getByRole('switch').filter({ hasText: 'Đang mở' }).first()).toBeVisible();
  }
  await pick('Cốc thủy tinh').click();
  const beaker = page.getByLabel('Điều khiển Cốc thủy tinh 250 mL');
  await beaker.getByRole('button', { name: /\+10 mL sulfuric/ }).click();
  await beaker.getByRole('button', { name: /\+10 mL potassium/ }).click();
  await expect(beaker).toContainText('tím đậm');
  await beaker.getByRole('button', { name: /\+10 mL hydrogen/ }).click();
  await expect(beaker).toContainText('trong suốt, không màu');
  await expect(beaker).toContainText('Sổ phản ứng');
  await expect(beaker).toContainText('5O₂↑');
});

test.describe('Điện thoại 375 px', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  test('không tràn ngang, hộp thanh trượt thu gọn thành nút "Chỉnh thông số"', async ({ page }) => {
    await asStudent(page);
    await page.goto('/');
    await enterExercise(page);
    // Bảng mở: thanh trượt nằm trong bảng, không có bộ thứ hai trên cảnh 3D
    await expect(page.getByRole('button', { name: /Chỉnh thông số/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Thu gọn bảng điều khiển' }).click();
    await expect(page.getByRole('button', { name: /Chỉnh thông số/ })).toBeVisible();
    await expect(page.getByLabel('Chỉnh nhanh thí nghiệm')).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
});

/** Phần tử con nào của vùng chọn bị cắt theo chiều ngang (tràn khỏi mép vùng đó) */
async function clippedIn(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluate((box) => {
    const r = box.getBoundingClientRect();
    return [...box.querySelectorAll('button')]
      .filter((b) => b.getBoundingClientRect().left < r.left - 0.5 || b.getBoundingClientRect().right > Math.min(r.right, window.innerWidth) + 0.5)
      .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
  });
}

test('Sang thao tác mới thì bảng phải cuộn về thẻ thao tác (nút chính không trôi mất)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await asStudent(page);
  await page.goto('/');
  await enterExercise(page);
  const card = page.getByRole('region', { name: 'Bước hiện tại' });
  const primary = card.locator('[data-guide="primary"]');
  // Đi tới thao tác chỉnh thông số (các thao tác trước đó chỉ cần bấm nút chính)
  for (let i = 0; i < 4 && !(await primary.textContent())?.includes('Chỉnh xong'); i++) {
    const before = await card.getByRole('heading').textContent();
    await primary.click();
    await expect(card.getByRole('heading')).not.toHaveText(before!);
  }
  await expect(primary).toContainText('Chỉnh xong');
  // Học sinh cuộn xuống chỉnh thanh trượt rồi bấm sang bước sau
  await card.evaluate((el) => {
    el.parentElement!.scrollTop = el.parentElement!.scrollHeight;
  });
  await primary.dispatchEvent('click');
  await expect(primary).not.toContainText('Chỉnh xong');
  await expect.poll(() => card.evaluate((el) => el.parentElement!.scrollTop)).toBe(0);
  await expect(primary).toBeInViewport({ ratio: 1 });
});

test('Huy hiệu "Xong" đọc được trên giao diện sáng (tương phản ≥ 4,5 : 1)', async ({ page }) => {
  await asStudent(page);
  await page.goto('/');
  await enterExercise(page);
  // Huy hiệu chỉ hiện khoảng 1 giây → theo dõi sẵn trong trang rồi mới bấm
  await page.evaluate(() => {
    const lum = (css: string): number => {
      const [r, g, b] = css.match(/[\d.]+/g)!.map(Number).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    new MutationObserver(() => {
      const el = [...document.querySelectorAll('[data-testid="guided-coach"] span')].find((x) => x.textContent === 'Xong');
      if (!el) return;
      const s = getComputedStyle(el);
      // Nền bán trong suốt: pha lên thẻ trắng rồi mới đo
      const [r, g, b, alpha = 1] = s.backgroundColor.match(/[\d.]+/g)!.map(Number);
      const bg = `rgb(${[r, g, b].map((v) => v * alpha + 255 * (1 - alpha)).join(',')})`;
      const [hi, lo] = [lum(s.color), lum(bg)].sort((a, b) => b - a);
      (window as unknown as { badgeRatio: number }).badgeRatio = (hi + 0.05) / (lo + 0.05);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const badgeRatio = (): Promise<number> => page.evaluate(() => (window as unknown as { badgeRatio?: number }).badgeRatio ?? 0);
  const card = page.getByRole('region', { name: 'Bước hiện tại' });
  // Bấm tới khi một việc trong thẻ hướng dẫn được làm xong
  for (let i = 0; i < 4 && !(await badgeRatio()); i++) {
    const before = await card.getByRole('heading').textContent();
    await card.locator('[data-guide="primary"]').click();
    await expect(card.getByRole('heading')).not.toHaveText(before!);
  }
  await expect.poll(badgeRatio).toBeGreaterThan(0);
  const ratio = await badgeRatio();
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test('Tiếng Anh: nhãn trên thanh 5 bước không bị cắt chữ', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => localStorage.setItem('atomix_lang', 'en'));
  await asStudent(page);
  await page.goto('/');
  const chooser = page.locator('[role="dialog"][aria-labelledby="mode-title"]');
  await chooser.getByRole('button', { name: /Assignments/ }).click();
  await page.getByText('Lesson 6', { exact: false }).first().click();
  const steps = page.getByRole('region', { name: '5-step practical procedure' });
  await expect(steps).toContainText('Simulation');
  const cut = await steps.evaluate((el) => [...el.querySelectorAll('ol span.truncate')].filter((s) => s.scrollWidth > s.clientWidth).map((s) => s.textContent));
  expect(cut).toEqual([]);
});

test.describe('Điện thoại 375 px — không nút nào bị cắt', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  test('thanh điều khiển mô phỏng và thanh bảo hộ hiện đủ mọi nút', async ({ page }) => {
    await asStudent(page);
    await page.goto('/');
    await enterExercise(page, { subject: 'Hóa học', title: 'Bài 19 – Nồng độ, nhiệt độ' });
    expect(await clippedIn(page, '[data-tour="ppe"]')).toEqual([]);
    // Đeo đủ (nút có thêm dấu tích) vẫn không tràn
    await page.locator('[data-tour="ppe"]').getByRole('button', { name: /Đeo kính/ }).click();
    await page.locator('[data-tour="ppe"]').getByRole('button', { name: /Đeo găng/ }).click();
    expect(await clippedIn(page, '[data-tour="ppe"]')).toEqual([]);
    expect(await clippedIn(page, '[role="toolbar"][aria-label="Điều khiển mô phỏng"]')).toEqual([]);
  });
});

for (const width of [375, 390]) {
  test.describe(`Điện thoại ${width} px — bố cục gọn`, () => {
    test.use({ viewport: { width, height: 667 }, isMobile: true, hasTouch: true });
    test('tên bài đọc được, bảng "Thêm" và máy tính nằm trong màn hình, bảng mở rộng đủ cao', async ({ page }) => {
      await asStudent(page);
      await page.goto('/');
      await enterExercise(page, { subject: 'Hóa học', title: 'Chuẩn độ Fe²⁺ bằng KMnO₄' });
      // Nút đổi bài ở bảng mở đầy đủ: tên bài không bị nhãn "Mở rộng" và các nút bên cạnh ép mất
      await page.getByRole('button', { name: 'Mở đầy đủ bảng bài học' }).click();
      const title = page.getByRole('button', { name: /^Đổi bài/ }).locator('span span').first();
      expect((await title.boundingBox())!.width).toBeGreaterThan(90);
      // Bảng mở đầy đủ chiếm ít nhất 45 % chiều cao màn hình
      expect((await page.getByRole('complementary', { name: 'Bảng điều khiển thí nghiệm' }).boundingBox())!.height).toBeGreaterThan(300);
      await page.getByRole('button', { name: 'Thêm điều khiển' }).click();
      const more = page.locator('[data-tour="sim"] > .panel').first();
      expect((await more.boundingBox())!.y).toBeGreaterThanOrEqual(0);
      await page.getByRole('button', { name: 'Thêm điều khiển' }).click();
      await page.getByRole('button', { name: 'Công cụ', exact: true }).click();
      await page.getByRole('button', { name: 'Máy tính' }).click();
      const calc = page.getByLabel('Biểu thức').locator('xpath=ancestor::div[contains(@class,"card")][1]');
      const box = (await calc.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(667);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
    });
  });
}

test('Thí nghiệm tự do hai tab: tab cũ đang chạy mô phỏng không ghi đè bàn mới, được chọn lại thì nạp bàn mới', async ({ page }) => {
  test.setTimeout(120_000);
  await openAsStudent(page);
  const KEY = 'atomix_sandbox_table:10A1-HSTEST';
  const bench = (items: string[]): string =>
    JSON.stringify({ v: 1, items, world: { t: 0, running: true, speed: 1, states: [], pos: items.map((_, i) => [i * 0.25 - 0.4, 0, 0]), rot: [], links: [], spill: 0, spillHazard: 0 } });
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bench(['coc-thuy-tinh'])]);
  await page.reload();
  await page.locator('[role="dialog"][aria-labelledby="mode-title"]').getByRole('button', { name: /Thí nghiệm tự do/ }).click();
  const table = page.getByText(/Trên bàn: \d+\/\d+/);
  await expect(table).toContainText('Trên bàn: 1/');

  // Như tab khác vừa bày thành bốn món
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bench(['coc-thuy-tinh', 'den-con', 'chai-hcl', 'coc-thuy-tinh'])]);
  await page.waitForTimeout(3000);
  expect(await page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{"items":[]}') as { items: string[] }).items.length, KEY)).toBe(4);

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(table).toContainText('Trên bàn: 4/');
});
