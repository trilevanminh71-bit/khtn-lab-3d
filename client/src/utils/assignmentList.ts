/**
 * utils/assignmentList.ts — Danh sách bài giáo viên đã giao, lưu trên máy này (localStorage), và số học sinh của lớp đã
 * nộp kể từ lúc giao, đếm từ bài nộp ĐANG CÓ TRÊN MÁY (nộp tại máy, quét QR, đồng bộ mạng LAN).
 * Đầu vào: bài được giao, bài nộp. Đầu ra: danh sách (mới trước) và số học sinh.
 */
import { decodeAssignment, encodeAssignment, type Assignment } from './assignment';
import type { SubmissionRecord } from '../types/lab';

export interface SavedAssignment extends Assignment {
  id: string;
  createdAt: number;
  /** Trống = tài khoản quản trị giao */
  teacherId?: string;
}

export const ASSIGNMENTS_KEY = 'atomix_assignments';
const MAX_SAVED = 100;

const isSaved = (x: unknown): x is SavedAssignment => {
  if (!x || typeof x !== 'object') return false;
  const a = x as Partial<SavedAssignment>;
  return (
    typeof a.id === 'string' && typeof a.createdAt === 'number' && Number.isFinite(a.createdAt) &&
    (a.teacherId === undefined || typeof a.teacherId === 'string') &&
    typeof a.pluginId === 'string' && typeof a.classCode === 'string' && typeof a.due === 'string' && typeof a.note === 'string' &&
    decodeAssignment(encodeAssignment(a as Assignment)) !== null
  );
};

export function loadAssignments(): SavedAssignment[] {
  try {
    const arr: unknown = JSON.parse(localStorage.getItem(ASSIGNMENTS_KEY) ?? '[]');
    return Array.isArray(arr) ? arr.filter(isSaved) : [];
  } catch {
    return [];
  }
}

function save(list: SavedAssignment[]): void {
  try {
    localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(list));
  } catch {
    /* trình duyệt chặn bộ nhớ: người gọi đọc lại danh sách để biết */
  }
}

/** Giao lại y hệt (cùng bài, lớp, hạn, lời dặn) → đưa lên đầu và giữ mốc giao cũ để không mất số đã đếm */
export function addAssignment(a: Assignment, teacherId?: string, now = Date.now()): SavedAssignment[] {
  const list = loadAssignments();
  const same = list.find((x) => x.teacherId === teacherId && encodeAssignment(x) === encodeAssignment(a));
  const entry: SavedAssignment = same ?? { ...a, id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, createdAt: now, ...(teacherId ? { teacherId } : {}) };
  const next = [entry, ...list.filter((x) => x.id !== entry.id)].slice(0, MAX_SAVED);
  save(next);
  return next;
}

export function removeAssignment(id: string): SavedAssignment[] {
  const next = loadAssignments().filter((x) => x.id !== id);
  save(next);
  return next;
}

type Row = Pick<SubmissionRecord, 'pluginId' | 'classCode' | 'studentCode' | 'createdAt' | 'source' | 'serverRejected'>;

export function submittedCount(a: SavedAssignment, rows: Row[]): number {
  // Phiếu QR chỉ chở giờ nộp đến phút (cắt xuống) → bài thu bằng QR so với mốc giao đã cắt cùng kiểu
  const since = (r: Row): number => (r.source === 'qr' ? Math.floor(a.createdAt / 60_000) * 60_000 : a.createdAt);
  const students = rows.filter((r) => r.pluginId === a.pluginId && r.classCode === a.classCode && r.createdAt >= since(r) && r.source !== 'seed' && !r.serverRejected?.length);
  return new Set(students.map((r) => r.studentCode)).size;
}

type OwnRow = Pick<SubmissionRecord, 'pluginId' | 'classCode' | 'createdAt' | 'source' | 'serverRejected'>;

/**
 * Lần nộp gần nhất của MỘT học sinh cho bài được giao, chỉ tính bài nộp từ lúc giao trở đi (cùng cách đếm của giáo viên,
 * không tính bài mẫu và bài bị từ chối). Link không ghi mốc giao → null: không đoán được thì không báo "đã nộp".
 */
export function submittedSince(a: Assignment, rows: OwnRow[]): number | null {
  const since = a.issued;
  if (since === undefined) return null;
  const mine = rows.filter((r) => r.pluginId === a.pluginId && r.classCode === a.classCode && r.createdAt >= since && r.source !== 'seed' && !r.serverRejected?.length);
  return mine.length ? Math.max(...mine.map((r) => r.createdAt)) : null;
}
