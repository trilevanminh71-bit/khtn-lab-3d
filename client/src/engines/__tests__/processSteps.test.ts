/**
 * Kiểm thử Quy trình thực hành 5 bước (utils/processSteps + store + chấm điểm):
 *  - đi tuần tự đủ 5 bước; bỏ qua liên tục Bước 1 → 5 trên một bài Lý, Hóa, Sinh;
 *  - lưu trạng thái theo tài khoản + bài + lượt làm; phiếu A4 ghi trung thực; bỏ qua PPE Gate trừ điểm an toàn.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { loadProcess, processInputOf, processKey, processReportLines, processStatus, saveProcess, type KeyValueStore, type ProcessInput } from '../../utils/processSteps';
import { gradeSubmission } from '../gradingEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';

const base: ProcessInput = {
  hasPreQuiz: true,
  preSubmitted: false,
  preAnswered: false,
  missingPpe: 2,
  simDone: false,
  hasResult: false,
  submitted: false,
  hasPostQuiz: true,
  postSubmitted: false,
  skipped: []
};

/** Kho giả thay localStorage */
function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('Quy trình thực hành 5 bước — trạng thái', () => {
  it('bắt đầu ở bài kiểm tra đầu giờ, các bước sau chưa tới', () => {
    const r = processStatus(base);
    expect(r.current).toBe(0);
    expect(r.states).toEqual(['current', 'todo', 'todo', 'todo', 'todo']);
  });
  it('làm xong lần lượt thì bước hiện tại tiến theo thứ tự', () => {
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true }).current).toBe(1);
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0 }).current).toBe(2);
    expect(processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, simDone: true }).current).toBe(3);
    const end = processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, simDone: true, hasResult: true, submitted: true, postSubmitted: true });
    expect(end.current).toBe(-1);
    expect(end.states.every((x) => x === 'done')).toBe(true);
  });
  it('nút "Hoàn thành đo" và "Tiếp tục sang Bước 5" đánh dấu xong Bước 3, 4', () => {
    const r = processStatus({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, marked: ['simulate', 'data'] });
    expect(r.states.slice(2, 4)).toEqual(['done', 'done']);
    expect(r.current).toBe(4);
  });
  it('bỏ qua liên tục Bước 1 → 5: cả 5 bước "đã bỏ qua", không còn bước hiện tại', () => {
    const r = processStatus({ ...base, preSubmitted: true, skipped: ['pretest', 'ppe', 'simulate', 'data', 'report'] });
    expect(r.states).toEqual(['skipped', 'skipped', 'skipped', 'skipped', 'skipped']);
    expect(r.current).toBe(-1);
  });
  it('bước bỏ qua rồi làm bù (mô phỏng xong) thì thành "đã hoàn thành"', () => {
    expect(processStatus({ ...base, skipped: ['simulate'], simDone: true }).states[2]).toBe('done');
  });
  it('bỏ qua PPE Gate rồi mới đeo vẫn ghi "đã bỏ qua" (trung thực)', () => {
    expect(processStatus({ ...base, missingPpe: 0, skipped: ['ppe'] }).states[1]).toBe('skipped');
  });
  it('bài không có bài kiểm tra đầu giờ / không cần bảo hộ thì bước đó tự xong', () => {
    expect(processStatus({ ...base, hasPreQuiz: false, missingPpe: 0 }).current).toBe(2);
  });
});

describe('Lưu theo tài khoản + bài', () => {
  it('khóa riêng cho từng tài khoản và bài', () => {
    expect(processKey('10A1-HS01', 'vl10-a')).toBe('atomix_process:10A1-HS01:vl10-a');
    expect(processKey('', 'vl10-a')).toBe('atomix_process:khach:vl10-a');
  });
  it('đọc lại đúng lượt làm; lượt khác / dữ liệu hỏng → trạng thái trống', () => {
    const m = memoryStore();
    saveProcess(m, 'A', 'L', { startedAt: 5, skipped: ['ppe'], marked: ['simulate'] });
    expect(loadProcess(m, 'A', 'L', 5)).toEqual({ startedAt: 5, skipped: ['ppe'], marked: ['simulate'] });
    expect(loadProcess(m, 'A', 'L', 6).skipped).toEqual([]);
    expect(loadProcess(m, 'B', 'L', 5).skipped).toEqual([]);
    m.data.set(processKey('A', 'L'), '{hỏng');
    expect(loadProcess(m, 'A', 'L', 5).skipped).toEqual([]);
    m.data.set(processKey('A', 'L'), JSON.stringify({ startedAt: 5, skipped: ['ppe', 'bậy'], marked: 3 }));
    expect(loadProcess(m, 'A', 'L', 5)).toEqual({ startedAt: 5, skipped: ['ppe'], marked: [] });
  });
});

describe('Phiếu báo cáo A4 ghi trung thực', () => {
  const scores = { pre: { score: 2, max: 3 }, post: { score: 3, max: 3 }, postSkipped: false, validTrials: 4 };
  it('làm đủ: ghi điểm bài kiểm tra đầu giờ / bài kiểm tra cuối giờ', () => {
    const lines = processReportLines({ ...base, preSubmitted: true, preAnswered: true, missingPpe: 0, simDone: true, hasResult: true, submitted: true, postSubmitted: true }, scores);
    expect(lines[0].value).toBe('2/3');
    expect(lines[2].value).toContain('4 lần đo');
    expect(lines[4].value).toBe('Kiểm tra cuối giờ: 3/3');
    expect(lines.some((l) => l.skipped)).toBe(false);
  });
  it('bỏ qua: ghi "Đã bỏ qua" và nhắc trừ điểm an toàn', () => {
    const lines = processReportLines({ ...base, preSubmitted: true, postSubmitted: true, skipped: ['pretest', 'ppe'] }, { ...scores, postSkipped: true });
    expect(lines[0].value).toBe('Đã bỏ qua');
    expect(lines[1].value).toContain('trừ điểm an toàn');
    expect(lines[4].value).toBe('Kiểm tra cuối giờ: Đã bỏ qua');
  });
});

describe('Bỏ qua PPE Gate trừ điểm an toàn (barem)', () => {
  const plugin = BUILTIN_PLUGINS.find((p) => p.subject === 'chemistry' && p.ppeRequired.length > 0)!;
  const g = (skip: boolean) =>
    gradeSubmission(
      { plugin, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion: '', meniscusErrorMl: null, ppeGateSkipped: skip },
      1
    ).criteria.find((c) => c.id === 'safety')!;
  it('đeo đủ, không bỏ qua → đủ 15đ; bỏ qua → còn 10đ, có giải thích', () => {
    expect(g(false).earned).toBe(15);
    expect(g(true).earned).toBe(10);
    expect(g(true).explanation).toContain('kiểm tra bảo hộ');
  });
});

describe('Luồng trong kho trạng thái — một bài Lý, Hóa, Sinh', () => {
  beforeEach(() => {
    // Môi trường kiểm thử (Node) không có localStorage → dùng kho giả cùng giao diện
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStore(), configurable: true, writable: true });
  });
  for (const subject of ['physics', 'chemistry', 'biology'] as const) {
    const plugin = BUILTIN_PLUGINS.find((p) => p.subject === subject)!;
    it(`${subject}: bỏ qua liên tục 5 bước, lưu lại và khôi phục từ nháp`, () => {
      const st = useLabStore.getState;
      useLabStore.setState({ plugins: BUILTIN_PLUGINS });
      st().loadPlugin(plugin.id);
      st().submitQuiz('pre'); // bỏ qua bài kiểm tra đầu giờ (nộp trống)
      for (const id of ['ppe', 'simulate', 'data', 'report'] as const) st().skipProcessStep(id);
      const r = processStatus(processInputOf(st()));
      const expectPpe = plugin.ppeRequired.length ? 'skipped' : 'done';
      expect(r.states).toEqual(['skipped', expectPpe, 'skipped', 'skipped', 'skipped']);
      // Tải lại trang: mở lại bài (nối tiếp lượt gần nhất) rồi khôi phục nháp cùng lượt → trạng thái bỏ qua còn nguyên
      const draft = st().getDraft();
      st().loadPlugin(plugin.id);
      expect(st().startedAt).toBe(draft.startedAt);
      expect(processStatus(processInputOf(st())).states).toEqual(r.states);
      expect(st().restoreDraft(draft)).toBe(true);
      expect(st().preSubmitted).toBe(true);
      expect(st().processSkipped).toEqual(expect.arrayContaining(['pretest', 'simulate', 'data', 'report', ...(plugin.ppeRequired.length ? ['ppe'] : [])]));
      expect(processStatus(processInputOf(st())).states).toEqual(r.states);
    });
    it(`${subject}: đi tuần tự đủ 5 bước`, () => {
      const st = useLabStore.getState;
      useLabStore.setState({ plugins: BUILTIN_PLUGINS });
      st().loadPlugin(plugin.id);
      plugin.preQuiz.forEach((q, i) => st().answerQuiz('pre', i, q.correctIndex));
      st().submitQuiz('pre');
      for (const k of plugin.ppeRequired) st().togglePpe(k);
      st().markProcessStep('simulate');
      st().setStudentValue('1,5');
      useLabStore.setState({ submitted: true });
      plugin.postQuiz.forEach((q, i) => st().answerQuiz('post', i, q.correctIndex));
      st().submitQuiz('post');
      const r = processStatus(processInputOf(st()));
      expect(r.states).toEqual(['done', 'done', 'done', 'done', 'done']);
    });
  }
  it('Làm lại bài → lượt mới, xóa trạng thái bỏ qua cũ', () => {
    const st = useLabStore.getState;
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(BUILTIN_PLUGINS[0].id);
    st().skipProcessStep('simulate');
    st().resetLab();
    expect(st().processSkipped).toEqual([]);
    st().loadPlugin(BUILTIN_PLUGINS[0].id);
    expect(st().processSkipped).toEqual([]);
  });
  it('lỡ bỏ qua PPE nhưng đeo đủ trước lần đo đầu → không tính bỏ qua; mở lại bài kiểm tra đầu giờ khi chưa đo', () => {
    const st = useLabStore.getState;
    const plugin = BUILTIN_PLUGINS.find((p) => p.ppeRequired.length > 0)!;
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(plugin.id);
    st().submitQuiz('pre');
    st().skipProcessStep('ppe');
    for (const k of plugin.ppeRequired) st().togglePpe(k);
    expect(st().processSkipped).not.toContain('ppe');
    st().reopenPretest();
    expect(st().preSubmitted).toBe(false);
    expect(st().processSkipped).not.toContain('pretest');
  });
});

describe('Ô kết quả chỉ tính khi là một con số', () => {
  const src = (studentValue: string) => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    useLabStore.getState().loadPlugin(BUILTIN_PLUGINS[0].id);
    return { ...useLabStore.getState(), studentValue };
  };
  it('gõ chữ không làm Bước 4 thành "đã hoàn thành"', () => {
    for (const bad of ['', '  ', 'abc', '-', ',']) expect(processInputOf(src(bad)).hasResult, bad).toBe(false);
  });
  it('số kiểu Việt Nam hay quốc tế đều được tính', () => {
    for (const ok of ['0,756', '1.5', ' 12 ']) expect(processInputOf(src(ok)).hasResult, ok).toBe(true);
  });
});
