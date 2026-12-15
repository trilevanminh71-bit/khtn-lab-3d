/**
 * Kiểm thử bài mở rộng Vật lí 10 KNTT, Bài 19: Lực cản và lực nâng (bộ giải fluid-drag-lift).
 *  1) Mô hình: tốc độ giới hạn cân bằng P − F_A = F_c; giới hạn Stokes trong glycerol; vật đạt tốc độ giới hạn thì t_AB = t_BC.
 *  2) Lực cản phụ thuộc hình dạng (cùng khối lượng): khối thuôn > bi cầu > đĩa dẹt; chất lỏng nhớt hơn → chậm hơn.
 *  3) Lực nâng: P − P′ ≈ ρgV, không phụ thuộc vật liệu (cùng thể tích).
 *  4) "Làm theo gợi ý" (quét seed): ≥ 97% kết quả nằm trong dung sai.
 *  5) Bài #24 là bài mở rộng, nằm cuối danh sách; ngộ nhận mới là mục thứ 31.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { getSolver } from '../solverRegistry';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { relativeError } from '../gradingEngine';
import { archimedesForce, crossingTimes, fallSetup, terminalSpeed } from '../physics/fluidSolver';
import { fallDepthAt } from '../physics/fluidSceneBuilder';
import { isExtensionLesson, sheetHeading } from '../../utils/lessonMeta';
import { MISCONCEPTIONS, maskToMisconceptions, misconceptionsToMask } from '../../data/misconceptionKB';
import type { LabPluginDef, SolveContext, TrialRecord } from '../../types/lab';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const plugin = BUILTIN_PLUGINS.find((p) => p.id === 'vl10-luc-can-luc-nang') as LabPluginDef;
const solver = getSolver('fluid-drag-lift');
const DEFAULTS = Object.fromEntries(plugin.params.map((x) => [x.key, x.default]));
const ctxOf = (params: Record<string, number>, hidden: Record<string, number>, seed: number): SolveContext => ({ plugin, params: { ...DEFAULTS, ...params }, hidden, ppe: PPE, rng: mulberry32(seed) });
const NOMINAL = { kEta: 1, kCd: 1 };

describe('Bài 19 – mô hình lực cản', () => {
  it('tốc độ giới hạn: a·v² + b·v = P − F_A', () => {
    for (const liquid of [0, 1, 2])
      for (const shape of [0, 1, 2]) {
        const f = fallSetup({ ...DEFAULTS, liquid, shape }, NOMINAL);
        const v = terminalSpeed(f);
        expect(v).toBeGreaterThan(0);
        expect(Math.abs(f.a * v * v + f.b * v - f.wNet) / f.wNet).toBeLessThan(1e-9);
      }
  });
  it('glycerol, bi nhỏ: gần đúng định luật Stokes v = (ρ_v − ρ_l)gd²/(18η)', () => {
    const f = fallSetup({ ...DEFAULTS, liquid: 2, material: 2, shape: 0, d: 6 }, NOMINAL);
    const stokes = ((1420 - 1260) * 9.8 * 0.006 ** 2) / (18 * 1.2);
    expect(relativeError(terminalSpeed(f), stokes)).toBeLessThan(2);
  });
  it('glycerol mặc định: vật rơi đều trước vạch A (t_AB = t_BC); nước + bi thép lớn, vạch A sát mặt thoáng: còn tăng tốc', () => {
    const [tA, tB, tC] = crossingTimes(fallSetup(DEFAULTS, NOMINAL), [0.1, 0.4, 0.7]);
    expect(Math.abs(tB - tA - (tC - tB)) / (tC - tB)).toBeLessThan(1e-4);
    const [wA, wB, wC] = crossingTimes(fallSetup({ ...DEFAULTS, liquid: 0, material: 0, d: 20 }, NOMINAL), [0.02, 0.32, 0.62]);
    expect((wB - wA) / (wC - wB)).toBeGreaterThan(1.05);
  });
  it('cùng khối lượng, khác hình dạng: khối thuôn > bi cầu > đĩa dẹt; nhớt hơn thì chậm hơn', () => {
    const v = (q: Record<string, number>): number => terminalSpeed(fallSetup({ ...DEFAULTS, ...q }, NOMINAL));
    for (const liquid of [0, 1, 2]) {
      expect(v({ liquid, shape: 1 })).toBeGreaterThan(v({ liquid, shape: 0 }));
      expect(v({ liquid, shape: 0 })).toBeGreaterThan(v({ liquid, shape: 2 }));
    }
    expect(v({ liquid: 0 })).toBeGreaterThan(v({ liquid: 1 }));
    expect(v({ liquid: 1 })).toBeGreaterThan(v({ liquid: 2 }));
    // Trong nước (lực cản bậc hai trội) ảnh hưởng của hình dạng rõ hơn trong glycerol (lực cản nhớt trội)
    expect(v({ liquid: 0, shape: 1 }) / v({ liquid: 0, shape: 2 })).toBeGreaterThan(v({ liquid: 2, shape: 1 }) / v({ liquid: 2, shape: 2 }));
  });
  it('hoạt cảnh đi qua đúng các vạch tại tA, tB, tC', () => {
    const k = { tA: 1.2, tB: 3.1, tC: 5, x1: 10, s: 30, tau: 0.05 };
    expect(fallDepthAt(0, k)).toBe(0);
    expect(fallDepthAt(k.tA, k)).toBeCloseTo(10, 6);
    expect(fallDepthAt(k.tB, k)).toBeCloseTo(40, 6);
    expect(fallDepthAt(k.tC, k)).toBeCloseTo(70, 6);
  });
});

describe('Bài 19 – lực nâng (lực kế)', () => {
  it('P − P′ ≈ ρgV, như nhau với thép và nhôm cùng thể tích', () => {
    for (const liquid of [0, 1, 2])
      for (const vol of [20, 50, 100]) {
        const lifts = [0, 1, 2].map((material) => {
          const r = solver.measure(ctxOf({ mode: 1, liquid, material, vol }, NOMINAL, 7 + material));
          expect(r.values.Pp).toBeLessThan(r.values.P);
          return r.values.P - r.values.Pp;
        });
        for (const F of lifts) expect(Math.abs(F - archimedesForce(liquid, vol))).toBeLessThanOrEqual(0.05);
      }
  });
  it('lần đo cuối là lực kế (cùng chất lỏng, vật liệu): kết quả vẫn lấy từ các lần rơi cùng cấu hình', () => {
    const hidden = generateHiddenParams(plugin.hidden, 42);
    const falls: TrialRecord[] = [1, 2, 3].map((i) => ({ index: i, params: { ...DEFAULTS }, values: solver.measure(ctxOf({}, hidden, i)).values, at: i }));
    const weigh: TrialRecord = { index: 4, params: { ...DEFAULTS, mode: 1, vol: 100 }, values: solver.measure(ctxOf({ mode: 1, vol: 100 }, hidden, 4)).values, at: 4 };
    const ctx = ctxOf(weigh.params, hidden, 9);
    const est = solver.estimateFromTrials([...falls, weigh], ctx);
    expect(relativeError(est, solver.trueResult(ctx))).toBeLessThan(plugin.result.tolerancePercent);
    const d = solver.derive?.(weigh, [...falls, weigh], plugin) ?? {};
    expect(d.Fn).toBeCloseTo(weigh.values.P - weigh.values.Pp, 6);
    expect(d.dF).toBeLessThan(10);
  });
});

describe('Bài 19 – làm theo gợi ý', () => {
  /** 3 lần thả cùng bố trí, v = 2s/(t_AB + t_BC), lấy trung bình */
  function run(params: Record<string, number>, hidden: Record<string, number>, seed: number): { est: number; truth: number; lag: number; tMin: number } {
    const trials: TrialRecord[] = [0, 1, 2].map((i) => {
      const ctx = ctxOf(params, hidden, seed * 131 + i);
      return { index: i + 1, params: ctx.params, values: solver.measure(ctx).values, at: i };
    });
    const ctx = ctxOf(params, hidden, seed);
    const tAB = trials.reduce((a, t) => a + t.values.tAB, 0) / 3;
    const tBC = trials.reduce((a, t) => a + t.values.tBC, 0) / 3;
    return { est: solver.estimateFromTrials(trials, ctx), truth: solver.trueResult(ctx), lag: (Math.abs(tAB - tBC) / ((tAB + tBC) / 2)) * 100, tMin: Math.min(tAB, tBC) };
  }

  it('bố trí mặc định, quét 400 seed: ≥ 97% trong dung sai', () => {
    let pass = 0;
    const N = 400;
    for (let seed = 1; seed <= N; seed++) {
      const { est, truth } = run({}, generateHiddenParams(plugin.hidden, seed), seed);
      if (relativeError(est, truth) <= plugin.result.tolerancePercent) pass++;
    }
    expect(pass / N).toBeGreaterThanOrEqual(0.97);
  });

  it('bố trí ngẫu nhiên, chỉ nộp khi t_AB ≈ t_BC (lệch ≤ 3%) và mỗi đoạn > 1 s: ≥ 97% trong dung sai', () => {
    const rnd = mulberry32(2026);
    const pickOf = (xs: number[]): number => xs[Math.floor(rnd() * xs.length)];
    let accepted = 0;
    let pass = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const params = { liquid: pickOf([0, 1, 2]), material: pickOf([0, 1, 2]), shape: pickOf([0, 1, 2]), d: pickOf([6, 8, 10, 12, 14, 16, 18, 20]), x1: pickOf([2, 6, 10, 16, 20, 30]), s: pickOf([10, 20, 30, 35]) };
      const r = run(params, generateHiddenParams(plugin.hidden, seed), seed);
      if (r.lag > 3 || r.tMin <= 1) continue;
      accepted++;
      if (relativeError(r.est, r.truth) <= plugin.result.tolerancePercent) pass++;
    }
    expect(accepted).toBeGreaterThan(100);
    expect(pass / accepted).toBeGreaterThanOrEqual(0.97);
  });

  it('vạch A sát mặt thoáng trong nước: bảng xử lí cảnh báo vật chưa rơi đều', () => {
    const params = { ...DEFAULTS, liquid: 0, material: 0, d: 20, x1: 2, s: 30 };
    const t: TrialRecord = { index: 1, params, values: solver.measure(ctxOf(params, NOMINAL, 3)).values, at: 0 };
    const lines = solver.summarize?.([t], plugin) ?? [];
    expect(lines.some((l) => l.status === 'warn' && /tăng tốc/.test(l.note ?? ''))).toBe(true);
    expect((solver.insight?.(ctxOf(params, NOMINAL, 3)) ?? []).some((b) => b.tone === 'warn')).toBe(true);
  });
});

describe('Bài 19 – danh mục, nhãn Mở rộng, ngộ nhận', () => {
  it('là bài #24 (cuối danh sách), nhãn Mở rộng, phiếu ghi "(mở rộng)"', () => {
    expect(BUILTIN_PLUGINS[23].id).toBe('vl10-luc-can-luc-nang');
    expect(isExtensionLesson(plugin)).toBe(true);
    expect(plugin.sgkRef).toBe('Mở rộng – Vật lí 10 KNTT, Bài 19: Lực cản và lực nâng');
    expect(sheetHeading('Phiếu thí nghiệm', plugin)).toBe('Phiếu thí nghiệm Vật lí (mở rộng)');
  });
  it('ngộ nhận mới là mục thứ 31 (bit 30), mã hóa QR hai chiều', () => {
    expect(MISCONCEPTIONS).toHaveLength(31);
    expect(MISCONCEPTIONS[30].id).toBe('phy-fluid-mass-only');
    const mask = misconceptionsToMask(['phy-fluid-mass-only', 'phy-heavy-falls-faster']);
    expect(maskToMisconceptions(mask).sort()).toEqual(['phy-fluid-mass-only', 'phy-heavy-falls-faster']);
  });
});
