/**
 * Kiểm thử hồ sơ đăng nhập (atomix_user_profile): kiểm tra họ tên chống ký tự rác, chuẩn hóa lớp,
 * mã HS tự sinh ổn định, và đồng bộ sang phiên học sinh mà Phiếu báo cáo A4 đọc (Học sinh / Lớp / Mã HS).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  autoStudentCode,
  buildStudentProfile,
  buildTeacherProfile,
  normalizeClass,
  normalizeName,
  profileBadge,
  PROFILE_KEY,
  validateClass,
  validateStudentName
} from '../../utils/userProfile';

// localStorage tối giản cho môi trường node
const mem = new Map<string, string>();
beforeAll(() => {
  const ls = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() {
      return mem.size;
    }
  };
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
});

describe('Họ tên học sinh', () => {
  it('nhận tên tiếng Việt có dấu, chuẩn hóa viết hoa', () => {
    expect(validateStudentName('Nguyễn Văn An')).toBeNull();
    expect(validateStudentName('  trần   thị   ngọc   ánh ')).toBeNull();
    expect(normalizeName('  trần   thị   ngọc   ánh ')).toBe('Trần Thị Ngọc Ánh');
    expect(validateStudentName('Đặng Lê Nguyên Vũ')).toBeNull();
  });
  it('chặn rỗng, số, ký hiệu và chuỗi rác', () => {
    expect(validateStudentName('   ')).toMatch(/nhập họ và tên/);
    expect(validateStudentName('a')).toMatch(/ngắn/);
    expect(validateStudentName('An123')).toMatch(/chữ cái/);
    expect(validateStudentName('@@##')).toMatch(/chữ cái/);
    expect(validateStudentName('aaaa bbbb')).toMatch(/lặp/);
    expect(validateStudentName('xkcd qwrtz')).not.toBeNull();
    expect(validateStudentName('asdfghjklqwe')).not.toBeNull();
  });
});

describe('Lớp và mã học sinh', () => {
  it('chuẩn hóa và kiểm tra lớp', () => {
    expect(normalizeClass(' 10 a1 ')).toBe('10A1');
    expect(validateClass('10t2')).toBeNull();
    expect(validateClass('')).toMatch(/nhập lớp/);
    expect(validateClass('abc')).toMatch(/ví dụ/);
  });
  it('tự sinh mã HS ngắn, ổn định theo tên + lớp', () => {
    const a = autoStudentCode('Nguyễn Văn An', '10A1');
    expect(a).toMatch(/^HS[0-9A-Z]{4}$/);
    expect(autoStudentCode('  nguyễn  văn an', '10 a1')).toBe(a);
    expect(autoStudentCode('Nguyễn Văn An', '10A2')).not.toBe(a);
    const p = buildStudentProfile('nguyễn văn an', '10a1', '');
    expect(p).toMatchObject({
      role: 'student',
      name: 'Nguyễn Văn An',
      classCode: '10A1',
      studentCode: a,
      autoCode: true
    });
    expect(buildStudentProfile('An Bình', '10A1', 'hs-07').studentCode).toBe('HS-07');
  });
  it('huy hiệu trên thanh trên cùng', () => {
    expect(profileBadge(buildStudentProfile('Lê Minh', '10T2', 'HS9'))).toBe('Lê Minh · 10T2');
    expect(profileBadge(buildTeacherProfile('cô lan'))).toBe('GV: Cô Lan');
    expect(profileBadge(buildTeacherProfile(''))).toBe('GV: Giáo viên');
    expect(profileBadge(null)).toBe('Đăng nhập');
  });
});

describe('Đăng nhập → phiên học sinh (Phiếu báo cáo A4)', () => {
  it('lưu atomix_user_profile và đồng bộ Học sinh / Lớp / Mã HS', async () => {
    const { useLabStore } = await import('../../store/useLabStore');
    const st = useLabStore.getState;
    expect(st().loginOpen).toBe(true); // chưa có hồ sơ → hiện hộp đăng nhập
    st().loginStudent(buildStudentProfile('Nguyễn Minh An', '10A1', 'HS07'));
    expect(JSON.parse(mem.get(PROFILE_KEY) ?? '{}')).toMatchObject({
      role: 'student',
      name: 'Nguyễn Minh An',
      classCode: '10A1',
      studentCode: 'HS07'
    });
    expect(st().session).toMatchObject({ studentName: 'Nguyễn Minh An', classCode: '10A1', studentCode: 'HS07' });
    expect(st().loginOpen).toBe(false);
    // Giáo viên: không lưu PIN, mở thẳng Cổng giáo viên
    st().loginTeacher(buildTeacherProfile('Cô Lan'));
    expect(st().modal).toBe('teacher');
    expect(st().isPinSessionValid()).toBe(true);
    expect(mem.get(PROFILE_KEY)).not.toMatch(/pin/i);
    // Đăng xuất: xóa hồ sơ, khóa lại Cổng giáo viên
    st().logout();
    expect(mem.has(PROFILE_KEY)).toBe(false);
    expect(st().session).toBeNull();
    expect(st().isPinSessionValid()).toBe(false);
    expect(st().modal).toBeNull();
    expect(st().loginOpen).toBe(true);
  });
});
