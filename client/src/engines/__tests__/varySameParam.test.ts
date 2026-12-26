/**
 * varyParam.sameParam: các giá trị khác nhau phải đo với CÙNG một giá trị của thông số nhóm.
 * Bài protease/amylase: đủ 4 điều kiện cho ít nhất một enzyme; ghép 2 điều kiện của enzyme này với 2 của enzyme kia không được tính.
 */
import { describe, expect, it } from 'vitest';
import { enzymeConditionsPlugin as enzyme } from '../../plugins/biology/conceptPlugins';
import type { LabPluginDef, TrialRecord } from '../../types/lab';
import { mulberry32 } from '../../utils/randomizer';
import { checkSubmission } from '../../utils/submitCheck';
import { trialNeed } from '../../utils/trialTable';
import { gradeSubmission } from '../gradingEngine';

const PPE = { goggles: true, gloves: true, labelCheck: true };
/** Mỗi cặp = [enzyme, điều kiện] */
const at = (pairs: Array<[number, number]>): TrialRecord[] => pairs.map(([e, cond], i) => ({ index: i + 1, params: { enzyme: e, cond, time: 30 }, values: { degree: [40, 6, 0, 10][cond] }, at: i }));
const blockers = (plugin: LabPluginDef, trials: TrialRecord[]): string[] =>
  checkSubmission({ plugin, trials, studentValue: '25', conclusion: 'Đun sôi làm enzyme biến tính nên mất hoạt tính.', startedAt: 0, preAnswers: [0], ctx: { plugin, params: { enzyme: 0, cond: 0, time: 30 }, hidden: { cold: 0.25, k: 1.4 }, ppe: PPE, rng: mulberry32(1) } }).blockers;
const score = (plugin: LabPluginDef, trials: TrialRecord[]) =>
  gradeSubmission({ plugin, trials, studentValue: 25, trueValue: 25, completedSteps: [], ppe: PPE, incidentCount: 0, conclusion: '', meniscusErrorMl: null }, 25).criteria.find((c) => c.id === 'trials')!;

const split = at([[1, 1], [1, 2], [0, 0], [0, 3]]);

describe('varyParam.sameParam', () => {
  it('protease 0, 3 + amylase 1, 2: còn thiếu 2, chặn nộp, trừ điểm số lần đo', () => {
    const need = trialNeed(enzyme, split);
    expect(need.more).toBe(2);
    expect(need.varyMessage).toBe('Cần đo ở ít nhất 4 giá trị "Điều kiện xử lí" khác nhau với cùng một lựa chọn "Enzyme – cơ chất" (đang có 2).');
    expect(blockers(enzyme, split)).toEqual([need.varyMessage]);
    expect(score(enzyme, split).earned).toBe(5);
    expect(score(enzyme, split).explanation).toContain('với cùng một lựa chọn "Enzyme – cơ chất"');
  });
  it('đủ 4 điều kiện của một enzyme (bất kì) thì được, đo thêm enzyme kia không ảnh hưởng', () => {
    for (const e of [0, 1]) {
      const full = at([[e, 0], [e, 1], [e, 2], [e, 3]]);
      for (const list of [full, [...at([[1 - e, 0]]), ...full], [...full, ...at([[1 - e, 1]])]]) {
        expect(trialNeed(enzyme, list)).toEqual({ more: 0, varyMessage: null });
        expect(blockers(enzyme, list)).toEqual([]);
        expect(score(enzyme, list).earned).toBe(10);
      }
    }
  });
  it('không khai báo sameParam (hoặc trỏ tới thông số không tồn tại): đếm chung như cũ', () => {
    for (const extra of [{}, { sameParam: 'khong-co' }]) {
      const p: LabPluginDef = { ...enzyme, validity: { varyParam: { key: 'cond', minDistinct: 4, ...extra } } };
      expect(trialNeed(p, split)).toEqual({ more: 0, varyMessage: null });
      expect(score(p, split).earned).toBe(10);
      expect(trialNeed(p, split.slice(0, 2)).varyMessage).toBe('Cần đo ở ít nhất 4 giá trị "Điều kiện xử lí" khác nhau (đang có 2).');
    }
  });
});
