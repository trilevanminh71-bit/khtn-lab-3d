import { describe, expect, it } from 'vitest';
import { latestResumable } from '../resume';
import { bestScores } from '../completedLessons';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { DraftRecord, SubmissionRecord } from '../../types/lab';

const [a, b] = BUILTIN_PLUGINS;
const draft = (over: Partial<DraftRecord>): DraftRecord => ({
  pluginId: a.id, pluginVersion: a.version, params: {}, trials: [], completedSteps: ['s1'], ppe: { goggles: false, gloves: false, labelCheck: false },
  notes: '', studentValue: '', conclusion: '', preAnswers: [], postAnswers: [], startedAt: 1, savedAt: 1, ...over
});

describe('latestResumable — nút "Làm tiếp" ở hộp chọn cách làm', () => {
  it('lấy nháp mới nhất còn làm dở (danh sách đã xếp mới trước)', () => {
    expect(latestResumable([draft({ pluginId: b.id, pluginVersion: b.version }), draft({})], BUILTIN_PLUGINS)?.plugin.id).toBe(b.id);
  });

  it('bỏ nháp chưa làm gì, nháp của phiên bản bài cũ và nháp của bài không còn', () => {
    const list = [draft({ completedSteps: [] }), draft({ pluginVersion: a.version + 1 }), draft({ pluginId: 'khong-con' }), draft({ pluginId: b.id, pluginVersion: b.version })];
    expect(latestResumable(list, BUILTIN_PLUGINS)?.plugin.id).toBe(b.id);
    expect(latestResumable(list.slice(0, 3), BUILTIN_PLUGINS)).toBeUndefined();
  });
});

describe('bestScores — điểm cao nhất từng bài của đúng tài khoản', () => {
  const me = { classCode: '10A1', studentCode: 'HS1' };
  const rec = (over: Partial<SubmissionRecord>): SubmissionRecord => ({ pluginId: 'a', classCode: '10A1', studentCode: 'HS1', score: 60, source: 'local', ...over }) as SubmissionRecord;

  it('giữ điểm cao nhất, không lấy bài của bạn khác, bài mẫu hay bài bị từ chối', () => {
    const best = bestScores([rec({}), rec({ score: 82 }), rec({ score: 70 }), rec({ score: 99, studentCode: 'HS2' }), rec({ score: 98, classCode: '10A2' }), rec({ score: 97, source: 'seed' }), rec({ score: 96, serverRejected: ['x'] })], me);
    expect([...best]).toEqual([['a', 82]]);
    expect(bestScores([rec({})], null).size).toBe(0);
  });
});
