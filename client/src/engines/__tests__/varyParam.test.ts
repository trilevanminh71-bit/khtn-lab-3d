/**
 * Kiểm thử quy tắc validity.varyParam (phải đo ở nhiều giá trị khác nhau của một thông số): số lần còn thiếu, chặn nộp,
 * thao tác chốt số liệu và điểm "Số lần đo". Bài không khai báo quy tắc thì mọi thứ như cũ.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { GradeCriterion, LabPluginDef, TrialRecord } from '../../types/lab';
import { mulberry32 } from '../../utils/randomizer';
import { checkSubmission } from '../../utils/submitCheck';
import { trialNeed } from '../../utils/trialTable';
import { gradeSubmission } from '../gradingEngine';

const PPE = { goggles: true, gloves: true, labelCheck: true };
/** Bài S/V: hướng dẫn yêu cầu 4 bán kính khác nhau, minTrials = 4 */
const plain: LabPluginDef = { ...(BUILTIN_PLUGINS.find((p) => p.solverId === 'prokaryote-sv') as LabPluginDef), validity: undefined };
const vary: LabPluginDef = { ...plain, validity: { varyParam: { key: 'r', minDistinct: 4 } } };
const defaults = Object.fromEntries(plain.params.map((p) => [p.key, p.default]));
const at = (radii: number[], extra: Partial<TrialRecord> = {}): TrialRecord[] =>
  radii.map((r, i) => ({ index: i + 1, params: { ...defaults, r }, values: { S: 4 * Math.PI * r * r, V: (4 / 3) * Math.PI * r ** 3 }, at: i, ...extra }));

const check = (plugin: LabPluginDef, trials: TrialRecord[]): string[] =>
  checkSubmission({
    plugin,
    trials,
    studentValue: '6',
    conclusion: 'Tế bào càng nhỏ thì S/V càng lớn.',
    startedAt: 0,
    preAnswers: [0],
    ctx: { plugin, params: defaults, hidden: {}, ppe: PPE, rng: mulberry32(1) }
  }).blockers;
const score = (plugin: LabPluginDef, trials: TrialRecord[]): GradeCriterion =>
  gradeSubmission({ plugin, trials, studentValue: 6, trueValue: 6, completedSteps: [], ppe: PPE, incidentCount: 0, conclusion: '', meniscusErrorMl: null }, 6).criteria.find((c) => c.id === 'trials') as GradeCriterion;

describe('validity.varyParam', () => {
  afterEach(() => useLabStore.setState({ plugin: BUILTIN_PLUGINS[0], trials: [], completedSteps: [] }));

  it('đo lặp 4 lần cùng một giá trị: còn thiếu 3, không cho nộp, trừ điểm số lần đo', () => {
    const same = at([0.5, 0.5, 0.5, 0.5]);
    expect(trialNeed(vary, same).more).toBe(3);
    const msg = 'Cần đo ở ít nhất 4 giá trị "Bán kính tế bào" khác nhau (đang có 1).';
    expect(trialNeed(vary, same).varyMessage).toBe(msg);
    expect(check(vary, same)).toEqual([msg]);
    expect(score(vary, same).earned).toBe(3);
    expect(score(vary, same).explanation).toContain('1/4 giá trị khác nhau của "Bán kính tế bào"');
  });

  it('đủ 4 giá trị khác nhau: không còn thiếu, nộp được, đủ điểm', () => {
    const ok = at([4, 2, 1, 0.5]);
    expect(trialNeed(vary, ok)).toEqual({ more: 0, varyMessage: null });
    expect(check(vary, ok)).toEqual([]);
    expect(score(vary, ok).earned).toBe(10);
  });

  it('lần đo bị loại không được tính là một giá trị; sai số dấu phẩy động không tạo giá trị mới', () => {
    const flagged = at([0.5, 1, 2, 4]).map((t, i) => (i === 3 ? { ...t, flagged: true } : t));
    expect(trialNeed(vary, flagged).more).toBe(1);
    expect(trialNeed(vary, at([0.3, 0.1 + 0.2, 1, 2])).more).toBe(1);
  });

  it('thiếu cả số lần lẫn số giá trị: lấy phần thiếu nhiều hơn', () => {
    expect(trialNeed(vary, at([0.5, 0.5])).more).toBe(3);
    expect(trialNeed(vary, at([0.5, 1])).more).toBe(2);
  });

  it('thao tác chốt số liệu bị giữ lại tới khi đủ giá trị khác nhau', () => {
    const before = vary.steps.slice(0, vary.steps.findIndex((s) => s.action === 'record')).map((s) => s.id);
    useLabStore.setState({ plugin: vary, trials: at([0.5, 0.5, 0.5, 0.5]), completedSteps: before, ppe: PPE, sandboxOn: false });
    const blocked = useLabStore.getState().performCurrentStep();
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain('Bán kính tế bào');
    useLabStore.setState({ trials: at([0.5, 1, 2, 4]) });
    expect(useLabStore.getState().performCurrentStep().ok).toBe(true);
  });

  it('bài không khai báo quy tắc: đo lặp cùng giá trị vẫn đủ như cũ', () => {
    const same = at([0.5, 0.5, 0.5, 0.5]);
    expect(trialNeed(plain, same)).toEqual({ more: 0, varyMessage: null });
    expect(check(plain, same)).toEqual([]);
    expect(score(plain, same).earned).toBe(10);
  });

  it('quy tắc trỏ tới thông số không tồn tại → bỏ qua, không khóa bài', () => {
    const broken: LabPluginDef = { ...plain, validity: { varyParam: { key: 'khong-co', minDistinct: 4 } } };
    expect(trialNeed(broken, at([1, 1, 1, 1])).more).toBe(0);
  });

  it('mọi bài mặc định có khai báo quy tắc đều thực hiện được', () => {
    for (const p of BUILTIN_PLUGINS) {
      const rule = p.validity?.varyParam;
      if (!rule) continue;
      const def = p.params.find((x) => x.key === rule.key);
      expect(def, p.id).toBeDefined();
      if (!def) continue;
      expect(p.validity?.fixedParams ?? [], p.id).not.toContain(rule.key);
      expect(def.options?.length ?? Math.floor((def.max - def.min) / def.step + 1e-9) + 1, p.id).toBeGreaterThanOrEqual(rule.minDistinct);
    }
  });
});
