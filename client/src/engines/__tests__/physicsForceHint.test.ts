/** P4 – Bài 22: nhãn, gợi ý và bước cuối yêu cầu nhập F ĐO ĐƯỢC trung bình (đúng đại lượng máy chấm), F lí thuyết chỉ để so sánh qua δ */
import { describe, expect, it } from 'vitest';
import { computeResult } from '../../utils/trialTable';
import { ctxOf, gradeOf, lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-tong-hop-luc');

describe('P4 – hướng dẫn khớp với cách chấm', () => {
  it('nhãn, gợi ý, bước cuối nói về F đo được trung bình', () => {
    expect(p.result.label).toMatch(/đo được/);
    expect(p.result.hint).toMatch(/F đo được trung bình/);
    expect(p.result.hint).toMatch(/lí thuyết.*δ/);
    expect(p.steps.find((s) => s.action === 'record')?.instruction).toMatch(/F đo được/);
  });
  it('làm theo gợi ý ở F₁ = F₂ = 0,5 N, α = 135°: đủ 30 điểm xử lí số liệu', () => {
    const q = { F1: 0.5, F2: 0.5, alpha: 135 };
    for (let seed = 1; seed <= 100; seed++) {
      const trials = measureAll(p, [q, q, q, q], seed);
      const ctx = ctxOf(p, q, seed);
      const typed = Number(computeResult(p, trials, ctx).estimate.toFixed(p.result.decimals));
      expect(gradeOf(p, trials, ctx, typed).criteria[0].earned).toBeGreaterThanOrEqual(29);
    }
  });
});
