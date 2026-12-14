/** Kiểm thử tài khoản giáo viên: chuẩn hóa lớp, kiểm tra hợp lệ, phạm vi môn/lớp, thẻ tổng hợp. */
import { describe, expect, it } from 'vitest';
import { classCards, groupBySubject, inTeacherScope, matchStudent, parseClasses, validateTeacher, type TeacherAccount } from '../../utils/teachers';
import type { SubjectId } from '../../types/lab';

const subjectOf = (id: string): SubjectId | undefined => ({ p: 'physics', c: 'chemistry' }) [id] as SubjectId | undefined;
const lan: TeacherAccount = { id: 't1', name: 'Cô Lan', pinHash: 'x', subjects: ['physics'], classes: ['10A1', '10T1'] };
const row = (classCode: string, pluginId: string, score = 80, flags?: string[]) => ({ classCode, pluginId, score, flags, source: 'local' as const });

describe('Tài khoản giáo viên', () => {
  it('chuẩn hóa danh sách lớp, bỏ trùng', () => {
    expect(parseClasses('10a1, 10 t1; 10A1\n')).toEqual(['10A1', '10T1']);
    expect(parseClasses('  ')).toEqual([]);
  });

  it('kiểm tra tên, PIN, môn, lớp', () => {
    const ok = { name: 'Thầy Minh', pin: '1234', subjects: ['chemistry' as const], classes: '10A2' };
    expect(validateTeacher(ok, [lan], false)).toBeNull();
    expect(validateTeacher({ ...ok, name: ' ' }, [], false)).toMatch(/tên/);
    expect(validateTeacher({ ...ok, name: 'cô lan' }, [lan], false)).toMatch(/đã có/);
    expect(validateTeacher({ ...ok, name: 'Cô Lan' }, [lan], false, 't1')).toBeNull();
    expect(validateTeacher({ ...ok, pin: '12' }, [], false)).toMatch(/PIN/);
    expect(validateTeacher({ ...ok, pin: '' }, [lan], false, 't1')).toBeNull(); // sửa: để trống = giữ PIN cũ
    expect(validateTeacher(ok, [], true)).toMatch(/quản trị/);
    expect(validateTeacher({ ...ok, subjects: [] }, [], false)).toMatch(/môn/);
    expect(validateTeacher({ ...ok, classes: 'abc' }, [], false)).toMatch(/ABC/);
  });

  it('phạm vi = đúng môn và đúng lớp; lớp để trống = mọi lớp; quản trị thấy hết', () => {
    expect(inTeacherScope(row('10A1', 'p'), lan, subjectOf)).toBe(true);
    expect(inTeacherScope(row('10A1', 'c'), lan, subjectOf)).toBe(false);
    expect(inTeacherScope(row('10A9', 'p'), lan, subjectOf)).toBe(false);
    expect(inTeacherScope(row('10A9', 'p'), { ...lan, classes: [] }, subjectOf)).toBe(true);
    expect(inTeacherScope(row('10A9', 'khac'), lan, subjectOf)).toBe(false);
    expect(inTeacherScope(row('10A9', 'khac'), null, subjectOf)).toBe(true);
  });

  it('thẻ Môn → Lớp: gồm cả lớp chưa có bài, đếm bài nghi vấn', () => {
    const groups = classCards([row('10A1', 'p', 60), row('10A1', 'p', 80, ['fast'])], lan, subjectOf);
    expect(groups).toEqual([
      {
        subject: 'physics',
        cards: [
          { classCode: '10A1', count: 2, average: 70, flagged: 1 },
          { classCode: '10T1', count: 0, average: null, flagged: 0 }
        ]
      }
    ]);
    const admin = classCards([row('10A2', 'c')], null, subjectOf);
    expect(admin.map((g) => g.subject)).toEqual(['chemistry']);
  });

  it('chia danh sách bài thành nhóm môn theo thứ tự Lí → Hóa → Sinh, bỏ nhóm rỗng', () => {
    const list = [{ id: 1, subject: 'biology' as const }, { id: 2, subject: 'physics' as const }, { id: 3, subject: 'biology' as const }];
    expect(groupBySubject(list).map((g) => [g.label, g.items.map((x) => x.id)])).toEqual([
      ['Vật lí', [2]],
      ['Sinh học', [1, 3]]
    ]);
  });

  it('tìm học sinh không phân biệt dấu, theo tên hoặc mã', () => {
    const r = { studentName: 'Đỗ Thị Ánh', studentCode: 'HS07' };
    expect(matchStudent(r, 'do thi anh')).toBe(true);
    expect(matchStudent(r, 'hs07')).toBe(true);
    expect(matchStudent(r, '  ')).toBe(true);
    expect(matchStudent(r, 'minh')).toBe(false);
  });
});
