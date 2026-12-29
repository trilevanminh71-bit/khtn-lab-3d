/**
 * Kiểm thử lời báo ở ô kết quả: "chưa nhập" khác "không đọc được số", ngược dấu nhắc về dấu,
 * lệch cỡ 10/100/1000 lần thì gợi ý xem đơn vị. Chỉ đổi lời báo — kết quả nào bị khóa nộp vẫn như cũ, không in đáp số.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef, TrialRecord } from '../../types/lab';
import { translateToEnglish } from '../../i18n/translate';
import { checkSubmission } from '../../utils/submitCheck';
import { computeResult } from '../../utils/trialTable';

const plugin = BUILTIN_PLUGINS.find((p) => p.solverId === 'enthalpy-multi') as LabPluginDef;
const params = Object.fromEntries(plugin.params.map((p) => [p.key, p.default]));
const trials: TrialRecord[] = Array.from({ length: plugin.minTrials }, (_, i) => ({ index: i + 1, params, values: { dT: 25.9 }, at: i }));
const ctx = useLabStore.getState().solveContext();
const est = computeResult(plugin, trials, ctx).estimate;

const blockers = (studentValue: string, lesson: LabPluginDef = plugin): string[] =>
  checkSubmission({ plugin: lesson, trials, studentValue, conclusion: 'Phản ứng này tỏa nhiệt ra môi trường.', startedAt: 0, preAnswers: [], ctx }).blockers;

const UNREADABLE = 'Chưa đọc được số ở ô kết quả — chỉ gõ số, không gõ đơn vị.';
const FAR = 'Kết quả em nhập lệch quá xa so với số liệu em đã đo — kiểm tra lại phép tính và đơn vị.';
const SIGN = 'Em xem lại dấu: kết quả đang ngược dấu với số liệu em đã đo. Tỏa nhiệt thì ΔrH âm, thu nhiệt thì ΔrH dương.';
const UNIT = 'Em kiểm tra lại đơn vị: ô này tính bằng kJ/mol, nhớ đổi đơn vị trước khi gõ.';

describe('lời báo ở ô kết quả', () => {
  it('bài mẫu có số liệu âm và đúng số thì nộp được', () => {
    expect(est).toBeLessThan(-100);
    expect(blockers(String(est))).toEqual([]);
  });

  it('để trống → chưa nhập', () => {
    expect(blockers('   ')).toEqual([`Chưa nhập biến thiên enthalpy ΔrH của quá trình ở lần đo cuối.`]);
  });

  it.each(['-216,5 kJ/mol', 'khoảng 200', '2.1.6,5,1'])('gõ "%s" → không đọc được số (không nói là chưa nhập)', (text) => {
    expect(blockers(text)).toEqual([UNREADABLE]);
  });

  it('ngược dấu → nhắc về dấu', () => {
    expect(blockers(String(-est))).toEqual([SIGN]);
    expect(blockers(String(-est * 1.05))).toEqual([SIGN]);
  });

  it.each([1000, 100, 10, 0.1, 0.01, 0.001])('lệch đúng cỡ %s lần → gợi ý xem đơn vị', (k) => {
    expect(blockers(String(est * k))).toEqual([UNIT]);
  });

  it('đại lượng không có đơn vị thì không nói chuyện đơn vị', () => {
    const noUnit = { ...plugin, result: { ...plugin.result, unit: '' } };
    expect(blockers(String(est * 10), noUnit)).toEqual([FAR]);
  });

  it('sai kiểu khác → câu chung như cũ', () => {
    expect(blockers(String(est * 3))).toEqual([FAR]);
    expect(blockers(String(-est * 3))).toEqual([FAR]);
  });

  it('không câu nào in đáp số ra', () => {
    for (const text of ['abc', String(-est), String(est * 1000), String(est * 3)])
      expect(blockers(text).join(' ')).not.toContain(String(Math.round(Math.abs(est))));
  });

  it('các câu mới đều có bản tiếng Anh', () => {
    for (const s of [UNREADABLE, SIGN, UNIT, SIGN.split(' Tỏa')[0]]) expect(translateToEnglish(s)).not.toMatch(/[ảạăâđêôơưẹịọụỳỷỹàáèéìíòóùúý]|Em |không/);
  });
});
