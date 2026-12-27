/** Bỏ qua câu hỏi trước thì không tính vào mức tăng trưởng (kể cả bài cũ chỉ có cờ của máy chủ). */
import { describe, expect, it } from 'vitest';
import { gainMeasurable, growthByClass } from '../../utils/teacherStats';
import { makeSubmission } from './helpers/submission';

describe('Bỏ qua câu hỏi trước', () => {
  it('không đẩy mức tăng trưởng của lớp lên; điểm và số bài vẫn tính', () => {
    const rows = [makeSubmission(1, { preScore: 1, postScore: 2 }), makeSubmission(2, { preScore: 0, preAnswered: false }), makeSubmission(3, { preScore: 0, flags: ['bo-qua-cau-hoi-truoc'] })];
    expect(rows.map(gainMeasurable)).toEqual([true, false, false]);
    expect(growthByClass(rows)[0].count).toBe(3);
  });
});
