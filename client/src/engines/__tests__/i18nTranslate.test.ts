/**
 * Kiểm thử bộ dịch giao diện VI → EN (i18n/translate.ts): trùng khít, chỗ trống {n}, giữ khoảng trắng,
 * không dịch nhầm chuỗi lạ, và từ điển giữ đúng các chỗ {n}.
 */
import { describe, expect, it } from 'vitest';
import { translateToEnglish, hasEnglish } from '../../i18n/translate';
import { EN_DICTIONARY } from '../../i18n/enDictionary';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

describe('translateToEnglish', () => {
  it('dịch chuỗi trùng khít và giữ khoảng trắng đầu/cuối', () => {
    expect(translateToEnglish('Nộp bài')).toBe('Submit');
    expect(translateToEnglish('  Đăng xuất ')).toBe('  Sign out ');
  });

  it('dịch mẫu có số và dịch tiếp phần điền vào', () => {
    expect(translateToEnglish('Đã ghi lần 3 vào bảng.')).toBe('Recorded trial 3 in the table.');
    expect(translateToEnglish('Đã mở lại bài "Bài 9 – Quan sát tế bào".')).toBe('Reopened lesson "Lesson 9 – Cell observation".');
  });

  it('giữ nguyên chuỗi không có trong từ điển và chuỗi không phải tiếng Việt', () => {
    expect(translateToEnglish('Nguyễn Thị Hoa')).toBe('Nguyễn Thị Hoa');
    expect(translateToEnglish('9,76 m/s²')).toBe('9,76 m/s²');
    expect(hasEnglish('Một câu chưa từng có trong từ điển')).toBe(false);
  });

  it('mẫu quá ngắn không dịch nhầm câu tiếng Việt lạ', () => {
    // "Đo {0}" chỉ áp dụng khi phần sau dịch được hoặc không phải chữ tiếng Việt
    expect(translateToEnglish('Đo xong rồi hả')).toBe('Đo xong rồi hả');
  });

  it('mọi mục từ điển giữ đúng các chỗ {n}', () => {
    for (const [vi, en] of Object.entries(EN_DICTIONARY)) {
      const a = (vi.match(/\{\d+\}/g) ?? []).sort().join();
      const b = (en.match(/\{\d+\}/g) ?? []).sort().join();
      expect(b, vi).toBe(a);
    }
  });

  it('tên ngắn của cả 24 bài mặc định đều có bản tiếng Anh', () => {
    const missing = BUILTIN_PLUGINS.filter((p) => !hasEnglish(p.shortTitle)).map((p) => p.shortTitle);
    expect(missing).toEqual([]);
  });
});

describe('nhãn 3D trên canvas', () => {
  it('nhãn hai xe của bài va chạm có bản tiếng Anh', () => {
    expect(translateToEnglish('Xe 1')).toBe('Cart 1');
    expect(translateToEnglish('Xe 2')).toBe('Cart 2');
  });
});
