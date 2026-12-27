/**
 * utils/conclusionProgress.ts — Tiến độ viết kết luận (hàm thuần) hiện ngay dưới ô nhập.
 * Đầu vào: chữ học sinh đang viết. Đầu ra: số kí tự theo đúng cách đếm của bộ chấm và câu nhắc còn thiếu bao nhiêu.
 * Ý nghĩa: tiêu chí "Kết luận khoa học" trừ điểm khi dưới 40 kí tự — học sinh phải biết trước khi nộp.
 */
import { MIN_CONCLUSION_CHARS } from './submitCheck';

/** Đủ dài để không bị trừ điểm (khớp gradingEngine, test báo nếu lệch) */
export const FULL_CONCLUSION_CHARS = 40;

export function conclusionProgress(text: string): { count: number; status: 'blocked' | 'short' | 'ok' } {
  // NFC: chữ có dấu gõ theo kiểu tổ hợp vẫn tính là một kí tự
  const count = text.trim().normalize('NFC').length;
  return { count, status: count < MIN_CONCLUSION_CHARS ? 'blocked' : count < FULL_CONCLUSION_CHARS ? 'short' : 'ok' };
}
