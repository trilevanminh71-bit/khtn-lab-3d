/** P11 – Bài 11: kết quả g = ḡ ± Δḡ không bao giờ ghi "± 0" */
import { describe, expect, it } from 'vitest';
import type { TrialRecord } from '../../types/lab';
import { safeSummary } from '../../utils/trialTable';
import { lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-gia-toc-roi-tu-do');
const good = [1, 2, 3, 4, 5].map(() => ({ s: 50, x0: 0 }));
const result = (trials: TrialRecord[]): string | undefined => safeSummary(p, trials).find((l) => l.label === 'Kết quả')?.value;

describe('P11 – sai số hiển thị nhỏ nhất 0,01', () => {
  it('2000 lượt đo: không lần nào in "± 0"', () => {
    for (let seed = 1; seed <= 2000; seed++) expect(result(measureAll(p, good, seed))).not.toMatch(/± 0 m/);
  });
  it('năm lần đo giống hệt nhau → ± 0,01', () => {
    const t = measureAll(p, [good[0]], 7)[0];
    expect(result([1, 2, 3, 4, 5].map((index) => ({ ...t, index })))).toMatch(/± 0,01 m\/s²$/);
  });
});
