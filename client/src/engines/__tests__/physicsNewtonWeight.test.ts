/** G15 – Bài 15: trọng lượng là độ lớn của trọng lực, không phải chính lực đó */
import { describe, expect, it } from 'vitest';
import { lesson } from './physicsTestKit';

const newton = lesson('vl10-dinh-luat-2-newton');

describe('Câu hỏi khối lượng – trọng lượng', () => {
  it('G15 – trọng lượng là độ lớn của trọng lực, không phải chính lực đó', () => {
    const q = newton.preQuiz.find((x) => x.misconceptionId === 'phy-mass-weight');
    expect(q?.explanation).toMatch(/trọng lượng là độ lớn của trọng lực/);
    expect(q?.correctIndex).toBe(1);
  });
});
