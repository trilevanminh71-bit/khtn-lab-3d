import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSIGNMENTS_KEY, addAssignment, loadAssignments, removeAssignment, submittedCount, type SavedAssignment } from '../assignmentList';

const BASE = { pluginId: 'hh10-chuan-do-permanganate', classCode: '10A1', due: '', note: '' };
const saved: SavedAssignment = { ...BASE, id: 'a1', createdAt: 1000 };

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k)
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('danh sách bài đã giao trên máy này', () => {
  it('bài mới đứng đầu; giao lại y hệt thì giữ mốc giao cũ', () => {
    addAssignment(BASE, undefined, 1000);
    addAssignment({ ...BASE, classCode: '10A2' }, 't1', 2000);
    const list = addAssignment(BASE, undefined, 3000);
    expect(list.map((a) => [a.classCode, a.createdAt, a.teacherId])).toEqual([['10A1', 1000, undefined], ['10A2', 2000, 't1']]);
    expect(loadAssignments()).toEqual(list);
  });

  it('xóa được một dòng', () => {
    const [a] = addAssignment(BASE, undefined, 1000);
    expect(removeAssignment(a.id)).toEqual([]);
    expect(loadAssignments()).toEqual([]);
  });

  it('dữ liệu hỏng trong máy thì bỏ qua, không làm sập cổng', () => {
    store.set(ASSIGNMENTS_KEY, '{hỏng');
    expect(loadAssignments()).toEqual([]);
    store.set(ASSIGNMENTS_KEY, JSON.stringify([saved, { id: 5 }, null, { ...saved, id: 'x', classCode: 'sai lớp' }]));
    expect(loadAssignments()).toEqual([saved]);
  });
});

describe('submittedCount — số học sinh của lớp đã nộp kể từ lúc giao', () => {
  const row = (over: Record<string, unknown> = {}) => ({ pluginId: BASE.pluginId, classCode: '10A1', studentCode: 'HS1', createdAt: 2000, source: 'local' as const, ...over });

  it('đếm mỗi học sinh một lần, gộp bài nộp tại máy, quét QR và đồng bộ', () => {
    expect(submittedCount(saved, [row(), row({ createdAt: 3000 }), row({ studentCode: 'HS2', source: 'qr' }), row({ studentCode: 'HS3', source: 'lan' })])).toBe(3);
  });

  it('bài thu bằng QR chỉ giữ giờ nộp đến phút: nộp ngay trong phút vừa giao vẫn được đếm', () => {
    const given = { ...saved, createdAt: 8 * 3_600_000 + 30_000 };
    const minute = 8 * 3_600_000;
    expect(submittedCount(given, [row({ source: 'qr', createdAt: minute })])).toBe(1);
    expect(submittedCount(given, [row({ source: 'qr', createdAt: minute - 60_000 })])).toBe(0);
    // Bài nộp tại máy giữ giờ đầy đủ: trước lúc giao thì không tính
    expect(submittedCount(given, [row({ createdAt: minute })])).toBe(0);
  });

  it('không tính lớp khác, bài khác, nộp trước lúc giao, bài mẫu, bài bị từ chối', () => {
    expect(submittedCount(saved, [
      row({ classCode: '10A2' }),
      row({ pluginId: 'khac' }),
      row({ createdAt: 999 }),
      row({ source: 'seed' }),
      row({ serverRejected: ['x'] })
    ])).toBe(0);
  });
});
