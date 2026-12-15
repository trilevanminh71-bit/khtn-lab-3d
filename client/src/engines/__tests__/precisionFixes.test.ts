/**
 * Kiểm thử các sửa độ chính xác của bài học (rà soát 23 bài; bài #24 Lực cản và lực nâng kiểm thử ở fluidDragLift.test.ts):
 *  1) enzyme amylase: làm theo gợi ý (đo mịn quanh cực tiểu) đạt ≥ 97% trong dung sai;
 *  2) rate-factors: ΔC không còn làm tròn thô khi nồng độ/Δt nhỏ;
 *  3) chuẩn độ KMnO₄: thiếu acid → lần đo không hợp lệ;
 *  4) máng MC964: cổng F không sau cổng E → lần đo không hợp lệ;
 *  5) thiosulfate: t không bị kẹp ở 1 s, hiển thị 2 chữ số thập phân;
 *  7) đáp án trắc nghiệm không dồn vào một vị trí;
 *  8) enthalpy hòa tan NH₄NO₃ ở C nhỏ nhất vẫn nằm trong dung sai; HF là ngoại lệ.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { getSolver } from '../solverRegistry';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { relativeError } from '../gradingEngine';
import { valueIssue } from '../../utils/trialTable';
import { ENTHALPY_REACTIONS, MOLECULES, moleculeClass, standardEnthalpy } from '../chemistry/conceptSolver';
import { estimateOptimum } from '../biology/biologySolver';
import type { LabPluginDef, SolveContext, TrialRecord } from '../../types/lab';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const plugin = (id: string): LabPluginDef => {
  const p = BUILTIN_PLUGINS.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
function ctxOf(p: LabPluginDef, params: Record<string, number>, seed: number, hiddenOverride: Record<string, number> = {}): SolveContext {
  const base = Object.fromEntries(p.params.map((x) => [x.key, x.default]));
  return { plugin: p, params: { ...base, ...params }, hidden: { ...generateHiddenParams(p.hidden, seed), ...hiddenOverride }, ppe: PPE, rng: mulberry32(seed) };
}

describe('1) enzyme amylase: gợi ý đo mịn quanh cực tiểu', () => {
  const p = plugin('sh10-enzyme-amylase');
  it('dung sai 10% và bước nhiệt độ ≤ 3 °C để đo mịn được', () => {
    expect(p.result.tolerancePercent).toBe(10);
    expect(p.params.find((x) => x.key === 'T')?.step).toBeLessThanOrEqual(2);
    expect(p.result.hint).toMatch(/2–3 °C/);
  });
  it('quét 400 seed: đo thô bước 5 °C rồi mịn bước 2 °C quanh cực tiểu → ≥ 97% đạt', () => {
    const solver = getSolver(p.solverId);
    let pass = 0;
    const N = 400;
    for (let seed = 1; seed <= N; seed++) {
      const hidden = generateHiddenParams(p.hidden, seed);
      let n = 0;
      const measure = (T: number): number => {
        const ctx: SolveContext = { plugin: p, params: { T, pH: 7 }, hidden, ppe: PPE, rng: mulberry32(seed * 131 + n++) };
        return solver.measure(ctx).values.t;
      };
      const coarse = [15, 20, 25, 30, 35, 40, 45, 50, 55].map((T) => ({ T, t: measure(T) }));
      const best = coarse.reduce((a, b) => (b.t < a.t ? b : a));
      const fine = [-4, -2, 2, 4].map((d) => ({ T: best.T + d, t: measure(best.T + d) }));
      const all = [...coarse, ...fine];
      const answer = all.reduce((a, b) => (b.t < a.t ? b : a)).T;
      if (relativeError(answer, hidden.tOpt) <= p.result.tolerancePercent) pass++;
    }
    expect(pass / N).toBeGreaterThanOrEqual(0.97);
  });
  it('nội suy parabol (estimateOptimum) cũng nằm trong dung sai', () => {
    const solver = getSolver(p.solverId);
    let pass = 0;
    const N = 200;
    for (let seed = 1; seed <= N; seed++) {
      const hidden = generateHiddenParams(p.hidden, seed);
      const trials: TrialRecord[] = [25, 30, 35, 40, 45, 50].map((T, i) => ({ index: i + 1, params: { T, pH: 7 }, values: solver.measure({ plugin: p, params: { T, pH: 7 }, hidden, ppe: PPE, rng: mulberry32(seed + i) }).values, at: i }));
      const est = estimateOptimum(trials.map((t) => ({ T: t.params.T, t: t.values.t })));
      if (relativeError(est, hidden.tOpt) <= p.result.tolerancePercent) pass++;
    }
    expect(pass / N).toBeGreaterThanOrEqual(0.97);
  });
});

describe('2) rate-factors: ΔC đủ chữ số', () => {
  const p = plugin('hh10-cac-yeu-to-toc-do');
  const solver = getSolver(p.solverId);
  it('H₂O₂ C = 0,1, T = 15, Δt = 10: v tính từ bảng sai < 5% so với trueResult (nhiều seed)', () => {
    let worst = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const ctx = ctxOf(p, { system: 1, C: 0.1, T: 15, cat: 0, dt: 10 }, seed);
      const t: TrialRecord = { index: 1, params: ctx.params, values: solver.measure(ctx).values, at: 0 };
      const est = solver.estimateFromTrials([t], ctx);
      worst = Math.max(worst, relativeError(est, solver.trueResult(ctx)));
    }
    expect(worst).toBeLessThan(5);
  });
  it('giá trị dC giữ ≥ 4 chữ số thập phân', () => {
    const ctx = ctxOf(p, { system: 1, C: 0.1, T: 15, cat: 0, dt: 10 }, 7);
    const dC = solver.measure(ctx).values.dC;
    expect(Math.abs(dC * 1e4 - Math.round(dC * 1e4))).toBeLessThan(1e-6);
    expect(dC).toBeGreaterThan(0);
    expect(p.measurements.find((m) => m.key === 'dC')?.decimals).toBeGreaterThanOrEqual(3);
  });
});

describe('3) chuẩn độ KMnO₄: thiếu acid → không hợp lệ', () => {
  const p = plugin('hh10-chuan-do-permanganate');
  const solver = getSolver(p.solverId);
  it('acid = 0 và đã thả quá điểm tương đương: endpoint = 0, bị valueIssue loại', () => {
    const hidden = generateHiddenParams(p.hidden, 5);
    const eq = (hidden.cFe * 10) / (5 * 0.02);
    const bad = solver.measure(ctxOf(p, { acid: 0, added: Math.ceil(eq / 0.05) * 0.05 }, 5));
    expect(solver.incidents(ctxOf(p, { acid: 0, added: eq + 0.2 }, 5))).toContain('no-acid');
    expect(bad.values.endpoint).toBe(0);
    expect(valueIssue(p, bad.values)).not.toBeNull();
  });
  it('có đủ acid: điểm cuối vẫn hợp lệ', () => {
    const hidden = generateHiddenParams(p.hidden, 5);
    const eq = (hidden.cFe * 10) / (5 * 0.02);
    const ok = solver.measure(ctxOf(p, { acid: 5, added: Math.ceil(eq / 0.05) * 0.05 }, 5));
    expect(ok.values.endpoint).toBe(1);
    expect(valueIssue(p, ok.values)).toBeNull();
  });
});

describe('4) MC964: cổng F trước cổng E → không hợp lệ', () => {
  const p = plugin('vl10-toc-do-cong-quang-dien');
  const solver = getSolver(p.solverId);
  it('xF < xE (MODE A ↔ B): t = 0, s = 0, valueIssue ≠ null, incident gate-order', () => {
    const ctx = ctxOf(p, { mode: 0, xE: 60, xF: 40 }, 3);
    expect(solver.incidents(ctx)).toContain('gate-order');
    const r = solver.measure(ctx);
    expect(r.values.t).toBe(0);
    expect(r.values.s).toBe(0);
    expect(valueIssue(p, r.values)).not.toBeNull();
  });
  it('xF = xE cũng không hợp lệ; xF > xE hợp lệ với t > 0, s > 0', () => {
    expect(valueIssue(p, solver.measure(ctxOf(p, { mode: 0, xE: 50, xF: 50 }, 3)).values)).not.toBeNull();
    const ok = solver.measure(ctxOf(p, { mode: 0, xE: 20, xF: 70 }, 3));
    expect(ok.values.t).toBeGreaterThan(0);
    expect(ok.values.s).toBeGreaterThan(0);
    expect(valueIssue(p, ok.values)).toBeNull();
  });
  it('MODE A/B vẫn đo bình thường dù xF < xE', () => {
    const r = solver.measure(ctxOf(p, { mode: 1, xE: 60, xF: 40 }, 3));
    expect(r.values.t).toBeGreaterThan(0);
    expect(valueIssue(p, r.values)).toBeNull();
  });
});

describe('5) thiosulfate: không kẹp 1 s, hiển thị 2 chữ số thập phân', () => {
  const p = plugin('hh10-toc-do-thiosulfate');
  const solver = getSolver(p.solverId);
  it('C = 0,15, T = 45 (A, γ nhỏ nhất/lớn nhất): t ≈ lí thuyết, > 1 s, có phần lẻ 0,01', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const ctx = ctxOf(p, { C: 0.15, T: 45 }, seed);
      const r = solver.measure(ctx);
      const ideal = (ctx.hidden.A / 0.15) * ctx.hidden.gamma ** -2;
      expect(r.values.t).toBeGreaterThan(1);
      expect(Math.abs(r.values.t - ideal) / ideal).toBeLessThan(0.1);
      expect(Math.abs(r.values.t * 100 - Math.round(r.values.t * 100))).toBeLessThan(1e-6);
    }
    expect(p.measurements.find((m) => m.key === 't')?.decimals).toBe(2);
  });
  it('ước lượng γ ở C = 0,15 vẫn trong dung sai', () => {
    let pass = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const trials: TrialRecord[] = [15, 45].map((T, i) => {
        const ctx = ctxOf(p, { C: 0.15, T }, seed + i * 1000, generateHiddenParams(p.hidden, seed));
        return { index: i + 1, params: ctx.params, values: solver.measure(ctx).values, at: i };
      });
      const ctx = ctxOf(p, { C: 0.15, T: 45 }, seed);
      if (relativeError(solver.estimateFromTrials(trials, ctx), ctx.hidden.gamma) <= p.result.tolerancePercent) pass++;
    }
    expect(pass).toBeGreaterThanOrEqual(97);
  });
});

describe('6) truyền tin tế bào: gợi ý chọn L gần Kd', () => {
  it('hint nhắc đáp ứng khoảng 30–70%', () => {
    expect(plugin('sh10-truyen-tin-te-bao').result.hint).toContain('30–70%');
  });
});

describe('7) đáp án trắc nghiệm không dồn vào một vị trí', () => {
  it('mỗi bài (trừ hai bài do tác nhân khác quản lí) có ≥ 3 vị trí đáp án khác nhau, tiền kiểm không "111"', () => {
    const skip = new Set(['hh10-chuan-do-permanganate', 'vl10-suat-dien-dong-pin']);
    for (const p of BUILTIN_PLUGINS) {
      if (skip.has(p.id)) continue;
      const keys = [...p.preQuiz, ...p.postQuiz].map((q) => q.correctIndex);
      expect(new Set(keys).size, `${p.id}: ${keys.join('')}`).toBeGreaterThanOrEqual(3);
      expect(new Set(p.preQuiz.map((q) => q.correctIndex)).size, `${p.id} pre`).toBeGreaterThanOrEqual(2);
      for (const q of [...p.preQuiz, ...p.postQuiz]) expect(q.correctIndex).toBeLessThan(q.options.length);
    }
  });
});

describe('8) enthalpy và độ âm điện', () => {
  it('NH₄NO₃ ở C nhỏ nhất, trung bình 3 lần đo: ước lượng trong dung sai ≥ 97% seed', () => {
    const p = plugin('hh10-enthalpy-zn-cuso4');
    const solver = getSolver(p.solverId);
    const rxn = ENTHALPY_REACTIONS.findIndex((r) => r.label.includes('NH₄NO₃'));
    let pass = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      const trials: TrialRecord[] = [0, 1, 2].map((i) => {
        const ctx = ctxOf(p, { rxn, C: 0.2, V: 50 }, seed * 7 + i, generateHiddenParams(p.hidden, seed));
        return { index: i + 1, params: ctx.params, values: solver.measure(ctx).values, at: i };
      });
      const ctx = ctxOf(p, { rxn, C: 0.2, V: 50 }, seed, generateHiddenParams(p.hidden, seed));
      if (relativeError(solver.estimateFromTrials(trials, ctx), standardEnthalpy(ENTHALPY_REACTIONS[rxn])) <= p.result.tolerancePercent) pass++;
    }
    expect(pass / N).toBeGreaterThanOrEqual(0.97);
  });
  it('HF được phân loại ngoại lệ (4), NaCl vẫn là ion (3)', () => {
    const by = (f: string) => MOLECULES.find((m) => m.formula === f)!;
    expect(moleculeClass(by('HF'))).toBe(4);
    expect(moleculeClass(by('NaCl'))).toBe(3);
    expect(moleculeClass(by('HCl'))).toBe(2);
    const cls = plugin('hh10-lien-ket-cong-hoa-tri').measurements.find((m) => m.key === 'cls');
    expect(cls?.valueLabels?.['4']).toBe('CHT phân cực mạnh (ngoại lệ)');
  });
});
