/**
 * Đáp số phải đúng tuyệt đối (đếm: tổng hệ số, số hiệu Z): sai thì mất trọn điểm xử lí số liệu và độ chính xác,
 * không chấm theo sai số phần trăm. Số đo vẫn chấm theo sai số như cũ.
 */
import { describe, expect, it } from 'vitest';
import { gradeSubmission } from '../gradingEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import type { GradeInput, LabPluginDef } from '../../types/lab';

const byResult = (key: string): LabPluginDef => BUILTIN_PLUGINS.find((p) => p.result.key === key)!;
const grade = (plugin: LabPluginDef, studentValue: number, truth: number) => {
  const input: GradeInput = { plugin, trials: [], studentValue, trueValue: truth, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion: '', meniscusErrorMl: null };
  const r = gradeSubmission(input, truth);
  const of = (id: string): number => r.criteria.find((c) => c.id === id)!.earned;
  return { calc: of('calc'), acc: of('accuracy'), note: r.criteria.find((c) => c.id === 'calc')!.explanation };
};

describe('đáp số đếm phải đúng tuyệt đối', () => {
  it('đúng hai bài có đáp số đếm được đánh dấu exact', () => {
    expect(BUILTIN_PLUGINS.filter((p) => p.result.exact).map((p) => p.result.key).sort()).toEqual(['Z', 'sum']);
  });

  it.each([
    ['Z', 53, 54],
    ['Z', 35, 35.2],
    ['sum', 20, 19],
    ['sum', 100, 101]
  ])('%s: đáp án %d, nhập %d → 0 điểm xử lí số liệu và 0 điểm độ chính xác', (key, truth, value) => {
    const g = grade(byResult(key), value, truth);
    expect([g.calc, g.acc]).toEqual([0, 0]);
    expect(g.note).toContain('đúng tuyệt đối');
  });

  it('nhập đúng → trọn điểm', () => {
    expect(grade(byResult('Z'), 53, 53)).toMatchObject({ calc: 30, acc: 15 });
  });

  it('số đo vẫn được điểm một phần theo sai số phần trăm', () => {
    const g = grade(byResult('g'), 10.3, 9.8);
    expect(g.calc).toBeGreaterThan(0);
    expect(g.calc).toBeLessThan(30);
    expect(g.acc).toBeGreaterThan(0);
  });
});
