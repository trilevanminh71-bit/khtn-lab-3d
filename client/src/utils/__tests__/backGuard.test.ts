import { describe, expect, it } from 'vitest';
import { backStep } from '../backGuard';

const idle = { dialog: false, modal: false, tutor: false, sheet: false };

describe('backStep — nút lùi làm gì', () => {
  it('đóng lớp đang ở trên cùng trước, mỗi lần một lớp', () => {
    expect(backStep({ dialog: true, modal: true, tutor: true, sheet: true })).toBe('dialog');
    expect(backStep({ ...idle, modal: true, tutor: true })).toBe('modal');
    expect(backStep({ ...idle, tutor: true, sheet: true })).toBe('tutor');
    expect(backStep({ ...idle, sheet: true })).toBe('sheet');
  });

  it('không còn gì để đóng thì hỏi trước khi ra sảnh', () => {
    expect(backStep(idle)).toBe('ask');
  });
});
