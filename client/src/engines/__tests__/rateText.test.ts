/** C11/G15: lời giải thích bài tốc độ phải khớp mô hình (2NO + O₂ không đổi theo T) và nói rõ hệ số 1/a. */
import { describe, expect, it } from 'vitest';
import { rateFactorsPlugin } from '../../plugins/chemistry/conceptPlugins';
import type { SolveContext } from '../../types/lab';
import { initialRate, rateFactorsSolver } from '../chemistry/conceptSolver';

describe('C11 – chữ và mô hình', () => {
  const ctx = { plugin: rateFactorsPlugin, params: { system: 2, P: 2, T: 25, dt: 30 }, hidden: {}, rng: () => 0.5 } as unknown as SolveContext;
  it('mô hình 2NO + O₂ không phụ thuộc T nên chữ không nói "giảm nhẹ"', () => {
    const v = (T: number) => initialRate({ system: 2, P: 2, T }, 4e-4, 2);
    expect(v(55)).toBe(v(15));
    const text = rateFactorsSolver.insight?.(ctx).flatMap((b) => b.lines).join(' ') ?? '';
    expect(text).not.toContain('giảm nhẹ');
    expect(text).toContain('ngoại lệ');
  });
  it('lí thuyết nêu ngoại lệ và hệ số 1/a; công thức chấm giữ nguyên', () => {
    expect(rateFactorsPlugin.theory).toContain('2NO + O₂');
    expect(rateFactorsPlugin.theory).toContain('1/a');
    expect(rateFactorsPlugin.result.hint).toContain('1/a');
    expect(rateFactorsPlugin.equation).toBe('v̄ = |ΔC| / Δt');
  });
});
