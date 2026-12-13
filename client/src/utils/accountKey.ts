/**
 * utils/accountKey.ts — Khóa tách dữ liệu theo TỪNG TÀI KHOẢN học sinh trên cùng một máy.
 * Đầu vào: phiên học sinh (lớp + mã HS) hoặc null (khách). Đầu ra: mã tài khoản dùng làm tiền tố khóa lưu trữ.
 * Ý nghĩa: nháp tự lưu, trạng thái quy trình 5 bước, kịch bản Thí nghiệm tự do… của học sinh này không lẫn sang
 * học sinh khác dùng chung máy (máy phòng tin học, máy tính bảng của lớp).
 */
export interface AccountLike {
  classCode: string;
  studentCode: string;
}

/** Mã tài khoản: "10A1-HS12AB"; khách dùng chung "khach" */
export function accountIdOf(session: AccountLike | null | undefined): string {
  return session ? `${session.classCode}-${session.studentCode}` : 'khach';
}

/** Khóa bản nháp: một bản cho mỗi (tài khoản, bài) */
export function draftKey(accountId: string, pluginId: string): string {
  return `${accountId}::${pluginId}`;
}
