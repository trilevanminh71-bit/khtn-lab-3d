/**
 * Nút chính "biết việc" (utils/primaryAction): một học sinh giả CHỈ bấm nút chính và làm đúng lời trên nút
 * phải đi hết 24 bài, không kẹt vòng lặp, và số liệu thu được đủ để nộp.
 */
import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { LabPluginDef, ParamDef } from '../../types/lab';
import { primaryAction, type PrimaryAction } from '../../utils/primaryAction';
import { checkSubmission } from '../../utils/submitCheck';
import { buildColumns, cellText, computeResult, rejectionMessage, validTrials } from '../../utils/trialTable';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { useLabStore } = await import('../../store/useLabStore');
const st = useLabStore.getState;

function actionNow(): PrimaryAction {
  const s = st();
  return primaryAction({
    plugin: s.plugin,
    trials: s.trials,
    params: s.params,
    completedSteps: s.completedSteps,
    activeIncidents: s.activeIncidents,
    pendingTrial: s.pendingTrial,
    pendingReady: true,
    paused: false,
    submitted: s.submitted,
    hasSession: !!s.session,
    ctx: s.solveContext()
  });
}

function open(plugin: LabPluginDef, student: string, start: 'default' | 'min' | 'max'): void {
  st().setSession({ studentName: 'Học sinh', studentCode: student, classCode: '10A1', seed: 1 });
  st().loadPlugin(plugin.id);
  const params = { ...st().params };
  if (start !== 'default') for (const p of plugin.params) params[p.key] = p[start];
  useLabStore.setState({ params, ppe: { goggles: true, gloves: true, labelCheck: true } });
}

const choices = (p: ParamDef): number[] => p.options?.map((o) => o.value) ?? Array.from({ length: Math.round((p.max - p.min) / p.step) + 1 }, (_, i) => Number((p.min + i * p.step).toFixed(6)));

/** Học sinh tự chọn: giá trị chưa có trong bảng, rải dần khắp khoảng cho phép */
function pickNew(p: ParamDef): number {
  const all = choices(p);
  const used = new Set([...st().trials.map((t) => t.params[p.key]), st().params[p.key]]);
  const spread = [0.75, 0.5, 0.25, 0.9, 0.35, 0.65, 0.1, 1, 0].map((f) => all[Math.round(f * (all.length - 1))]);
  return [...spread, ...all].find((v) => !used.has(v)) ?? all.find((v) => v !== st().params[p.key]) ?? all[0];
}

/** Bấm theo nút cho tới lúc nút bảo ghi kết quả. Trả về danh sách chữ trên nút đã bấm */
function followButton(maxPresses = 250): string[] {
  const seen: string[] = [];
  let lo = 0;
  let hi = 25;
  const state = (): string => JSON.stringify([actionNow(), st().params, st().trials.length, st().completedSteps.length, st().pendingTrial?.params, st().activeIncidents]);
  for (let n = 0; n < maxPresses; n++) {
    const a = actionNow();
    seen.push(a.label);
    if (a.kind === 'result') return seen;
    const before = state();
    if (a.kind === 'step') expect(st().performCurrentStep().ok, a.label).toBe(true);
    else if (a.kind === 'measure' || a.kind === 'remeasure') st().takeMeasurement();
    else if (a.kind === 'commit') expect(st().commitPending().ok, a.label).toBe(true);
    else if (a.kind === 'adjust') {
      const plugin = st().plugin;
      const def = plugin.params.find((p) => p.key === a.param);
      const pending = st().pendingTrial;
      if (def?.key === 'added') {
        // Chuẩn độ: học sinh đọc câu nhắc trên nút để biết phải nhỏ thêm hay bớt
        const why = pending ? rejectionMessage(plugin, pending, st().solveContext()) ?? '' : '';
        if (/Nhỏ thêm/.test(why)) lo = pending?.params.added ?? lo;
        else hi = pending?.params.added ?? hi;
        st().setParam('added', Number((Math.round(((lo + hi) / 2) / 0.05) * 0.05).toFixed(2)));
      } else if (def?.key === 'acid') st().setParam('acid', 5);
      else if (def && /^Chọn lại/.test(a.label)) st().setParam(def.key, def.options!.find((o) => a.help?.includes(o.label))!.value);
      else if (def && / như lần /.test(a.label)) st().setParam(def.key, validTrials(plugin, st().trials)[0].params[def.key]);
      else if (def) st().setParam(def.key, pickNew(def));
      else {
        // Cảnh báo sự cố: đưa lần lượt từng thông số về giá trị ban đầu của bài
        const wrong = plugin.params.find((p) => st().params[p.key] !== p.default);
        expect(wrong, a.label).toBeDefined();
        st().setParam(wrong!.key, wrong!.default);
      }
    } else expect.fail(`nút không mong đợi: ${a.kind}`);
    expect(state(), `${st().plugin.id}: bấm "${a.label}" mà không có gì đổi`).not.toBe(before);
  }
  throw new Error(`${st().plugin.id}: bấm ${maxPresses} lần vẫn chưa xong — ${seen.slice(-8).join(' | ')}`);
}

function blockers(): string[] {
  const s = st();
  const est = computeResult(s.plugin, s.trials, s.solveContext()).estimate;
  return checkSubmission({ plugin: s.plugin, trials: s.trials, studentValue: String(est), conclusion: 'Em đã đo đủ và rút ra kết luận.', startedAt: 0, preAnswers: [0], ctx: s.solveContext() }).blockers;
}

describe('Đánh dấu một lần đo lỗi → lần đó không còn được đếm (soát lỗi 4)', () => {
  for (const plugin of BUILTIN_PLUGINS) {
    it(plugin.shortTitle, () => {
      open(plugin, 'HS01', 'default');
      followButton();
      const need = validTrials(plugin, st().trials).length - plugin.minTrials;
      // Đánh dấu cho tới khi số lần đo hợp lệ tụt xuống dưới mức tối thiểu đúng 1 lần
      for (const t of validTrials(plugin, st().trials).slice(0, need + 1)) st().toggleTrialFlag(t.index);
      expect(actionNow().kind, actionNow().label).not.toBe('result');
      followButton();
      expect(blockers(), plugin.id).toEqual([]);
    });
  }

  it('bước ghi số liệu không cho qua khi một lần đo đã bị đánh dấu', () => {
    const plugin = BUILTIN_PLUGINS.find((p) => !p.validity && p.steps.some((s) => s.action === 'record'))!;
    open(plugin, 'HS01', 'default');
    for (let n = 0; n < 250 && actionNow().label !== 'Đủ số lần đo – sang bước sau'; n++) {
      const a = actionNow();
      if (a.kind === 'step') st().performCurrentStep();
      else if (a.kind === 'commit') st().commitPending();
      else st().takeMeasurement();
    }
    expect(actionNow().label).toBe('Đủ số lần đo – sang bước sau');
    st().toggleTrialFlag(1);
    expect(st().performCurrentStep()).toEqual({ ok: false, message: 'Cần đo thêm 1 lần.' });
  });
});

describe('Chỉ bấm nút chính và làm theo lời nút thì đi hết được mọi bài', () => {
  for (const plugin of BUILTIN_PLUGINS) {
    it(plugin.shortTitle, () => {
      for (const start of ['default', 'min', 'max'] as const) {
        for (const student of ['HS01', 'HS02', 'HS03']) {
          open(plugin, student, start);
          followButton();
          expect(blockers(), `${plugin.id} ${start} ${student}`).toEqual([]);
        }
      }
    });
  }

  it('bài có quy tắc "nhiều giá trị khác nhau" không ghi trùng lần nào', () => {
    for (const plugin of BUILTIN_PLUGINS.filter((p) => p.validity?.varyParam)) {
      open(plugin, 'HS01', 'default');
      followButton();
      const key = plugin.validity!.varyParam!.key;
      expect(new Set(st().trials.map((t) => t.params[key])).size, plugin.id).toBe(st().trials.length);
      expect(st().trials.length, plugin.id).toBe(plugin.minTrials);
    }
  });
});

describe('Chữ trên nút ở đúng chỗ báo cáo soi lỗi', () => {
  /** Làm tới lúc đã ghi lần đo đầu tiên */
  function firstRow(id: string): void {
    open(BUILTIN_PLUGINS.find((p) => p.id === id)!, 'HS01', 'default');
    for (let n = 0; n < 10 && !st().trials.length; n++) {
      const a = actionNow();
      if (a.kind === 'step') st().performCurrentStep();
      else if (a.kind === 'measure') st().takeMeasurement();
      else st().commitPending();
    }
    expect(st().trials).toHaveLength(1);
  }

  it.each([
    ['vl10-suat-dien-dong-pin', 'Đổi biến trở R rồi đo', 'R'],
    ['sh10-te-bao-nhan-so', 'Đổi bán kính tế bào rồi đo', 'r'],
    ['sh10-enzyme-protease-amylase', 'Đổi điều kiện xử lí rồi đo', 'cond']
  ])('%s: giá trị đang chọn đã có trong bảng → "%s"', (id, label, param) => {
    firstRow(id);
    const a = actionNow();
    expect([a.kind, a.label, a.param]).toEqual(['adjust', label, param]);
    st().setParam(param, pickNew(st().plugin.params.find((p) => p.key === param)!));
    expect(actionNow().kind).toBe('measure');
    expect(actionNow().label).toContain('tiếp (còn');
  });

  const titrationAtFirstMeasure = (): void => {
    open(BUILTIN_PLUGINS.find((p) => p.id === 'hh10-chuan-do-permanganate')!, 'HS01', 'default');
    while (actionNow().kind === 'step') st().performCurrentStep();
    st().takeMeasurement();
  };

  it('chuẩn độ: số đo bị từ chối và chưa chỉnh gì → đi chỉnh thể tích; chỉnh rồi → đo lại', () => {
    titrationAtFirstMeasure();
    expect(actionNow()).toEqual({ kind: 'adjust', label: 'Chỉnh thể tích KMnO₄ đã nhỏ rồi đo', param: 'added' });
    st().setParam('added', 5);
    expect(actionNow()).toEqual({ kind: 'remeasure', label: 'Đo lại' });
  });

  it('chuẩn độ: số đo ghi màu bằng chữ; nhỏ quá tay là "Quá đậm", không phải "Chưa hồng"', () => {
    titrationAtFirstMeasure();
    const column = buildColumns(st().plugin, []).find((c) => c.key === 'endpoint')!;
    const colour = (added: number): string => {
      st().setParam('added', added);
      st().takeMeasurement();
      expect(actionNow().kind).not.toBe('commit');
      return cellText(column, st().pendingTrial!, {});
    };
    expect(column.label).toBe('Màu dung dịch');
    expect(colour(0)).toBe('Chưa hồng');
    expect(colour(25)).toBe('Quá đậm');
  });

  it('chuẩn độ thiếu acid → chỉ sang thanh trượt acid', () => {
    titrationAtFirstMeasure();
    st().setParam('acid', 0);
    st().setParam('added', 5);
    st().takeMeasurement();
    expect(actionNow().param).toBe('acid');
  });

  it('đổi thông số phải giữ cố định sau lần đo đạt → đưa về như lần đó', () => {
    titrationAtFirstMeasure();
    followButton();
    st().setParam('acid', 8);
    useLabStore.setState({ trials: st().trials.slice(0, 1) });
    expect(actionNow()).toMatchObject({ kind: 'adjust', label: 'Chỉnh thể tích H₂SO₄ 1 M thêm vào như lần 1', param: 'acid' });
  });

  it('đặt cổng F trước cổng E: cảnh báo một lần rồi nút bảo chỉnh, không cho bấm Thả bi mãi', () => {
    open(BUILTIN_PLUGINS.find((p) => p.id === 'vl10-toc-do-cong-quang-dien')!, 'HS01', 'default');
    while (actionNow().kind === 'step') st().performCurrentStep();
    st().setParam('xF', st().plugin.params.find((p) => p.key === 'xF')!.min);
    st().setParam('xE', st().plugin.params.find((p) => p.key === 'xE')!.max);
    // Câu báo nói rõ là do đặt chưa đúng, không doạ "không an toàn"
    expect(st().takeMeasurement()).toEqual({ ok: false, message: 'Đặt chưa đúng nên chưa đo được. Chỉnh lại thông số.' });
    expect(actionNow()).toMatchObject({ kind: 'adjust', label: 'Chỉnh lại thông số rồi đo' });
  });
});
