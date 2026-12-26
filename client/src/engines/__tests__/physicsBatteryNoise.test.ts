/**
 * P1 – Bài Suất điện động & điện trở trong: nhiễu vôn kế không được lấn át độ dốc U(I), học sinh được hướng dẫn trải rộng R,
 * và khoảng dòng điện quá hẹp phải có cảnh báo.
 */
import { describe, expect, it } from 'vitest';
import { generateHiddenParams } from '../../utils/randomizer';
import { safeSummary, trialNeed } from '../../utils/trialTable';
import { relativeError } from '../gradingEngine';
import { getSolver } from '../solverRegistry';
import { blockersOf, ctxOf, lesson, measureAll } from './physicsTestKit';

const p = lesson('vl10-suat-dien-dong-pin');
const N = 5000;
const passRate = (Rs: number[], R0: number): number => {
  let ok = 0;
  for (let seed = 1; seed <= N; seed++) {
    const hidden = generateHiddenParams(p.hidden, seed);
    const est = getSolver(p.solverId).estimateFromTrials(measureAll(p, Rs.map((R) => ({ R, R0 })), seed, hidden), ctxOf(p, {}, seed, hidden));
    if (relativeError(est, hidden.r) <= p.result.tolerancePercent) ok++;
  }
  return ok / N;
};
const narrowWarning = (Rs: number[], R0: number, seed: number): boolean =>
  safeSummary(p, measureAll(p, Rs.map((R) => ({ R, R0 })), seed)).some((l) => l.status === 'warn' && /quá hẹp/.test(l.value));

const WIDE = [[2, 5, 10, 15, 20], [5, 8, 11, 15, 20], [8, 10, 12, 16, 20]];

describe('P1 – điện trở trong của pin', () => {
  for (const Rs of WIDE)
    it(`R = ${Rs.join(', ')} Ω: r lệch ≤ 6% ở ≥ 99% trong ${N} seed, không bị báo khoảng dòng điện hẹp`, () => {
      for (const R0 of [0, 1, 2]) expect(passRate(Rs, R0), `R0 = ${R0}`).toBeGreaterThanOrEqual(0.99);
      for (let seed = 1; seed <= 300; seed++) for (const R0 of [0, 1, 2]) expect(narrowWarning(Rs, R0, seed)).toBe(false);
    });

  it('R = 18 … 20 Ω: luôn cảnh báo khoảng dòng điện quá hẹp', () => {
    for (let seed = 1; seed <= 300; seed++) for (const R0 of [0, 1, 2]) expect(narrowWarning([18, 18.5, 19, 19.5, 20], R0, seed)).toBe(true);
  });

  it('số chỉ vôn kế vẫn theo bước 1 mV', () => {
    const { U } = measureAll(p, [{ R: 7 }], 5)[0].values;
    expect(U * 1000).toBeCloseTo(Math.round(U * 1000), 6);
  });

  it('hướng dẫn: trải R từ 20 Ω xuống 1–2 Ω, không còn khuyên giữ R lớn', () => {
    const record = p.steps.find((s) => s.action === 'record');
    for (const text of [record?.instruction, p.result.hint]) expect(text).toMatch(/20 Ω xuống 1–2 Ω/);
    expect(p.incidents[0].message).not.toMatch(/để biến trở ở giá trị lớn/);
  });

  it('phải đo ở 5 giá trị R khác nhau mới nộp được', () => {
    const ctx = ctxOf(p, {}, 3);
    const same = measureAll(p, [2, 2, 2, 20, 20].map((R) => ({ R })), 3);
    expect(trialNeed(p, same).more).toBe(3);
    expect(blockersOf(p, same, ctx, '1,5').some((b) => b.includes('Biến trở R'))).toBe(true);
    expect(trialNeed(p, measureAll(p, WIDE[0].map((R) => ({ R })), 3))).toEqual({ more: 0, varyMessage: null });
  });
});
