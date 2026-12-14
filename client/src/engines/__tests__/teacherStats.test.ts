import { describe, expect, it } from 'vitest';
import { growthByClass, misconceptionsByLesson, sortRows, summarize } from '../../utils/teacherStats';
import type { SubmissionRecord } from '../../types/lab';

const rec = (over: Partial<SubmissionRecord>): SubmissionRecord => ({
  uid: 'u', pluginId: 'a', studentName: 'An', studentCode: 'HS1', classCode: '10A1', score: 80,
  preScore: 1, preMax: 4, postScore: 3, postMax: 4, resultValue: 1, trueValue: 1, relErrorPercent: 1,
  misconceptions: [], likert: [], durationSec: 60, createdAt: 1, synced: false, source: 'local', ...over
});

describe('teacherStats', () => {
  it('summarize: tổng, điểm TB, tỷ lệ đạt (≥ 50), số bài cần lưu ý', () => {
    const s = summarize([rec({ score: 90 }), rec({ score: 40 }), rec({ score: 50, flags: ['x'] }), rec({ score: 80 })]);
    expect(s).toEqual({ total: 4, average: 65, passRate: 75, attention: 2 });
  });
  it('summarize: không có bài', () => {
    expect(summarize([])).toEqual({ total: 0, average: null, passRate: null, attention: 0 });
  });
  it('sortRows: theo điểm và theo tên tiếng Việt, không đổi mảng gốc', () => {
    const list = [rec({ uid: '1', score: 50, studentName: 'Bình' }), rec({ uid: '2', score: 90, studentName: 'Ánh' })];
    expect(sortRows(list, 'score', 'desc', (id) => id).map((r) => r.uid)).toEqual(['2', '1']);
    expect(sortRows(list, 'studentName', 'asc', (id) => id).map((r) => r.uid)).toEqual(['2', '1']);
    expect(list.map((r) => r.uid)).toEqual(['1', '2']);
  });
  it('misconceptionsByLesson: nhóm theo bài, đếm và xếp giảm dần', () => {
    const g = misconceptionsByLesson([
      rec({ pluginId: 'a', misconceptions: ['m1'] }),
      rec({ pluginId: 'a', misconceptions: ['m1', 'm2'] }),
      rec({ pluginId: 'b', misconceptions: ['m3'] }),
      rec({ pluginId: 'c' })
    ]);
    expect(g).toEqual([
      { pluginId: 'a', total: 2, items: [{ id: 'm1', count: 2 }, { id: 'm2', count: 1 }] },
      { pluginId: 'b', total: 1, items: [{ id: 'm3', count: 1 }] }
    ]);
  });
  it('growthByClass: % đúng trước/sau, bỏ bài không có câu hỏi, xếp theo lớp', () => {
    const g = growthByClass([rec({ classCode: '10A2' }), rec({ classCode: '10A1', preMax: 0, postMax: 0 }), rec({ classCode: '10A1' })]);
    expect(g.map((x) => x.classCode)).toEqual(['10A1', '10A2']);
    expect(g[0]).toMatchObject({ count: 2, pre: 25, post: 75 });
    expect(g[0].gain).toBeCloseTo(0.667, 2);
  });
});
