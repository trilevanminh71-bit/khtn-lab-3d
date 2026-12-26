/**
 * P2 – Bài 19: cân lực kế SAU các lần rơi không được làm mất kết quả rơi (dùng bộ giải thật, không giả lập).
 * Đáp án và ước lượng đều lấy cấu hình của lần RƠI cuối; chỉ có lần cân thì nói rõ còn thiếu phép đo rơi.
 */
import { describe, expect, it } from 'vitest';
import type { TrialRecord } from '../../types/lab';
import { computeResult, safeSummary } from '../../utils/trialTable';
import { getSolver } from '../solverRegistry';
import { blockersOf, ctxOf, gradeOf, lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-luc-can-luc-nang');
const SEED = 42;
const falls = measureAll(p, [{}, {}, {}], SEED);
const base = ctxOf(p, {}, SEED);
const onlyFalls = computeResult(p, falls, base);
const weigh = (over: Record<string, number>): TrialRecord => ({ ...measureAll(p, [{ mode: 1, ...over }], SEED)[0], index: 4, at: 4 });

const bare = weigh({});
const CASES: Array<[string, TrialRecord]> = [
  ['cân trong nước', weigh({ liquid: 0, vol: 100 })],
  ['cân vật bằng thép', weigh({ material: 0 })],
  ['cân sau khi đổi cỡ vật, vạch A và s', weigh({ d: 20, x1: 2, s: 10, shape: 2 })],
  ['lần cân không ghi thông số rơi', { ...bare, params: { mode: 1, liquid: 2, material: 1, vol: 50 } }]
];

describe('P2 – cân lực kế sau 3 lần rơi trong glycerol', () => {
  it('chỉ 3 lần rơi: v khoảng 6,4 cm/s', () => {
    expect(onlyFalls.truth).toBeGreaterThan(5);
    expect(onlyFalls.truth).toBeLessThan(8);
    expect(Math.abs(onlyFalls.estimate / onlyFalls.truth - 1)).toBeLessThan(0.05);
  });

  for (const [name, w] of CASES)
    it(`${name}: đáp án và ước lượng giữ nguyên, nộp được`, () => {
      const trials = [...falls, w];
      const ctx = { ...base, params: w.params };
      const r = computeResult(p, trials, ctx);
      expect(r.estimate).toBeCloseTo(onlyFalls.estimate, 9);
      expect(r.truth).toBeCloseTo(onlyFalls.truth, 9);
      expect(blockersOf(p, trials, ctx, onlyFalls.estimate.toFixed(2).replace('.', ','))).toEqual([]);
      const g = gradeOf(p, trials, ctx, onlyFalls.estimate);
      expect(g.criteria.filter((c) => ['calc', 'accuracy'].includes(c.id)).map((c) => c.earned)).toEqual([30, 15]);
    });

  it('lần rơi cuối quyết định cấu hình, kể cả khi xen giữa là lần cân', () => {
    const steel = measureAll(p, [{ material: 0 }], SEED)[0];
    const r = computeResult(p, [...falls, weigh({ liquid: 0 }), steel, weigh({ liquid: 1 })], base);
    expect(r.truth).toBeCloseTo(getSolver(p.solverId).trueResult({ ...base, params: steel.params }), 9);
    expect(r.estimate).toBeCloseTo((2 * 30) / (steel.values.tAB + steel.values.tBC), 9);
  });

  it('chỉ có lần cân: không có kết quả, bảng xử lí nói rõ cần đo rơi', () => {
    const only = [weigh({}), weigh({ liquid: 0 }), weigh({ liquid: 1 })];
    expect(computeResult(p, only, base).estimate).toBeNaN();
    expect(blockersOf(p, only, base, '6,4').length).toBeGreaterThan(0);
    const line = safeSummary(p, only).find((l) => l.status === 'warn');
    expect(line?.value).toBe('Chưa có lần đo rơi');
    expect(line?.note).toContain('Vật rơi trong ống');
    expect(safeSummary(p, falls).some((l) => l.value === 'Chưa có lần đo rơi')).toBe(false);
  });
});
