/**
 * utils/recentStudents.ts — Tài khoản học sinh đã đăng nhập gần đây trên máy này (localStorage
 * `atomix_recent_students`), để bấm một chạm là vào lại. Đầu vào: hồ sơ vừa đăng nhập. Đầu ra: tối đa 4 hồ sơ,
 * mới nhất trước. Đăng xuất không xóa danh sách; em nào muốn ẩn tên thì bấm nút × ở sảnh.
 */
import type { StudentProfile } from './userProfile';

export const RECENT_KEY = 'atomix_recent_students';
const MAX = 4;

const same = (a: StudentProfile, b: StudentProfile): boolean => a.classCode === b.classCode && a.studentCode === b.studentCode;

export function addRecent(list: StudentProfile[], p: StudentProfile): StudentProfile[] {
  return [p, ...list.filter((x) => !same(x, p))].slice(0, MAX);
}

export function removeRecent(list: StudentProfile[], p: StudentProfile): StudentProfile[] {
  return list.filter((x) => !same(x, p));
}

export function loadRecent(): StudentProfile[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return (raw as Array<Partial<StudentProfile>>)
      .filter((x): x is StudentProfile => x?.role === 'student' && typeof x.name === 'string' && typeof x.classCode === 'string' && typeof x.studentCode === 'string')
      .slice(0, MAX);
  } catch {
    return [];
  }
}

export function saveRecent(list: StudentProfile[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* trình duyệt chặn bộ nhớ — bỏ qua danh sách gần đây */
  }
}
