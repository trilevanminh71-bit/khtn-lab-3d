/**
 * Kiểm thử lí do cụ thể khi lần đo chưa đạt: bộ giải có `rejectionReason` thì câu đó thay cho thông báo chung của bài,
 * cả ở bảng điều khiển lẫn khi bấm "Ghi vào bảng"; bộ giải không có thì giữ nguyên thông báo cũ.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef, LabSolver, TrialRecord } from '../../types/lab';
import { rejectionMessage } from '../../utils/trialTable';
import { getSolver } from '../solverRegistry';

const titration = BUILTIN_PLUGINS.find((p) => p.validity?.requireEq) as LabPluginDef;
const solver = getSolver(titration.solverId) as LabSolver;
const params = Object.fromEntries(titration.params.map((p) => [p.key, p.default]));
/** Số đo thỏa mọi quy tắc của bài, riêng `endpoint` do từng ca kiểm thử chọn */
const passing = { ...titration.validity?.requireEq, ...Object.fromEntries((titration.validity?.nonZero ?? []).map((k) => [k, 1])) };
const trial = (endpoint: number): TrialRecord => ({ index: 1, params, values: { ...passing, endpoint }, at: 0 });
const ctx = () => ({ ...useLabStore.getState().solveContext(), plugin: titration });
const original = solver.rejectionReason;

describe('Lí do cụ thể khi lần đo chưa đạt', () => {
  afterEach(() => {
    solver.rejectionReason = original;
    useLabStore.setState({ plugin: BUILTIN_PLUGINS[0], pendingTrial: null });
  });

  it('bộ giải không nêu lí do → thông báo chung của bài, rồi tới câu mặc định', () => {
    solver.rejectionReason = undefined;
    expect(rejectionMessage(titration, trial(0), ctx())).toBe(titration.validity?.notReadyMessage);
    const bare: LabPluginDef = { ...titration, validity: { requireEq: { endpoint: 1 } } };
    expect(rejectionMessage(bare, trial(0), ctx())).toBe('Lần đo chưa đạt: Chưa đạt điểm cuối.');
  });

  it('bộ giải nêu lí do → dùng lí do đó, tính theo thông số của chính lần đo', () => {
    solver.rejectionReason = (t, c) => `Lí do ${t.values.endpoint} / ${c.params === t.params}`;
    expect(rejectionMessage(titration, trial(0), ctx())).toBe('Lí do 0 / true');
    useLabStore.setState({ plugin: titration, pendingTrial: trial(0), trials: [], sandboxOn: false });
    expect(useLabStore.getState().commitPending()).toEqual({ ok: false, message: 'Lí do 0 / true' });
  });

  it('lần đo đạt → không có thông báo, không hỏi bộ giải', () => {
    solver.rejectionReason = () => 'không được hiện';
    expect(rejectionMessage(titration, trial(1), ctx())).toBeNull();
  });

  it('bộ giải trả null hoặc ném lỗi → quay về thông báo chung', () => {
    solver.rejectionReason = () => null;
    expect(rejectionMessage(titration, trial(0), ctx())).toBe(titration.validity?.notReadyMessage);
    solver.rejectionReason = () => {
      throw new Error('hỏng');
    };
    expect(rejectionMessage(titration, trial(0), ctx())).toBe(titration.validity?.notReadyMessage);
  });
});
