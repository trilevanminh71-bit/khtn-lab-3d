/**
 * utils/completedLessons.ts — Bài nào học sinh này đã làm xong và NỘP trên máy này.
 * Đầu vào: bản ghi bài nộp + phiên học sinh (lớp, mã HS). Đầu ra: tập id bài đã hoàn thành.
 * Không tính bài mẫu, bài bị máy chủ từ chối; khách (chưa đăng nhập) không có dấu hoàn thành.
 */
import type { AccountLike } from './accountKey';
import type { SubmissionRecord } from '../types/lab';

export function completedLessonIds(records: SubmissionRecord[], session: AccountLike | null | undefined): Set<string> {
  if (!session) return new Set();
  return new Set(
    records
      .filter((r) => r.classCode === session.classCode && r.studentCode === session.studentCode && r.source !== 'seed' && !r.serverRejected?.length)
      .map((r) => r.pluginId)
  );
}
