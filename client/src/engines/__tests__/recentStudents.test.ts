import { describe, expect, it } from 'vitest';
import { addRecent, removeRecent } from '../../utils/recentStudents';
import type { StudentProfile } from '../../utils/userProfile';

const p = (studentCode: string, name = studentCode): StudentProfile => ({ role: 'student', name, classCode: '10A1', studentCode, autoCode: false, savedAt: 1 });

describe('recentStudents', () => {
  it('mới nhất đứng đầu, không trùng lớp + mã HS, tối đa 4', () => {
    let list: StudentProfile[] = [];
    for (const c of ['A', 'B', 'C', 'D', 'E']) list = addRecent(list, p(c));
    list = addRecent(list, p('C', 'Tên mới'));
    expect(list.map((x) => x.studentCode)).toEqual(['C', 'E', 'D', 'B']);
    expect(list[0].name).toBe('Tên mới');
  });
  it('removeRecent bỏ đúng tài khoản', () => {
    expect(removeRecent([p('A'), p('B')], p('A')).map((x) => x.studentCode)).toEqual(['B']);
  });
});
