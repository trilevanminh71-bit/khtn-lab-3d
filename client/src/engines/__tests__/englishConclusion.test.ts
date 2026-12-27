/**
 * Kết luận viết tiếng Anh được nhận bằng từ khóa tiếng Anh tương đương; kết luận tiếng Việt chấm như cũ.
 */
import { describe, expect, it } from 'vitest';
import { gradeSubmission, KEYWORD_EN, keywordHit } from '../gradingEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

const conclusionScore = (resultLabelPart: string, conclusion: string): number => {
  const plugin = BUILTIN_PLUGINS.find((p) => p.conclusionKeywords.includes(resultLabelPart))!;
  const r = gradeSubmission({ plugin, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion, meniscusErrorMl: null }, 1);
  return r.criteria.find((c) => c.id === 'conclusion')!.earned;
};

describe('từ khóa kết luận tiếng Anh', () => {
  it('mọi từ khóa của 24 bài đều nhận được tiếng Anh (trừ từ viết giống nhau ở hai thứ tiếng)', () => {
    const same = ['S/V', 'ATP', 'pH', 'electron', 'enthalpy', 'halogen', '9,8'];
    const missing = BUILTIN_PLUGINS.flatMap((p) => p.conclusionKeywords).filter((k) => !KEYWORD_EN[k] && !same.includes(k));
    expect(missing).toEqual([]);
  });

  it.each([
    ['ưu trương', 'In a hypertonic solution cells lose water by osmosis; in a hypotonic one they swell, and isotonic means no net change.'],
    ['suất điện động', 'The graph of U against I is a straight line giving the e.m.f. of the cell and its internal resistance.'],
    ['tỉ lệ thuận', 'Acceleration is directly proportional to the force and inversely proportional to the mass of the glider.'],
    ['xúc tác', 'The catalyst increases the reaction rate and is not used up during the reaction.'],
    ['tỏa nhiệt', 'Exothermic processes have a negative enthalpy change while endothermic ones are positive.']
  ])('bài có "%s": kết luận tiếng Anh đủ ý được 10/10', (kw, text) => {
    expect(conclusionScore(kw, text)).toBe(10);
  });

  it('tiếng Anh thiếu ý thì không được điểm từ khóa đó', () => {
    expect(conclusionScore('suất điện động', 'We did the experiment carefully and wrote down all the numbers we saw.')).toBe(4);
  });

  it('không nhận nhầm nghĩa ngược hoặc từ dính trong từ khác', () => {
    expect(keywordHit('tỉ lệ thuận', 'acceleration is inversely proportional to mass')).toBe(false);
    expect(keywordHit('không bị tiêu hao', 'the catalyst is used up')).toBe(false);
    expect(keywordHit('khối lượng', 'a massive change')).toBe(false);
    expect(keywordHit('tăng', 'the temperature increases')).toBe(true);
  });

  it('tiếng Việt vẫn chấm như cũ (kể cả không dấu)', () => {
    expect(conclusionScore('suất điện động', 'Đồ thị là đường thẳng cho biết suất điện động và điện trở trong của pin.')).toBe(10);
    expect(keywordHit('suất điện động', 'suat dien dong cua pin')).toBe(true);
  });
});
