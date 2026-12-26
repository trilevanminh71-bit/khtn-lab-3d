/** P6 – Bài 22: hai lực bằng nhau ngược chiều (hợp lực 0) đo đúng thì phải được ghi nhận là phù hợp lí thuyết */
import { describe, expect, it } from 'vitest';
import { computeResult, safeSummary } from '../../utils/trialTable';
import { blockersOf, ctxOf, gradeOf, lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-tong-hop-luc');
const q = { mode: 0, F1: 2, F2: 2, alpha: 180 };

describe('P6 – F₁ = F₂, α = 180°', () => {
  const trials = measureAll(p, [q, q, q, q], 4);
  const ctx = ctxOf(p, q, 4);

  it('mọi số chỉ bằng 0: báo hợp lực bằng 0, phù hợp lí thuyết, không cảnh báo', () => {
    expect(trials.map((t) => t.values.Ftn)).toEqual([0, 0, 0, 0]);
    const lines = safeSummary(p, trials);
    expect(lines.map((l) => l.status)).toEqual(['ok']);
    expect(lines[0].value).toBe('Hợp lực bằng 0, phù hợp lí thuyết (n = 4)');
  });
  it('nhập 0: nộp được, đủ điểm xử lí số liệu và độ chính xác (mọi độ lớn lực)', () => {
    expect(blockersOf(p, trials, ctx, '0')).toEqual([]);
    for (let F = 0.5; F <= 5; F += 0.5) {
      const qq = { ...q, F1: F, F2: F };
      const ts = measureAll(p, [qq, qq, qq, qq], 9);
      const c = ctxOf(p, qq, 9);
      expect(computeResult(p, ts, c)).toEqual({ truth: 0, estimate: 0 });
      expect(gradeOf(p, ts, c, 0).criteria.slice(0, 2).map((x) => x.earned)).toEqual([30, 15]);
    }
  });
  it('số nhập tay khác 0 rõ rệt: cảnh báo lệch lí thuyết', () => {
    const off = trials.map((t) => ({ ...t, manual: true, values: { Ftn: 0.4 } }));
    expect(safeSummary(p, off).map((l) => l.status)).toEqual(['warn']);
  });
  it('có cả lần hợp lực khác 0: δ̄ chỉ tính các lần đó, thêm dòng hợp lực bằng 0', () => {
    const mixed = [...trials, ...measureAll(p, [{ ...q, alpha: 90 }, { ...q, alpha: 60 }], 4)];
    const lines = safeSummary(p, mixed);
    expect(lines).toHaveLength(2);
    expect(lines[0].value).toMatch(/^\d.*% \(n = 2\)$/);
    expect(lines[1].value).toContain('(n = 4)');
  });
});
