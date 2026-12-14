/**
 * utils/teachers.ts — Tài khoản giáo viên trên máy này (localStorage `atomix_teachers`).
 * Đầu vào: danh sách tài khoản + bài nộp. Đầu ra: kiểm tra hợp lệ, phạm vi môn/lớp của từng giáo viên,
 * thẻ tổng hợp Môn → Lớp. Đây là cách sắp xếp cho gọn, không phải lớp bảo mật.
 */
import { mean } from '../engines/statistics';
import type { SubjectId, SubmissionRecord } from '../types/lab';
import { isValidPinFormat } from './cryptoPin';
import { validateClass, normalizeClass } from './userProfile';

export const TEACHERS_KEY = 'atomix_teachers';

export const SUBJECT_LABEL: Record<SubjectId, string> = { physics: 'Vật lí', chemistry: 'Hóa học', biology: 'Sinh học' };
export const SUBJECT_IDS: SubjectId[] = ['physics', 'chemistry', 'biology'];

export interface TeacherAccount {
  id: string;
  name: string;
  pinHash: string;
  subjects: SubjectId[];
  /** Rỗng = phụ trách mọi lớp */
  classes: string[];
}

export interface TeacherInput {
  name: string;
  pin: string;
  subjects: SubjectId[];
  classes: string;
}

export type SubjectOf = (pluginId: string) => SubjectId | undefined;
type ScopedRow = Pick<SubmissionRecord, 'classCode' | 'pluginId'>;
type CardRow = ScopedRow & Pick<SubmissionRecord, 'score' | 'flags' | 'serverRejected'>;

export interface ClassCard {
  classCode: string;
  count: number;
  average: number | null;
  flagged: number;
}

const splitClasses = (raw: string): string[] =>
  raw.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);

/** "10a1, 10 t1" → ['10A1', '10T1'] (bỏ trùng) */
export function parseClasses(raw: string): string[] {
  return [...new Set(splitClasses(raw).map((c) => normalizeClass(c)).filter(Boolean))];
}

/** Câu báo lỗi tiếng Việt, hoặc null nếu hợp lệ. `editingId` khác rỗng = đang sửa (PIN để trống = giữ nguyên). */
export function validateTeacher(input: TeacherInput, others: TeacherAccount[], pinIsAdmin: boolean, editingId?: string): string | null {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (name.length < 2) return 'Hãy nhập tên giáo viên.';
  if (others.some((t) => t.id !== editingId && t.name.toLocaleLowerCase('vi-VN') === name.toLocaleLowerCase('vi-VN')))
    return 'Tên này đã có — hãy thêm họ hoặc môn để phân biệt.';
  if (!(editingId && !input.pin) && !isValidPinFormat(input.pin)) return 'Mã PIN gồm 4–8 chữ số.';
  if (pinIsAdmin) return 'Mã PIN trùng với PIN quản trị — hãy chọn mã khác.';
  if (input.subjects.length === 0) return 'Chọn ít nhất một môn.';
  const bad = splitClasses(input.classes).find((c) => validateClass(c) !== null);
  if (bad) return `Lớp "${normalizeClass(bad) || bad}" chưa đúng (ví dụ 10A1, 10T2).`;
  return null;
}

export function loadTeachers(): TeacherAccount[] {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(TEACHERS_KEY) : null;
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    return (v as Array<Partial<TeacherAccount>>).filter(
      (t): t is TeacherAccount =>
        !!t && typeof t.id === 'string' && typeof t.name === 'string' && typeof t.pinHash === 'string' && Array.isArray(t.subjects) && Array.isArray(t.classes)
    );
  } catch {
    return [];
  }
}

/** true nếu lưu được */
export function saveTeachers(list: TeacherAccount[]): boolean {
  try {
    localStorage.setItem(TEACHERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Chia danh sách bài thành nhóm môn Lí → Hóa → Sinh (giữ thứ tự bài trong nhóm, bỏ nhóm rỗng) */
export function groupBySubject<T extends { subject: SubjectId }>(list: T[]): Array<{ subject: SubjectId; label: string; items: T[] }> {
  return SUBJECT_IDS.map((subject) => ({ subject, label: SUBJECT_LABEL[subject], items: list.filter((x) => x.subject === subject) })).filter((g) => g.items.length > 0);
}

/** teacher = null là quản trị (thấy tất cả) */
export function inTeacherScope(r: ScopedRow, teacher: TeacherAccount | null, subjectOf: SubjectOf): boolean {
  if (!teacher) return true;
  const subject = subjectOf(r.pluginId);
  if (!subject || !teacher.subjects.includes(subject)) return false;
  return teacher.classes.length === 0 || teacher.classes.includes(r.classCode);
}

/** Thẻ Môn → Lớp. Lớp giáo viên phụ trách vẫn hiện dù chưa có bài; bài bị máy chủ từ chối không tính. */
export function classCards(rows: CardRow[], teacher: TeacherAccount | null, subjectOf: SubjectOf): Array<{ subject: SubjectId; cards: ClassCard[] }> {
  const scoped = rows.filter((r) => !r.serverRejected?.length && inTeacherScope(r, teacher, subjectOf));
  return SUBJECT_IDS.filter((s) => (teacher ? teacher.subjects.includes(s) : scoped.some((r) => subjectOf(r.pluginId) === s))).map((subject) => {
    const mine = scoped.filter((r) => subjectOf(r.pluginId) === subject);
    const classes = [...new Set([...(teacher?.classes ?? []), ...mine.map((r) => r.classCode)])].sort();
    return {
      subject,
      cards: classes.map((classCode) => {
        const list = mine.filter((r) => r.classCode === classCode);
        return {
          classCode,
          count: list.length,
          average: list.length ? mean(list.map((r) => r.score)) : null,
          flagged: list.filter((r) => (r.flags?.length ?? 0) > 0).length
        };
      })
    };
  });
}

const plain = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();

/** Tìm theo tên (không phân biệt dấu) hoặc mã học sinh; ô trống = khớp hết */
export function matchStudent(r: { studentName: string; studentCode: string }, query: string): boolean {
  const text = plain(query);
  return !text || plain(r.studentName).includes(text) || plain(r.studentCode).includes(text);
}
