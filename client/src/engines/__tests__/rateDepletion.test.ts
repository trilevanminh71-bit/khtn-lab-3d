/** C9: chất phản ứng cạn dần theo hàm mũ thay cho mức chặn 90%: ΔC luôn tăng theo T và Δt, không vượt lượng ban đầu. */
import { describe, expect, it } from 'vitest';
import { rateFactorsPlugin } from '../../plugins/chemistry/conceptPlugins';
import type { ParamDef, SolveContext, TrialRecord } from '../../types/lab';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { concentrationDrop, initialRate, rateFactorsSolver } from '../chemistry/conceptSolver';

const p = rateFactorsPlugin;
const def = (k: string) => p.params.find((x) => x.key === k) as ParamDef;
const values = (k: string): number[] => {
  const d = def(k);
  return Array.from({ length: Math.round((d.max - d.min) / d.step) + 1 }, (_, i) => Number((d.min + i * d.step).toFixed(6)));
};
const base = Object.fromEntries(p.params.map((x) => [x.key, x.default]));
const corners = p.hidden[0] && [p.hidden[0].min, p.hidden[0].max].flatMap((k) => [p.hidden[1].min, p.hidden[1].max].map((g) => [k, g] as const));

describe('C9 – ΔC trên toàn miền thông số', () => {
  it('tăng nghiêm ngặt theo T (hệ 0, 1) và theo Δt (mọi hệ), luôn nhỏ hơn nồng độ đầu', () => {
    for (const [k, g] of corners)
      for (const system of [0, 1, 2])
        for (const mod of system === 2 ? [0] : [0, 1, 2])
          for (const C of system === 2 ? [0.5] : values('C'))
            for (const P of system === 2 ? values('P') : [1]) {
              const q = { ...base, system, C, P, area: mod, cat: mod };
              const drop = (x: Record<string, number>) => concentrationDrop({ ...q, ...x }, k, g);
              const c0 = system === 2 ? 0.02 * P : C;
              const rises = (list: number[]) => list.forEach((v, i) => i && expect(v).toBeGreaterThan(list[i - 1]));
              for (const T of values('T')) {
                const row = values('dt').map((dt) => drop({ T, dt }));
                rises(row);
                expect(row[row.length - 1]).toBeLessThan(c0);
              }
              if (system !== 2) for (const dt of values('dt')) rises(values('T').map((T) => drop({ T, dt })));
            }
  });
  it('khi mới phản ứng ít, ΔC ≈ v₀·Δt như cũ', () => {
    const q = { ...base, C: 0.5, T: 15, dt: 10 };
    expect(concentrationDrop(q, 4e-4, 2) / (initialRate(q, 4e-4, 2) * 10)).toBeCloseTo(1, 2);
  });
  it('số đo không vượt nồng độ đầu và khớp đáp án (≤ 5%) kể cả lúc gần cạn', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const params = { ...base, system: 0, area: 2, C: 0.5, T: 55, dt: 60 };
      const ctx: SolveContext = { plugin: p, params, hidden: generateHiddenParams(p.hidden, seed), ppe: { goggles: true, gloves: true, labelCheck: true }, rng: mulberry32(seed) };
      const t: TrialRecord = { index: 1, params, values: rateFactorsSolver.measure(ctx).values, at: 0 };
      expect(t.values.dC).toBeLessThan(500);
      const truth = rateFactorsSolver.trueResult(ctx);
      expect(Math.abs(rateFactorsSolver.estimateFromTrials([t], ctx) / truth - 1)).toBeLessThan(0.05);
    }
  });
});
