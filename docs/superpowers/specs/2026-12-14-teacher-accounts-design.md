# Cổng giáo viên chia theo giáo viên và môn — thiết kế & kế hoạch

**Mục đích:** nhiều thầy cô dùng chung một máy, mỗi người chỉ thấy phần môn/lớp của mình, thao tác ít bước.
**Giả định đã chốt:** tài khoản lưu trên máy (localStorage `atomix_teachers`), không đồng bộ máy chủ.
Đây là cách sắp xếp cho gọn, không phải lớp bảo mật (dữ liệu vẫn nằm chung trong trình duyệt).

## Phương án đã cân nhắc
1. Chỉ thêm bộ lọc môn — ít việc, nhưng không tách được theo giáo viên.
2. **Tài khoản giáo viên trên máy (chọn)** — đủ cho máy dùng chung, không cần máy chủ.
3. Tài khoản trên máy chủ — đồng bộ nhiều máy, phải làm thêm đăng nhập phía backend.

## Quy tắc
- PIN hiện hành = PIN **quản trị**: thêm/sửa/xóa giáo viên, thấy tất cả, lọc theo giáo viên.
- Chưa có tài khoản giáo viên nào → đăng nhập như cũ (là quản trị).
- Giáo viên: tên, PIN 4–8 số (không trùng PIN quản trị), ≥1 môn, lớp phụ trách (để trống = mọi lớp).
- Phạm vi: bài nộp thuộc môn của bài thí nghiệm VÀ thuộc lớp phụ trách.
- Tab: **Lớp của tôi** (thẻ Môn → Lớp + bảng + tìm tên) · **Phân tích** (Ngộ nhận, Tiến bộ, KHKT) · **Công cụ**.
- Thao tác phá hủy (xóa/khôi phục/sao lưu toàn bộ) chỉ quản trị. CMS chỉ liệt kê bài môn mình.
- Sai số chưa đo được (999) hiển thị "—".

## Kế hoạch
1. `utils/teachers.ts` + `engines/__tests__/teachers.test.ts` (test trước).
2. `LoginForms.TeacherForm`, `userProfile.teacherId`, `TeacherApp`, `components/TeacherAccounts.tsx`.
3. `components/ClassCards.tsx`, `TeacherPortal.tsx`, `CmsEditorModal.tsx`, hướng dẫn giáo viên.
4. tsc, vitest, build, kiểm tra trên trình duyệt.
