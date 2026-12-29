/**
 * Kiểm thử rà soát khoa học và chấm điểm: cấu hình đáp án bài Lực cản, ước lượng nhiệt độ tối ưu khi học sinh
 * có khảo sát thêm pH, đọc số âm gõ dấu trừ Unicode, từ khóa kết luận viết "tỷ" / "oxy hóa".
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { parseViNumber } from '../../services/appServices';
import type { LabPluginDef, SolveContext, TrialRecord } from '../../types/lab';
import { mulberry32 } from '../../utils/randomizer';
import { computeResult } from '../../utils/trialTable';
import { amylaseActivity, starchClearTime } from '../biology/biologySolver';
import { gradeSubmission } from '../gradingEngine';
import { getSolver } from '../solverRegistry';

const PPE = { goggles: true, gloves: true, labelCheck: true };
const byId = (id: string): LabPluginDef => BUILTIN_PLUGINS.find((p) => p.id === id) as LabPluginDef;
const defaults = (p: LabPluginDef): Record<string, number> => Object.fromEntries(p.params.map((x) => [x.key, x.default]));

describe('Lực cản và lực nâng: cân lực kế sau cùng không làm đổi cấu hình rơi', () => {
  const plugin = byId('vl10-luc-can-luc-nang');
  const hidden = { kEta: 1.05, kCd: 0.97 };
  const ctxOf = (params: Record<string, number>): SolveContext => ({ plugin, params, hidden, ppe: PPE, rng: mulberry32(7) });
  const trial = (index: number, over: Record<string, number>): TrialRecord => {
    const params = { ...defaults(plugin), ...over };
    return { index, params, values: getSolver(plugin.solverId).measure(ctxOf(params)).values, at: index };
  };
  const falls = [1, 2, 3].map((i) => trial(i, {}));
  const weigh = trial(4, { mode: 1, liquid: 0, vol: 100 });

  it('đáp án và ước lượng vẫn theo lần RƠI cuối', () => {
    const only = computeResult(plugin, falls, ctxOf(falls[2].params));
    const mixed = computeResult(plugin, [...falls, weigh], ctxOf(weigh.params));
    expect(mixed.truth).toBeCloseTo(only.truth, 9);
    expect(mixed.estimate).toBeCloseTo(only.estimate, 9);
  });
});

describe('Amylase: khảo sát pH không làm lệch nhiệt độ tối ưu suy từ số liệu', () => {
  const plugin = byId('sh10-enzyme-amylase');
  const trial = (index: number, T: number, pH: number): TrialRecord => ({
    index,
    params: { T, pH },
    values: { t: Math.round(starchClearTime(3, amylaseActivity(T, pH, 37, 6.8)) * 10) / 10 },
    at: index
  });
  const ctx: SolveContext = { plugin, params: { T: 37, pH: 5 }, hidden: { tOpt: 37, pHOpt: 6.8, t0: 3 }, ppe: PPE, rng: mulberry32(1) };

  it('chỉ dùng dãy pH có nhiều nhiệt độ nhất', () => {
    const series = [25, 30, 35, 40, 45].map((T, i) => trial(i + 1, T, 7));
    const alone = getSolver(plugin.solverId).estimateFromTrials(series, ctx);
    const mixed = getSolver(plugin.solverId).estimateFromTrials([...series, trial(6, 35, 5), trial(7, 35, 9)], ctx);
    expect(mixed).toBeCloseTo(alone, 9);
  });
});

describe('Đọc số và từ khóa khi chấm', () => {
  it('dấu trừ Unicode "−" / "–" được hiểu là số âm', () => {
    expect(parseViNumber('−209,5')).toBe(-209.5);
    expect(parseViNumber('–55.8')).toBe(-55.8);
  });

  const conclusionScore = (keyword: string, text: string): number =>
    gradeSubmission(
      { plugin: { ...BUILTIN_PLUGINS[0], conclusionKeywords: [keyword] }, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: PPE, incidentCount: 0, conclusion: text, meniscusErrorMl: null },
      1
    ).criteria.find((c) => c.id === 'conclusion')!.earned;

  it('"tỷ lệ" = "tỉ lệ", "oxy hoá" = "oxi hóa"', () => {
    expect(conclusionScore('tỉ lệ thuận', 'Gia tốc của xe tỷ lệ thuận với lực kéo tác dụng lên nó.')).toBe(10);
    expect(conclusionScore('chất oxi hóa', 'Potassium permanganate là chất oxy hoá trong phép chuẩn độ này.')).toBe(10);
  });
});
