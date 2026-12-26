/**
 * Kiểm thử từ khóa kết luận chứa số thập phân: "9.8" và "9,8" là một (bài Rơi tự do có từ khóa "9,8").
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { GradeCriterion, LabPluginDef } from '../../types/lab';
import { gradeSubmission } from '../gradingEngine';

const base = BUILTIN_PLUGINS.find((p) => p.conclusionKeywords.includes('9,8')) as LabPluginDef;
const grade = (conclusion: string, conclusionKeywords = base.conclusionKeywords): GradeCriterion =>
  gradeSubmission(
    { plugin: { ...base, conclusionKeywords }, trials: [], studentValue: 9.8, trueValue: 9.8, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion, meniscusErrorMl: null },
    9.8
  ).criteria.find((c) => c.id === 'conclusion') as GradeCriterion;

describe('Từ khóa số thập phân', () => {
  it('"9.8" và "9,8" được chấm như nhau, theo cả hai chiều', () => {
    const text = (g: string): string => `Gia tốc rơi tự do đo được là ${g} m/s², sai số nhỏ so với lí thuyết.`;
    expect(grade(text('9,8')).earned).toBe(10);
    expect(grade(text('9.8')).earned).toBe(10);
    expect(grade(text('9,8'), ['9.8']).earned).toBe(10);
  });

  it('dấu phẩy ngăn cách câu không bị coi là dấu thập phân; số khác vẫn không khớp', () => {
    expect(grade('Em đo 9, 8 lần đều ra gia tốc gần nhau và sai số nhỏ.').explanation).toContain('"9,8"');
    expect(grade('Gia tốc rơi tự do đo được là 9.7 m/s², sai số nhỏ.').explanation).toContain('"9,8"');
  });
});
