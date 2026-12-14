import { describe, expect, it } from 'vitest';
import { completedLessonIds } from '../../utils/completedLessons';
import type { SubmissionRecord } from '../../types/lab';

const rec = (over: Partial<SubmissionRecord>): SubmissionRecord => ({
  uid: 'u', pluginId: 'a', studentName: 'An', studentCode: 'HS1', classCode: '10A1', score: 80,
  preScore: 0, preMax: 0, postScore: 0, postMax: 0, resultValue: 1, trueValue: 1, relErrorPercent: 1,
  misconceptions: [], likert: [], durationSec: 60, createdAt: 1, synced: false, source: 'local', ...over
});

describe('completedLessonIds', () => {
  const me = { classCode: '10A1', studentCode: 'HS1' };
  it('chỉ lấy bài đã nộp của đúng học sinh, không trùng', () => {
    const ids = completedLessonIds([rec({}), rec({}), rec({ pluginId: 'b', studentCode: 'HS2' }), rec({ pluginId: 'c', classCode: '10A2' }), rec({ pluginId: 'd' })], me);
    expect([...ids].sort()).toEqual(['a', 'd']);
  });
  it('bỏ bài mẫu và bài máy chủ từ chối; khách không có gì', () => {
    expect(completedLessonIds([rec({ source: 'seed' }), rec({ pluginId: 'b', serverRejected: ['x'] })], me).size).toBe(0);
    expect(completedLessonIds([rec({})], null).size).toBe(0);
  });
});
