import type { SubmissionRecord } from '../../../types/lab';

/** Một bài nộp đầy đủ, hợp lệ (uid kết thúc bằng thời điểm bắt đầu — như LabReportModal) */
export function makeSubmission(n: number, over: Partial<SubmissionRecord> = {}): SubmissionRecord {
  const classCode = over.classCode ?? '10A1';
  const studentCode = over.studentCode ?? `HS${n}`;
  const pluginId = over.pluginId ?? 'vl10-gia-toc-roi-tu-do';
  return {
    uid: `${classCode}-${studentCode}-${pluginId}-${1_790_000_000_000 + n}`,
    pluginId,
    studentName: `Em ${n}`,
    studentCode,
    classCode,
    score: 80,
    preScore: 1,
    preMax: 3,
    postScore: 3,
    postMax: 3,
    resultValue: 9.7,
    trueValue: 9.8,
    relErrorPercent: 1,
    misconceptions: [],
    likert: [5, 5, 5, 5, 5],
    durationSec: 900,
    createdAt: 1_790_000_600_000,
    synced: false,
    source: 'local',
    ...over
  };
}
