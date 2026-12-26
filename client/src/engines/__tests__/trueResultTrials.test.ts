/**
 * Kiểm thử hợp đồng trueResult(ctx, trials): mọi nơi tính đáp án đều đưa các lần đo HỢP LỆ cho bộ giải, và đáp án lẫn
 * ước lượng dùng thông số của lần đo hợp lệ cuối — không phải của lần cân lực kế / lần bị đánh dấu đo lỗi.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lessonTruths } from '../../components/AiTutorDrawer';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef, SolveContext, TrialRecord } from '../../types/lab';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { computeResult } from '../../utils/trialTable';
import { getSolver } from '../solverRegistry';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const byId = (id: string): LabPluginDef => BUILTIN_PLUGINS.find((p) => p.id === id) as LabPluginDef;
const defaults = (p: LabPluginDef): Record<string, number> => Object.fromEntries(p.params.map((x) => [x.key, x.default]));

const fluid = byId('vl10-luc-can-luc-nang');
const hidden = generateHiddenParams(fluid.hidden, 42);
const ctxOf = (params: Record<string, number>, seed = 1): SolveContext => ({ plugin: fluid, params, hidden, ppe: PPE, rng: mulberry32(seed) });
const trial = (index: number, over: Record<string, number>, extra: Partial<TrialRecord> = {}): TrialRecord => {
  const params = { ...defaults(fluid), ...over };
  return { index, params, values: getSolver(fluid.solverId).measure(ctxOf(params, index)).values, at: index, ...extra };
};
const falls = [1, 2, 3].map((i) => trial(i, {}));
/** Cân lực kế SAU CÙNG, trong chất lỏng khác với các lần rơi */
const weigh = trial(4, { mode: 1, liquid: 0, vol: 100 });

describe('trueResult nhận các lần đo hợp lệ', () => {
  afterEach(() => vi.restoreAllMocks());

  it('bộ giải chọn được cấu hình từ các lần đo, kể cả khi lần cuối là cân lực kế', () => {
    const solver = getSolver(fluid.solverId);
    const original = solver.trueResult.bind(solver);
    const expected = original(ctxOf(falls[2].params));
    // Bộ giải dùng hợp đồng mới: lấy cấu hình của lần RƠI cuối trong các lần đo được đưa vào
    const spy = vi.spyOn(solver, 'trueResult').mockImplementation((ctx, trials) => {
      const last = (trials ?? []).filter((t) => t.params.mode === 0).pop();
      return original(last ? { ...ctx, params: last.params } : ctx);
    });
    const trials = [...falls, weigh];
    expect(computeResult(fluid, trials, ctxOf(weigh.params)).truth).toBeCloseTo(expected, 9);
    expect(spy.mock.calls[0][1]).toEqual(trials);
  });

  it('lần đo bị đánh dấu lỗi không đưa cho bộ giải và không quyết định cấu hình của đáp án', () => {
    const spy = vi.spyOn(getSolver(fluid.solverId), 'trueResult');
    const bad = trial(4, { liquid: 0, d: 20 }, { flagged: true });
    const r = computeResult(fluid, [...falls, bad], ctxOf(bad.params));
    expect(spy.mock.calls[0][1]).toEqual(falls);
    expect(spy.mock.calls[0][0].params).toEqual(falls[2].params);
    expect(Math.abs(r.estimate - r.truth) / r.truth).toBeLessThan(0.05);
  });

  it('chưa có lần đo nào: dùng thông số đang chọn; bộ giải lỗi → NaN, không ném lỗi', () => {
    const params = { ...defaults(fluid), d: 14 };
    expect(computeResult(fluid, [], ctxOf(params)).truth).toBeCloseTo(getSolver(fluid.solverId).trueResult(ctxOf(params)), 9);
    vi.spyOn(getSolver(fluid.solverId), 'trueResult').mockImplementation(() => {
      throw new Error('hỏng');
    });
    expect(computeResult(fluid, falls, ctxOf(params)).truth).toBeNaN();
  });

  it('Trợ lý AI: lưới chặn lộ đáp số dùng cả đáp án theo thông số đang chọn lẫn theo các lần đo hợp lệ', () => {
    useLabStore.setState({ plugin: fluid, hidden, params: weigh.params, trials: [...falls, { ...weigh, flagged: true }], ppe: PPE });
    const spy = vi.spyOn(getSolver(fluid.solverId), 'trueResult');
    const out = lessonTruths();
    expect(out).toHaveLength(2);
    expect(out[1]).toBeCloseTo(computeResult(fluid, falls, ctxOf(weigh.params)).truth, 9);
    expect(spy.mock.calls[0][1]).toEqual([]);
    expect(spy.mock.calls[1][1]).toEqual(falls);
  });
});
