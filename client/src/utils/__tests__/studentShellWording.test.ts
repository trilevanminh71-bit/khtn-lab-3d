import { describe, expect, it } from 'vitest';
import { translateToEnglish } from '../../i18n/translate';

describe('chữ ở khung học sinh khi chọn tiếng Anh', () => {
  it('nhãn nút tài khoản được dịch, tên học sinh giữ nguyên', () => {
    expect(translateToEnglish('Tài khoản: Nguyễn Văn An • 10A1')).toBe('Account: Nguyễn Văn An • 10A1');
    expect(translateToEnglish('Tài khoản: GV: Trần Thị Bình')).toBe('Account: GV: Trần Thị Bình');
  });

  it('câu đáp án trên phiếu có bản tiếng Anh', () => {
    expect(translateToEnglish('— Đáp án đúng cho bộ số của em:')).toBe('— Correct answer for your numbers:');
  });
});
