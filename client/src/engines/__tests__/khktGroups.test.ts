/** So sánh KHKT chỉ dùng bài đo được mức tăng trưởng ở cả hai lớp, mỗi lớp ít nhất 3 bài. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../offline/db', () => ({ saveDraft: vi.fn(), db: {} }));

import { khktGroups } from '../../components/teacher/KhktView';
import { makeSubmission } from './helpers/submission';
import type { SubmissionRecord } from '../../types/lab';

const group = (classCode: string, n: number, from: number, over: Partial<SubmissionRecord> = {}): SubmissionRecord[] => Array.from({ length: n }, (_, i) => makeSubmission(from + i, { classCode, ...over }));

describe('khktGroups', () => {
  it('loại bài bỏ qua câu hỏi sau và bài không có câu hỏi trước', () => {
    const g = khktGroups([...group('10T1', 3, 0), ...group('10T1', 2, 10, { postAnswered: false }), ...group('10T1', 1, 15, { flags: ['bo-qua-cau-hoi-sau'] }), ...group('10T2', 4, 20), ...group('10T2', 1, 30, { preMax: 0 })]);
    expect(g).toMatchObject({ seeded: false });
    expect([g?.a.length, g?.b.length]).toEqual([3, 4]);
  });

  it('một lớp còn dưới 3 bài sau khi lọc → không so sánh', () => {
    expect(khktGroups([...group('10T1', 5, 0), ...group('10T2', 2, 20), ...group('10T2', 3, 30, { postAnswered: false })])).toBeNull();
  });

  it('số liệu thật thiếu → dùng dữ liệu mẫu, không trộn với bài thật', () => {
    const g = khktGroups([...group('10T1', 2, 0), ...group('10T1', 3, 10, { source: 'seed' }), ...group('10T2', 3, 20, { source: 'seed' })]);
    expect(g?.seeded).toBe(true);
    expect([...(g?.a ?? []), ...(g?.b ?? [])].every((r) => r.source === 'seed')).toBe(true);
  });
});
