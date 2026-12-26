/** P9 – Bài 15: bước 1 phải chỉ đúng vật chạm được (đồng hồ hiện số), vì máy bơm trong cảnh không bấm được */
import { describe, expect, it } from 'vitest';
import { lesson } from './physicsTestKit';

const newton = lesson('vl10-dinh-luat-2-newton');

describe('Bước 1 bài Newton', () => {
  it('P9 – bước 1 bài Newton: chạm đồng hồ hiện số (đúng trigger "timer")', () => {
    const s1 = newton.steps[0];
    expect(s1.trigger).toBe('timer');
    expect(s1.instruction).toMatch(/^Chạm vào đồng hồ hiện số/);
  });
});
