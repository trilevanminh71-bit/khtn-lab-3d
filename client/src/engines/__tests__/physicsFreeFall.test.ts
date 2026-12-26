/**
 * P5 – Bài 11: lần đo khảo sát cổng E đặt sai (x₀ > 0) không làm lệch ḡ khi đã có lần đo đúng (x₀ = 0).
 */
import { describe, expect, it } from 'vitest';
import type { SummaryLine, TrialRecord } from '../../types/lab';
import { computeResult, derivedValues, safeSummary } from '../../utils/trialTable';
import { ctxOf, gradeOf, lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-gia-toc-roi-tu-do');
const good = [1, 2, 3, 4, 5].map(() => ({ s: 50, x0: 0 }));
const line = (trials: TrialRecord[], label: string): SummaryLine | undefined => safeSummary(p, trials).find((l) => l.label === label);

describe('P5 – chỉ lấy trung bình các lần có x₀ = 0', () => {
  const all = measureAll(p, [...good, { s: 50, x0: 10 }], 7);
  const five = all.slice(0, 5);
  const ctx = ctxOf(p, {}, 7);

  it('5 lần x₀ = 0 thêm 1 lần x₀ = 10 mm: ước lượng và bảng xử lí giữ nguyên ḡ', () => {
    const est = computeResult(p, five, ctx).estimate;
    expect(computeResult(p, all, ctx).estimate).toBeCloseTo(est, 9);
    for (const label of ['ḡ', 'Sai số tuyệt đối trung bình Δḡ', 'Kết quả', 'Số lần đo']) expect(line(all, label)?.value, label).toBe(line(five, label)?.value);
    expect(gradeOf(p, all, ctx, est).criteria.slice(0, 2).map((c) => c.earned)).toEqual([30, 15]);
  });
  it('cột Δgᵢ tính theo cùng ḡ; lần bị bỏ có gᵢ nhưng không có Δgᵢ', () => {
    for (const t of five) expect(derivedValues(p, t, all).dg).toBeCloseTo(derivedValues(p, t, five).dg, 9);
    const d = derivedValues(p, all[5], all);
    expect(d.gi).toBeGreaterThan(12);
    expect(d.dg).toBeNaN();
  });
  it('nói rõ đã bỏ bao nhiêu lần; không bỏ lần nào thì không có dòng này', () => {
    expect(line(all, 'Không tính vào ḡ')?.value).toBe('1 lần đo có cổng E thấp hơn đáy trụ thép');
    expect(line(five, 'Không tính vào ḡ')).toBeUndefined();
  });
  it('mọi lần đều x₀ > 0: vẫn tính từ các lần đó', () => {
    const bad = measureAll(p, [{ s: 50, x0: 10 }, { s: 50, x0: 10 }], 7);
    expect(computeResult(p, bad, ctx).estimate).toBeGreaterThan(12);
    expect(line(bad, 'Không tính vào ḡ')).toBeUndefined();
    expect(derivedValues(p, bad[0], bad).dg).toBeGreaterThanOrEqual(0);
  });
});
