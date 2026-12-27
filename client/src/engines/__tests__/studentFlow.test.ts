/**
 * Luồng học sinh (hàm thuần): độ dài kết luận khớp bộ chấm (Q8), lề biểu đồ (Q13), tia nhìn mặt khum (G7),
 * nút tăng / giảm một nấc (Q1), phím mũi tên của hàng sao (G18).
 */
import { describe, expect, it, vi } from 'vitest';
import { gradeSubmission } from '../gradingEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { conclusionProgress, FULL_CONCLUSION_CHARS } from '../../utils/conclusionProgress';

vi.mock('dexie', () => import('./helpers/memoryDexie'));
const { leftMargin } = await import('../../components/DataChart');
const { EYE_X, MENISCUS_X, SCALE_X, sightLine } = await import('../../components/MeniscusReaderModal');
const { stepParam } = await import('../../components/LessonPanels');
const { starFromKey } = await import('../../components/StarRating');

describe('Q8: đếm kí tự kết luận khớp bộ chấm', () => {
  const plugin = { ...BUILTIN_PLUGINS[0], conclusionKeywords: [] };
  const explain = (conclusion: string): string =>
    gradeSubmission({ plugin, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion, meniscusErrorMl: null }, 1).criteria.find((c) => c.id === 'conclusion')!.explanation;

  it('"đủ dài" ⇔ bộ chấm không chê ngắn; cùng số kí tự, kể cả chữ có dấu gõ tổ hợp', () => {
    for (const n of [1, 14, 15, 39, 40, 60]) {
      const text = ` ${'ế'.repeat(n)} `;
      for (const t of [text.normalize('NFC'), text.normalize('NFD')]) {
        const p = conclusionProgress(t);
        expect(p.count).toBe(n);
        expect(p.status === 'ok').toBe(!explain(t).includes('quá ngắn'));
        expect(p.status === 'blocked').toBe(n < 15);
      }
    }
    expect(explain('a'.repeat(FULL_CONCLUSION_CHARS - 1))).toContain(`${FULL_CONCLUSION_CHARS - 1} ký tự, cần ≥ ${FULL_CONCLUSION_CHARS}`);
  });
});

describe('Q13: lề trái biểu đồ', () => {
  it('đủ chỗ cho tên trục + vạch chia dài; vạch ngắn giữ lề cũ', () => {
    expect(leftMargin(['0', '10'])).toBe(48);
    // "0,7785" ở cỡ 10 px rộng ≈ 36 px, căn phải cách trục 6 px → mép trái phải nằm bên phải tên trục (x ≤ 17)
    expect(leftMargin(['0,7785']) - 6 - 36).toBeGreaterThan(17);
  });
});

describe('G7: tia nhìn trong bài luyện mặt khum', () => {
  it('mắt → vạch đọc → đáy mặt khum thẳng hàng; cao đọc nhỏ, thấp đọc lớn, ngang đọc đúng', () => {
    for (const eye of [-40, -13, 0, 25, 40]) {
      const g = sightLine(11.35, eye);
      const onRay = g.eyeY + ((g.meniscusY - g.eyeY) * (SCALE_X - EYE_X)) / (MENISCUS_X - EYE_X);
      expect(onRay).toBeCloseTo(g.readY, 6);
      expect(g.readY).toBeCloseTo(30 + (g.apparent - g.top) * 60, 6);
      expect(Math.sign(11.35 - g.apparent)).toBe(Math.sign(eye));
      expect(g.eyeY).toBeGreaterThan(0);
      expect(g.eyeY).toBeLessThan(240);
    }
    expect(sightLine(11.35, 0).apparent).toBe(11.35);
  });
});

describe('Q1: nút tăng / giảm một nấc', () => {
  it('0,05 mL mỗi lần, không trôi số, không vượt giới hạn', () => {
    const p = { min: 0, max: 25, step: 0.05 };
    let v = 9.5;
    for (let i = 0; i < 9; i++) v = stepParam(p, v, 1);
    expect(v).toBe(9.95);
    expect(stepParam(p, 25, 1)).toBe(25);
    expect(stepParam(p, 0, -1)).toBe(0);
  });
});

describe('G18: phím của hàng sao', () => {
  it('mũi tên xoay vòng 1–5, Home / End, phím khác bỏ qua', () => {
    expect([starFromKey('ArrowRight', 0), starFromKey('ArrowRight', 5), starFromKey('ArrowLeft', 1), starFromKey('ArrowDown', 2), starFromKey('Home', 3), starFromKey('End', 3), starFromKey('a', 3)]).toEqual([1, 1, 5, 3, 1, 5, null]);
  });
});
