/**
 * utils/completedLessons.ts — Bài nào học sinh này đã làm xong và NỘP trên máy này.
 * Đầu vào: bản ghi bài nộp + phiên học sinh (lớp, mã HS). Đầu ra: tập id bài đã hoàn thành.
 * Không tính bài mẫu, bài bị máy chủ từ chối; khách (chưa đăng nhập) không có dấu hoàn thành.
 */
import type { AccountLike } from './accountKey';
import type { SubmissionRecord } from '../types/lab';

export function completedLessonIds(records: SubmissionRecord[], session: AccountLike | null | undefined): Set<string> {
  return new Set(bestScores(records, session).keys());
}

/** Điểm cao nhất từng bài, tính theo đúng các bài nộp được công nhận ở trên */
export function bestScores(records: SubmissionRecord[], session: AccountLike | null | undefined): Map<string, number> {
  const best = new Map<string, number>();
  if (!session) return best;
  for (const r of records) {
    if (r.classCode !== session.classCode || r.studentCode !== session.studentCode || r.source === 'seed' || r.serverRejected?.length) continue;
    best.set(r.pluginId, Math.max(best.get(r.pluginId) ?? 0, r.score));
  }
  return best;
}
