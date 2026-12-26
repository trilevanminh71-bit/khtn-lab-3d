/**
 * Tiện ích dùng chung cho kiểm thử các bài Vật lí: dựng ngữ cảnh, đo bằng bộ giải THẬT, kiểm tra trước khi nộp và chấm điểm
 * qua đúng các hàm giao diện đang dùng; giả lập canvas 2D để dựng được cảnh 3D trong Node (không cần trình duyệt).
 */
import { vi } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { GradeReport, LabPluginDef, SolveContext, TrialRecord } from '../../types/lab';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { checkSubmission } from '../../utils/submitCheck';
import { computeResult, validTrials } from '../../utils/trialTable';
import { gradeSubmission } from '../gradingEngine';
import { getSolver } from '../solverRegistry';

export const PPE = { goggles: true, gloves: true, labelCheck: true };
export const lesson = (id: string): LabPluginDef => {
  const p = BUILTIN_PLUGINS.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
export const defaultsOf = (p: LabPluginDef): Record<string, number> => Object.fromEntries(p.params.map((x) => [x.key, x.default]));

export function ctxOf(p: LabPluginDef, over: Record<string, number>, seed: number, hidden = generateHiddenParams(p.hidden, seed)): SolveContext {
  return { plugin: p, params: { ...defaultsOf(p), ...over }, hidden, ppe: PPE, rng: mulberry32(seed) };
}

/** Đo lần lượt từng bộ thông số bằng bộ giải thật; thông số ẩn cố định theo seed của học sinh */
export function measureAll(p: LabPluginDef, sets: Array<Record<string, number>>, seed: number, hidden = generateHiddenParams(p.hidden, seed)): TrialRecord[] {
  return sets.map((over, i) => {
    const ctx = ctxOf(p, over, seed * 131 + i, hidden);
    return { index: i + 1, params: ctx.params, values: getSolver(p.solverId).measure(ctx).values, at: i };
  });
}

export function blockersOf(p: LabPluginDef, trials: TrialRecord[], ctx: SolveContext, studentValue: string): string[] {
  return checkSubmission({ plugin: p, trials, studentValue, conclusion: 'Kết quả đo phù hợp với lí thuyết trong sai số.', startedAt: 0, preAnswers: [0], ctx }).blockers;
}

export function gradeOf(p: LabPluginDef, trials: TrialRecord[], ctx: SolveContext, studentValue: number): GradeReport {
  const { truth, estimate } = computeResult(p, trials, ctx);
  return gradeSubmission({ plugin: p, trials: validTrials(p, trials), studentValue, trueValue: truth, completedSteps: [], ppe: PPE, incidentCount: 0, conclusion: '', meniscusErrorMl: null }, estimate);
}

/** Canvas 2D giả: mọi lệnh vẽ là hàm rỗng, chỉ `measureText` và ảnh điểm trả về dữ liệu tối thiểu */
export function stubCanvas(): void {
  const context = (): unknown =>
    new Proxy({} as Record<string | symbol, unknown>, {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'getImageData' || k === 'createImageData') return (...a: number[]) => ({ data: new Uint8ClampedArray((a[a.length - 2] || 1) * (a[a.length - 1] || 1) * 4) });
        return () => ({ addColorStop: () => undefined });
      },
      set: (t, k, v) => {
        t[k] = v;
        return true;
      }
    });
  vi.stubGlobal('document', {
    createElement: () => {
      const c = context();
      return { width: 1, height: 1, style: {}, getContext: () => c };
    }
  });
}
