/**
 * utils/lessonMeta.ts — Thông tin hiển thị dùng chung cho tiêu đề bài (danh sách bài, phiếu thí nghiệm):
 *  - isExtensionLesson: bài "Mở rộng" (nội dung ngoài SGK lớp 10, ví dụ chuẩn độ Hóa học 12, pin điện hóa Vật lí 11).
 *  - sheetHeading: tiêu đề phiếu in — bài mở rộng không ghi "lớp 10".
 *  - normalizeQuery / matchesQuery: tìm bài không phân biệt dấu tiếng Việt ("chuan do" tìm được "Chuẩn độ").
 * Đầu vào: plugin (sgkRef, subject, tiêu đề). Đầu ra: chuỗi / giá trị đúng-sai thuần, không phụ thuộc giao diện.
 */
import { SUBJECT_LABELS } from '../config/appConfig';
import { normalizeVi } from '../engines/gradingEngine';
import type { LabPluginDef } from '../types/lab';

/** Bài mở rộng: trường sgkRef bắt đầu bằng "Mở rộng" */
export function isExtensionLesson(p: Pick<LabPluginDef, 'sgkRef'>): boolean {
  return (p.sgkRef ?? '').trim().startsWith('Mở rộng');
}

/** Tiêu đề phiếu: "Phiếu thí nghiệm Hóa học 10" hoặc "Phiếu thí nghiệm Hóa học (mở rộng)" */
export function sheetHeading(prefix: string, p: Pick<LabPluginDef, 'sgkRef' | 'subject'>): string {
  return `${prefix} ${SUBJECT_LABELS[p.subject]} ${isExtensionLesson(p) ? '(mở rộng)' : '10'}`;
}

/** Bỏ dấu tiếng Việt (dùng chung normalizeVi của bộ chấm), chỉ số → chữ số thường (KMnO₄ → kmno4), gộp khoảng trắng */
export function normalizeQuery(s: string): string {
  return normalizeVi(s.normalize('NFKC')).replace(/\s+/g, ' ').trim();
}

/** Mọi từ trong truy vấn đều có trong một trong các chuỗi (không phân biệt dấu) */
export function matchesQuery(query: string, ...fields: string[]): boolean {
  const words = normalizeQuery(query).split(' ').filter(Boolean);
  if (!words.length) return true;
  const hay = normalizeQuery(fields.join(' '));
  return words.every((w) => hay.includes(w));
}
