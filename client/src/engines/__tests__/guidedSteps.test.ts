/**
 * Kiểm thử "Hướng dẫn từng bước": tự chuyển bước khi làm thật, gợi ý 3 nấc, tách theo tài khoản, bài chưa có
 * bước chi tiết, dữ liệu 24 bài hợp lệ, không lộ đáp số, ngữ cảnh gửi Trợ lý AI và dòng trên phiếu A4.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { fallbackGuidedSteps, GUIDED_STEPS, guidedStepsFor, hasDetailedGuide } from '../../data/guidedSteps';
import { activeTarget, conditionMet, guidedKey, guidedReportLine, guidedView, hintButtonLabel, loadGuided, runOf, saveGuided, shownHints, totalHints, withRun } from '../../utils/guidedSteps';
import type { KeyValueStore } from '../../utils/processSteps';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import { currentGuidedSnapshot, currentGuidedStepOf, useGuidedStore } from '../../store/useGuidedStore';
import { aiContext, publicLessonText, revealsAnswer, smartTutorReply, type TutorSituation } from '../tutorBrain';
import { getSolver } from '../solverRegistry';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import type { GuidedStep, LabPluginDef, PpeState } from '../../types/lab';

const HOA17 = 'hh10-enthalpy-zn-cuso4';
const FULL_PPE: PpeState = { goggles: true, gloves: true, labelCheck: true };
const PRE_DONE = { preSubmitted: true, preAnswers: [0, 0, 0] };
const lab = useLabStore.getState;
const guide = useGuidedStore.getState;
const byId = (id: string): LabPluginDef => {
  const p = BUILTIN_PLUGINS.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
const currentStep = (): GuidedStep => {
  const s = currentGuidedStepOf(guide().view);
  if (!s) throw new Error('đã hết bước');
  return s;
};

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

/** Đo một lần và ghi vào bảng */
function measureOnce(): void {
  const r = lab().takeMeasurement();
  expect(r.ok, r.message).toBe(true);
  lab().commitPending();
}

/** Làm đúng việc mà bước hướng dẫn đang yêu cầu, bằng hành động thật của bài */
function doGuided(step: GuidedStep): void {
  const c = step.done;
  const p = lab().plugin;
  if (c.kind === 'phase' && c.phase === 'pretest') useLabStore.setState({ ...PRE_DONE });
  else if (c.kind === 'phase' && c.phase === 'ppe') useLabStore.setState({ ppe: { ...FULL_PPE } });
  else if (c.kind === 'phase') useLabStore.setState({ submitted: true, postSubmitted: true });
  else if (c.kind === 'param') lab().setParam(c.key, c.in[0]);
  else if (c.kind === 'step') {
    const def = p.steps.find((s) => s.id === c.stepId);
    if (def?.action === 'measure') lab().takeMeasurement();
    else lab().performCurrentStep();
  } else if (c.kind === 'trials') {
    if (lab().pendingTrial) lab().commitPending();
    // Bước yêu cầu chỉnh một thông số tới khi số đo đạt (điểm cuối chuẩn độ): dò dần như học sinh nhỏ từng chút
    const swept = step.targetId?.startsWith('param:') ? p.params.find((x) => `param:${x.key}` === step.targetId) : undefined;
    const limit = swept ? Math.ceil((swept.max - swept.min) / swept.step) + 1 : 60;
    for (let i = 0; i < limit && !conditionMet({ ...c, stepId: undefined }, lab()); i++) {
      if (swept) lab().setParam(swept.key, swept.min + i * swept.step);
      if (c.where) lab().setParam(c.where.key, c.where.value);
      for (const k of c.vary?.keys ?? []) {
        const d = p.params.find((x) => x.key === k);
        if (d) lab().setParam(k, Math.min(d.max, d.min + (i % (Math.round((d.max - d.min) / d.step) + 1)) * d.step));
      }
      measureOnce();
    }
    if (c.stepId && !lab().completedSteps.includes(c.stepId)) lab().performCurrentStep();
  } else if (c.kind === 'result') lab().setStudentValue('1');
  else lab().setConclusion('Em thấy số liệu thay đổi theo điều kiện thí nghiệm.');
}

beforeEach(() => {
  useLabStore.setState({ plugins: BUILTIN_PLUGINS, session: null });
});

describe('Hướng dẫn từng bước — tự chuyển bước', () => {
  it.each(BUILTIN_PLUGINS.map((p) => [p.shortTitle, p.id] as const))('%s: làm đúng việc được chỉ thì đi hết các bước', (_title, id) => {
    lab().loadPlugin(id);
    guide().setMode('guided');
    const total = guide().view.steps.length;
    const seen: string[] = [];
    for (let i = 0; i < total && guide().view.current >= 0; i++) {
      const step = currentStep();
      seen.push(step.id);
      expect(guide().target, `${id}/${step.id} phải có thứ để làm sáng`).not.toBeNull();
      doGuided(step);
      expect(currentGuidedStepOf(guide().view)?.id, `${id}/${step.id} chưa tự chuyển`).not.toBe(step.id);
    }
    expect(guide().view.current, `còn lại: ${currentGuidedStepOf(guide().view)?.id ?? ''}`).toBe(-1);
    expect(guide().target).toBeNull();
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('chỉ có đúng một bước hiện tại, chưa làm thì không tự qua', () => {
    lab().loadPlugin(HOA17);
    expect(currentStep().id).toBe('pretest');
    expect(guide().view.states.filter((x) => x === 'current')).toHaveLength(1);
    useLabStore.setState({ ...PRE_DONE });
    expect(currentStep().id).toBe('ppe');
    lab().togglePpe('goggles');
    expect(currentStep().id).toBe('ppe');
  });

  it('có số đo chờ ghi → làm sáng nút chính, không làm sáng dụng cụ', () => {
    lab().loadPlugin(HOA17);
    useLabStore.setState({ ...PRE_DONE, ppe: { ...FULL_PPE } });
    for (let i = 0; i < 3; i++) doGuided(currentStep());
    expect(guide().target).toBe('scene:reagent-b');
    lab().takeMeasurement();
    expect(currentStep().id).toBe('commit');
    expect(guide().target).toBe('ui:primary');
  });

  it('Tự thực hành: tắt làm sáng ngay, không nhắc; bật lại thì chỉ đúng bước cũ', () => {
    lab().loadPlugin(HOA17);
    guide().setMode('guided');
    expect(guide().target).toBe('ui:pretest');
    guide().setMode('self');
    expect(guide().target).toBeNull();
    guide().nudgeNow();
    guide().noteAttempt(false);
    guide().noteAttempt(false);
    expect(guide().nudge).toBe(false);
    guide().setMode('guided');
    expect(guide().target).toBe('ui:pretest');
  });
});

describe('Gợi ý 3 nấc và lời nhắc', () => {
  it('mở lần lượt 3 nấc rồi dừng; màn hình cảm ứng có thao tác riêng ở nấc 3', () => {
    const step = guidedStepsFor(byId(HOA17)).find((s) => s.id === 's1');
    if (!step?.touchHint) throw new Error('thiếu gợi ý cảm ứng');
    expect(shownHints(step, 0, false)).toEqual([]);
    expect(shownHints(step, 1, false)).toEqual([step.hintLevels[0]]);
    expect(shownHints(step, 2, false)).toHaveLength(2);
    expect(shownHints(step, 3, false)).toEqual(step.hintLevels);
    expect(shownHints(step, 3, true)[2]).toBe(step.touchHint);
    expect([0, 1, 2, 3].map(hintButtonLabel)).toEqual(['Gợi ý (1/3)', 'Gợi ý (2/3)', 'Gợi ý (3/3)', 'Gợi ý (3/3)']);
    lab().loadPlugin(HOA17);
    for (let i = 0; i < 5; i++) guide().revealHint();
    expect(currentGuidedSnapshot()).toMatchObject({ totalHints: 3, step: { order: 1, hintsUsed: 3 } });
  });

  it('nhắc sau 2 lần sai liên tiếp; làm đúng thì đếm lại; đã tắt thì không nhắc lại ở bước đó', () => {
    lab().loadPlugin(HOA17);
    // Ép một lượt làm mới: hai lần mở bài trong cùng một mili giây cho cùng startedAt, còn giữ gợi ý của test trước
    useLabStore.setState({ startedAt: lab().startedAt + 1 });
    guide().setMode('guided');
    guide().noteAttempt(false);
    guide().noteAttempt(true);
    guide().noteAttempt(false);
    expect(guide().nudge).toBe(false);
    guide().noteAttempt(false);
    expect(guide().nudge).toBe(true);
    guide().closeNudge();
    guide().nudgeNow();
    expect(guide().nudge).toBe(false);
    useLabStore.setState({ ...PRE_DONE });
    guide().nudgeNow();
    expect(guide().nudge).toBe(true);
    guide().revealHint();
    expect(guide().nudge).toBe(false);
  });
});

describe('Lưu theo tài khoản', () => {
  it('mỗi tài khoản và mỗi bài một khóa riêng', () => {
    const kv = memoryStore();
    const run = { startedAt: 5, done: ['a'], hints: { s1: 2 } };
    saveGuided(kv, '10A1-HS01', HOA17, withRun({ mode: 'self', runs: [] }, run));
    expect(loadGuided(kv, '10A1-HS01', HOA17)).toEqual({ mode: 'self', runs: [run] });
    expect(loadGuided(kv, '10A1-HS02', HOA17)).toEqual({ mode: 'guided', runs: [] });
    expect(loadGuided(kv, '10A1-HS01', 'bai-khac').mode).toBe('guided');
    expect([...kv.data.keys()]).toEqual(['atomix_guided:10A1-HS01:' + HOA17]);
    expect(guidedKey('', 'x')).toBe('atomix_guided:khach:x');
  });

  it('lượt làm mới bắt đầu từ 0 gợi ý; bản ghi hỏng → mặc định', () => {
    const rec = withRun({ mode: 'guided', runs: [] }, { startedAt: 1, done: [], hints: { s1: 3, s2: 1 } });
    expect(totalHints(runOf(rec, 1))).toBe(4);
    expect(totalHints(runOf(rec, 2))).toBe(0);
    const kv = memoryStore();
    kv.setItem(guidedKey('khach', 'x'), '{hỏng');
    expect(loadGuided(kv, 'khach', 'x')).toEqual({ mode: 'guided', runs: [] });
  });
});

describe('Dữ liệu bước hướng dẫn', () => {
  it('cả 24 bài có bước chi tiết, khớp với thao tác thật của bài', () => {
    expect(BUILTIN_PLUGINS).toHaveLength(24);
    expect(BUILTIN_PLUGINS.filter((p) => !hasDetailedGuide(p)).map((p) => p.id)).toEqual([]);
    expect(Object.keys(GUIDED_STEPS).sort()).toEqual(BUILTIN_PLUGINS.map((p) => p.id).sort());
  });

  it('mỗi bước: tiêu đề ≤ 10 từ, một câu hướng dẫn, đủ 3 gợi ý khác nhau, thứ tự liên tục', () => {
    for (const p of BUILTIN_PLUGINS) {
      const steps = guidedStepsFor(p);
      expect(steps.map((s) => s.order)).toEqual(steps.map((_, i) => i + 1));
      expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
      for (const s of steps) {
        const at = `${p.id}/${s.id}`;
        expect(s.title.split(/\s+/).length, at).toBeLessThanOrEqual(10);
        expect(s.instruction.match(/[.!?](\s|$)/g)?.length, at).toBe(1);
        expect(s.hintLevels.every((h) => h.trim().length > 10), at).toBe(true);
        expect(new Set(s.hintLevels).size, at).toBe(3);
        expect(s.targetId, at).toBeTruthy();
      }
    }
  });

  it('không câu chữ nào lộ đáp số của bài', () => {
    for (const p of BUILTIN_PLUGINS) {
      const params = Object.fromEntries(p.params.map((d) => [d.key, d.default]));
      for (const seed of [1, 12345, 987]) {
        const truth = getSolver(p.solverId).trueResult({ plugin: p, params, hidden: generateHiddenParams(p.hidden, seed), ppe: FULL_PPE, rng: mulberry32(1) });
        for (const s of guidedStepsFor(p)) {
          // Nhãn giao diện "A4", "3D", "MC964" không phải số đo (bộ trích số bỏ qua chữ số dính sau chữ cái)
          const text = [s.title, s.instruction, ...s.hintLevels, s.touchHint ?? ''].join('\n').replace(/\b3D\b|quy trình 5 bước/g, '');
          expect(revealsAnswer(text, truth, p.result.tolerancePercent, publicLessonText(p)), `${p.id}/${s.id} đáp số ${truth}`).toBe(false);
        }
      }
    }
  });

  it('bài chưa khai báo hoặc giáo viên đã đổi thao tác → hướng dẫn cơ bản theo quy trình 5 bước', () => {
    const custom: LabPluginDef = { ...byId(HOA17), id: 'bai-tu-tao' };
    expect(hasDetailedGuide(custom)).toBe(false);
    expect(guidedStepsFor(custom).map((s) => s.phase)).toEqual(['pretest', 'ppe', 'simulate', 'data', 'data', 'report']);
    const edited: LabPluginDef = { ...byId(HOA17), steps: byId(HOA17).steps.slice(0, 3) };
    expect(hasDetailedGuide(edited)).toBe(false);
    const bare = fallbackGuidedSteps({ ...custom, preQuiz: [], ppeRequired: [] });
    expect(bare[0]).toMatchObject({ id: 'simulate', order: 1 });
    lab().loadPlugin(HOA17);
    const view = guidedView(bare, lab());
    expect(activeTarget(bare[view.current], lab())).toBe('scene:reagent-a');
  });
});

describe('Trợ lý AI và phiếu báo cáo', () => {
  const sit = (over: Partial<TutorSituation>): TutorSituation => ({ plugin: byId(HOA17), stepIndex: 1, ppe: FULL_PPE, preSubmitted: true, postSubmitted: false, submitted: false, trials: [], studentValue: '', conclusion: '', ...over });
  const currentGuidedStep = { title: 'Đặt cốc nhiệt lượng kế', order: 4, total: 11, hintsUsed: 2 };

  it('ngữ cảnh AI có tên bước, thứ tự, số gợi ý; tắt hướng dẫn thì không có', () => {
    const text = aiContext(sit({ currentGuidedStep }), 'C = 0,5');
    expect(text).toContain('bước 4/11 "Đặt cốc nhiệt lượng kế"');
    expect(text).toContain('đã xem 2/3 gợi ý');
    expect(aiContext(sit({ currentGuidedStep: null }), 'C = 0,5')).not.toContain('Hướng dẫn từng bước');
    expect(smartTutorReply(sit({ currentGuidedStep }), 'Em nên làm gì tiếp theo?', 0)).toContain('Đặt cốc nhiệt lượng kế');
  });

  it('ngữ cảnh AI không chứa thông số ẩn hay đáp số', () => {
    lab().loadPlugin(HOA17);
    expect(Object.keys(currentGuidedSnapshot().step ?? {}).sort()).toEqual(['hintsUsed', 'order', 'title', 'total']);
    const hiddenKeys = Object.keys(lab().hidden);
    const text = aiContext(sit({ currentGuidedStep }), '');
    for (const k of hiddenKeys) expect(text).not.toContain(`${k}=`);
  });

  it('dòng ghi trên phiếu A4', () => {
    expect(guidedReportLine('guided', 4)).toBe('Hướng dẫn · đã dùng gợi ý 4 lần');
    expect(guidedReportLine('self', 0)).toBe('Tự thực hành · không dùng gợi ý');
  });
});
