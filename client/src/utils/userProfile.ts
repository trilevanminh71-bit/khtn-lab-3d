/**
 * utils/userProfile.ts — Hồ sơ người dùng đăng nhập (localStorage key `atomix_user_profile`).
 * Đầu vào: họ tên / lớp / mã HS (học sinh) hoặc tên giáo viên. Đầu ra: hồ sơ đã chuẩn hóa + lỗi kiểm tra tiếng Việt.
 * Ý nghĩa: định danh học sinh để sinh bộ thông số riêng và tự điền Phiếu báo cáo A4; giáo viên chỉ lưu tên hiển thị
 * (mã PIN KHÔNG bao giờ được lưu ở đây — vẫn kiểm tra bằng băm SHA-256 của Cổng giáo viên).
 */
import { sanitizeCode } from './qrSyncCodec';
import { hashString } from './randomizer';

export const PROFILE_KEY = 'atomix_user_profile';

export interface StudentProfile {
  role: 'student';
  name: string;
  classCode: string;
  studentCode: string;
  /** true khi mã HS do hệ thống tự sinh (học sinh để trống) */
  autoCode: boolean;
  savedAt: number;
}

export interface TeacherProfile {
  role: 'teacher';
  name: string;
  /** Trống = quản trị; có giá trị = tài khoản giáo viên (utils/teachers.ts) */
  teacherId?: string;
  savedAt: number;
}

export type UserProfile = StudentProfile | TeacherProfile;

/** Gợi ý lớp nhanh (khối 10) */
export const CLASS_SUGGESTIONS = ['10A1', '10A2', '10A3', '10T1', '10T2', '10D1'];

const VOWELS = /[aeiouy]/;

/** Bỏ dấu tiếng Việt để kiểm tra cấu trúc chữ */
function plain(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
}

/** Chuẩn hóa họ tên: gộp khoảng trắng, viết hoa chữ cái đầu mỗi từ */
export function normalizeName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w ? w.charAt(0).toLocaleUpperCase('vi-VN') + w.slice(1).toLocaleLowerCase('vi-VN') : w))
    .join(' ');
}

/** Kiểm tra họ tên học sinh; trả về câu báo lỗi tiếng Việt hoặc null nếu hợp lệ */
export function validateStudentName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return 'Em hãy nhập họ và tên.';
  if (name.length < 2) return 'Họ tên quá ngắn.';
  if (name.length > 50) return 'Họ tên quá dài (tối đa 50 ký tự).';
  if (!/^[\p{L}\s.'-]+$/u.test(name)) return 'Họ tên chỉ gồm chữ cái và khoảng trắng (không dùng số hay ký hiệu).';
  const words = name.split(' ');
  if (words.some((w) => /(.)\1{2,}/u.test(plain(w)))) return 'Họ tên có ký tự lặp bất thường — em kiểm tra lại nhé.';
  if (words.some((w) => plain(w).replace(/[^a-z]/g, '').length > 10 || !VOWELS.test(plain(w))))
    return 'Họ tên có vẻ chưa đúng — hãy nhập tên thật, có dấu tiếng Việt.';
  return null;
}

/** Chuẩn hóa mã lớp: chữ in hoa, không dấu, không khoảng trắng (vd. "10 a1" → "10A1") */
export function normalizeClass(raw: string): string {
  return sanitizeCode(raw).replace(/-/g, '').slice(0, 8);
}

export function validateClass(raw: string): string | null {
  const c = normalizeClass(raw);
  if (!c) return 'Em hãy nhập lớp (ví dụ 10A1).';
  if (!/^\d{1,2}[A-Z][A-Z0-9]{0,5}$/.test(c)) return 'Lớp gồm số khối và tên lớp, ví dụ 10A1, 10T2.';
  return null;
}

/** Mã HS tự sinh, ổn định theo họ tên + lớp (đăng nhập lại vẫn ra cùng mã → cùng bộ thông số ẩn) */
export function autoStudentCode(name: string, classCode: string): string {
  const h = hashString(`${plain(normalizeName(name))}|${normalizeClass(classCode)}`);
  return 'HS' + h.toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

export function buildStudentProfile(name: string, classCode: string, code: string, now = Date.now()): StudentProfile {
  const cls = normalizeClass(classCode);
  const typed = sanitizeCode(code);
  return {
    role: 'student',
    name: normalizeName(name),
    classCode: cls,
    studentCode: typed || autoStudentCode(name, cls),
    autoCode: !typed,
    savedAt: now
  };
}

export function buildTeacherProfile(name: string, now = Date.now(), teacherId?: string): TeacherProfile {
  return { role: 'teacher', name: normalizeName(name).slice(0, 40) || 'Giáo viên', savedAt: now, ...(teacherId ? { teacherId } : {}) };
}

function isProfile(v: unknown): v is UserProfile {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  if (o.role === 'teacher') return typeof o.name === 'string';
  return (
    o.role === 'student' &&
    typeof o.name === 'string' &&
    typeof o.classCode === 'string' &&
    typeof o.studentCode === 'string'
  );
}

export function loadProfile(): UserProfile | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(PROFILE_KEY) : null;
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    return isProfile(v) ? v : null;
  } catch {
    return null;
  }
}

export function saveProfile(p: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* bộ nhớ trình duyệt bị chặn — vẫn dùng được trong phiên hiện tại */
  }
}

export function clearProfile(): void {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* bỏ qua */
  }
}

/** Nhãn huy hiệu trên thanh trên cùng */
export function profileBadge(p: UserProfile | null, wrap: (s: string) => string = (s) => s): string {
  if (!p) return 'Đăng nhập';
  return p.role === 'teacher' ? `GV: ${wrap(p.name)}` : `${wrap(p.name)} • ${wrap(p.classCode)}`;
}
