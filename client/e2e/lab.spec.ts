/**
 * e2e/lab.spec.ts — Kịch bản kiểm thử giao diện chính của KHTN-Lab 3D (chạy như học sinh thật trên bản build).
 * Máy chủ /api bị chặn để kết quả ổn định (kiểm tra đúng nhánh "không có máy chủ": Trợ lý dùng gợi ý có sẵn).
 * Bao phủ các lỗi trong báo cáo Test Web STEM 06/12 để không tái phát: Trợ lý Bài 6, cổng bảo hộ, giao diện điện thoại,
 * cùng luồng Sảnh → đăng nhập → Phòng Lab và Thí nghiệm tự do (kịch bản chia sẻ + phản ứng trộn chất).
 */
import { expect, test, type Page } from '@playwright/test';
import { encodeScenario } from '../src/utils/sandboxScenario';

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
  // Lần đầu vào: tour hướng dẫn hiện ra, có ô "Không hiển thị lại" → bấm Bỏ qua
  const tour = page.getByRole('dialog', { name: 'Hướng dẫn nhanh' });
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
  await banner.click();
  await expect(page.locator('[data-tour="ppe"]')).toHaveClass(/ppe-flash/);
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
