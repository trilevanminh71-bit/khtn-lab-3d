/** P3 – Bài 6: MODE A / MODE B chỉ dùng một cổng nên khoảng cách E–F không gây sự cố, không chặn đo */
import { describe, expect, it } from 'vitest';
import { getSolver } from '../solverRegistry';
import { ctxOf, lesson } from './physicsTestKit';

const p = lesson('vl10-toc-do-cong-quang-dien');
const incidents = (q: Record<string, number>): string[] => getSolver(p.solverId).incidents(ctxOf(p, q, 1));

describe('P3 – sự cố vị trí cổng chỉ xét ở MODE A ↔ B', () => {
  it('MODE A, MODE B: không có sự cố dù F trước E hoặc hai cổng sát nhau', () => {
    for (const mode of [1, 2]) for (const [xE, xF] of [[50, 30], [50, 50], [50, 55]]) expect(incidents({ mode, xE, xF }), `${mode}/${xE}/${xF}`).toEqual([]);
  });
  it('MODE A ↔ B: vẫn báo như cũ', () => {
    expect(incidents({ mode: 0, xE: 50, xF: 30 })).toEqual(['gate-order']);
    expect(incidents({ mode: 0, xE: 50, xF: 55 })).toEqual(['gate-too-close']);
    expect(incidents({ mode: 0, xE: 20, xF: 70 })).toEqual([]);
  });
});
