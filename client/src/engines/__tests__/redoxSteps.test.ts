/** G6: tổng electron ở bước 3 phải bằng số electron trao đổi trong phương trình đã cân bằng ở bước 4. */
import { describe, expect, it } from 'vitest';
import type { SolveContext } from '../../types/lab';
import { redoxSolver } from '../chemistry/conceptSolver';
import { oxidationStates, parseFormula, REDOX_REACTIONS } from '../chemistry/redox';

const step3 = (rxn: number): string[] => redoxSolver.insight?.({ params: { rxn, stage: 3 }, hidden: {} } as unknown as SolveContext).find((b) => b.title.startsWith('Bước 3'))?.lines ?? [];
/** Số electron = Σ (nguyên tử đạt số oxi hóa cuối ở vế phải) × độ thay đổi, tính độc lập từ phương trình */
const fromEquation = (rxn: number, side: 'reducer' | 'oxidizer'): number => {
  const r = REDOX_REACTIONS[rxn];
  const s = r[side];
  const atoms = r.right.reduce((n, [k, f]) => (oxidationStates(f).states[s.element] === s.to ? n + k * parseFormula(f).counts[s.element] : n), 0);
  return atoms * Math.abs(s.to - s.from);
};

describe('G6 – bước 3 khớp bước 4', () => {
  it('cả 6 phản ứng: 2, 6, 2, 2, 10, 20 electron', () => {
    const expected = [2, 6, 2, 2, 10, 20];
    expect(REDOX_REACTIONS).toHaveLength(6);
    expected.forEach((e, i) => {
      expect(fromEquation(i, 'reducer'), REDOX_REACTIONS[i].name).toBe(e);
      expect(fromEquation(i, 'oxidizer'), REDOX_REACTIONS[i].name).toBe(e);
      const [give, take, total] = step3(i);
      expect(total).toBe(`Tổng electron nhường = nhận = ${e}.`);
      // "k × | … ne …": hệ số nhân × số electron của mỗi quá trình cũng phải ra đúng tổng
      const times = (line: string): number => Number(line.match(/^(\d+) ×/)?.[1]) * Number(line.match(/\+ (\d+)e/)?.[1]);
      expect(times(give), give).toBe(e);
      expect(times(take), take).toBe(e);
    });
  });
  it('phân tử hai nguyên tử được viết là Cl₂, O₂', () => {
    expect(step3(4)[0]).toBe('5 × | 2Cl (−1) → Cl₂ (0) + 2e');
    expect(step3(4)[1]).toBe('2 × | Mn (+7) + 5e → Mn (+2)');
    expect(step3(5)[0]).toBe('4 × | N (−3) → N (+2) + 5e');
    expect(step3(5)[1]).toBe('5 × | O₂ (0) + 4e → 2O (−2)');
  });
});
