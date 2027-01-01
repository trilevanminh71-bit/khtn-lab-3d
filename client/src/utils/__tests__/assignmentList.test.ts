import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASSIGNMENTS_KEY, addAssignment, loadAssignments, removeAssignment, submittedCount, submittedSince, type SavedAssignment } from '../assignmentList';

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

describe('submittedSince — thẻ "Đã nộp" của học sinh', () => {
  const given = { ...BASE, issued: 5 * 3_600_000 };
  const mine = (over: Partial<{ pluginId: string; classCode: string; createdAt: number; source: 'seed' | 'qr' | 'lan' | 'local'; serverRejected: string[] }> = {}) => ({
    pluginId: BASE.pluginId, classCode: '10A1', createdAt: 6 * 3_600_000, source: 'local' as const, ...over
  });

  it('bài nộp từ lúc giao trở đi thì báo lần gần nhất', () => {
    expect(submittedSince(given, [mine({ createdAt: 6 * 3_600_000 }), mine({ createdAt: 7 * 3_600_000 })])).toBe(7 * 3_600_000);
    expect(submittedSince(given, [mine({ createdAt: given.issued })])).toBe(given.issued);
  });

  it('bài nộp trước lúc giao, bài khác, lớp khác, bài mẫu, bài bị từ chối thì không tính', () => {
    expect(submittedSince(given, [mine({ createdAt: given.issued - 1 })])).toBeNull();
    expect(submittedSince(given, [mine({ pluginId: 'vl10-gia-toc-roi-tu-do' }), mine({ classCode: '10A2' }), mine({ source: 'seed' }), mine({ serverRejected: ['x'] })])).toBeNull();
    expect(submittedSince(given, [])).toBeNull();
  });

  it('link không ghi mốc giao thì không khẳng định đã nộp, dù có bài nộp', () => {
    expect(submittedSince(BASE, [mine()])).toBeNull();
  });
});
