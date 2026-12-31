/**
 * utils/assignment.ts — GIAO BÀI không cần máy chủ: bài được giao nằm trọn trong đường link `#giao=…` (và mã QR).
 * Đầu vào : mã bài ổn định (id), lớp, hạn nộp (không bắt buộc), lời dặn ngắn (không bắt buộc). Không có tên học sinh,
 *           PIN hay khóa nào. Phần sau dấu # không gửi lên máy chủ nên app đã cài vẫn mở được khi mất mạng.
 * Đầu ra  : link; chiều đọc coi link là dữ liệu KHÔNG tin cậy: sai độ dài / kí tự / định dạng → null cả link.
 * Hạn nộp chỉ để nhắc, không chặn làm bài hay nộp bài.
 */
import { fromB64Url, toB64Url } from './base64url';
import { normalizeClass, validateClass } from './userProfile';

export interface Assignment {
  pluginId: string;
  classCode: string;
  /** 'YYYY-MM-DD' hoặc '' (không đặt hạn) */
  due: string;
  /** Lời dặn một dòng, hoặc '' */
  note: string;
}

export const ASSIGN_PREFIX = 'giao=';
export const NOTE_MAX = 200;
/** Dài hơn mức này chắc chắn không phải link do ứng dụng tạo (lời dặn 200 chữ có dấu chỉ khoảng 1000 kí tự) */
const CODE_MAX = 1400;
/** Cùng khuôn với mã bài của pluginValidator */
const PLUGIN_ID = /^[a-z0-9-]{3,60}$/;
/** Kí tự điều khiển, kí tự ẩn và kí tự đảo chiều chữ (dùng để giả mạo nội dung hiển thị) */
const HIDDEN = /[\u0000-\u001F\u007F-\u009F\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF\uFFFD]|\p{Cs}/gu;

/** Lời dặn giáo viên gõ → một dòng sạch, tối đa NOTE_MAX (không xé đôi biểu tượng) */
export function cleanNote(raw: string): string {
  const line = raw.replace(/[\r\n\t\u2028\u2029]+/g, ' ').replace(HIDDEN, '').replace(/\s+/g, ' ').trim();
  let out = '';
  for (const ch of line) {
    if (out.length + ch.length > NOTE_MAX) break;
    out += ch;
  }
  return out.trim();
}

/** Ngày có thật, dạng YYYY-MM-DD */
export function isDueDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const at = new Date(y, mo - 1, d);
  return y >= 2020 && y <= 2100 && at.getMonth() === mo - 1 && at.getDate() === d;
}

export function encodeAssignment(a: Assignment): string {
  return toB64Url(JSON.stringify({ v: 1, b: a.pluginId, l: a.classCode, h: a.due, n: a.note }));
}

export function decodeAssignment(code: string): Assignment | null {
  if (!code || code.length > CODE_MAX) return null;
  try {
    const raw: unknown = JSON.parse(fromB64Url(code));
    if (!raw || typeof raw !== 'object') return null;
    const { v, b, l, h, n } = raw as Record<string, unknown>;
    if (v !== 1 || typeof b !== 'string' || typeof l !== 'string' || typeof h !== 'string' || typeof n !== 'string') return null;
    if (!PLUGIN_ID.test(b) || l.length > 10 || validateClass(l) !== null) return null;
    if (h !== '' && !isDueDate(h)) return null;
    if (n.length > NOTE_MAX || n.search(HIDDEN) >= 0) return null;
    return { pluginId: b, classCode: normalizeClass(l), due: h, note: n };
  } catch {
    return null;
  }
}

/** Mã giao bài trong phần # của địa chỉ; null nếu địa chỉ không phải link giao bài */
export function assignmentCodeFrom(hash: string): string | null {
  return hash.startsWith(`#${ASSIGN_PREFIX}`) ? hash.slice(ASSIGN_PREFIX.length + 1) : null;
}

/** Địa chỉ trang học sinh suy từ địa chỉ đang mở (giáo viên có thể đang ở /giao-vien) */
export function studentBaseUrl(href: string): string {
  const u = new URL(href);
  u.hash = '';
  u.search = '';
  u.pathname = u.pathname.replace(/giao-vien\/?$/i, '').replace(/index\.html$/i, '');
  return u.toString();
}

export function assignmentUrl(a: Assignment, base: string): string {
  return `${base}#${ASSIGN_PREFIX}${encodeAssignment(a)}`;
}

export type DueState = 'none' | 'ok' | 'today' | 'overdue';

/** So theo ngày trên máy: hết ngày hạn mới tính là quá hạn */
export function dueState(due: string, now = Date.now()): DueState {
  if (!due) return 'none';
  const d = new Date(now);
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return due === today ? 'today' : due < today ? 'overdue' : 'ok';
}

export function formatDue(due: string): string {
  return due.split('-').reverse().join('/');
}
