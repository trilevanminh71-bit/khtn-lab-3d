/** Q4: lí do lần chuẩn độ chưa đạt — chưa tới / quá điểm cuối / thiếu acid — và không để lộ thông số ẩn. */
import { describe, expect, it } from 'vitest';
import { kmno4TitrationPlugin as plugin } from '../../plugins/chemistry/kmno4Titration';
import type { SolveContext, TrialRecord } from '../../types/lab';
import { mulberry32 } from '../../utils/randomizer';
import { rejectionMessage } from '../../utils/trialTable';
import { titrationEquivalenceMl, titrationSolver } from '../chemistry/chemistrySolver';

const ctxOf = (cFe: number, acid: number, added: number, seed = 1): SolveContext => ({ plugin, params: { acid, added }, hidden: { cFe }, ppe: { goggles: true, gloves: true, labelCheck: true }, rng: mulberry32(seed) });
const reason = (cFe: number, acid: number, added: number, seed = 1): string | null => {
  const ctx = ctxOf(cFe, acid, added, seed);
  const t: TrialRecord = { index: 1, params: ctx.params, values: titrationSolver.measure(ctx).values, at: 0 };
  return rejectionMessage(plugin, t, ctx);
};
const eqOf = (cFe: number) => titrationEquivalenceMl(cFe, 10, 0.02);

describe('Q4 – lí do lần chuẩn độ chưa đạt', () => {
  it('ba trường hợp có ba câu khác nhau; đạt điểm cuối thì không có câu nào', () => {
    const eq = eqOf(0.1);
    const before = reason(0.1, 5, eq - 1);
    const over = reason(0.1, 5, eq + 0.3);
    const noAcid = reason(0.1, 0, eq);
    expect(before).toMatch(/chưa tới điểm cuối/i);
    expect(before).toMatch(/nhỏ thêm/i);
    expect(over).toMatch(/quá điểm cuối/i);
    expect(over).toMatch(/làm lại/i);
    expect(over).not.toMatch(/nhỏ thêm/i);
    expect(noAcid).toMatch(/thiếu.*acid/i);
    expect(reason(0.1, 5, eq + 0.05)).toBeNull();
  });

  it('thiếu acid nhưng chưa nhỏ KMnO₄: không khẳng định đã có kết tủa hay phải làm lại', () => {
    const msg = reason(0.1, 0, 0);
    expect(msg).toMatch(/thiếu.*acid/i);
    expect(msg).toContain('nếu không đủ acid');
    expect(msg).not.toMatch(/chuẩn độ lại/);
  });

  it('không chứa và không phụ thuộc thông số ẩn: chỉ có ba câu cố định trên mọi cFe, thể tích, seed', () => {
    const all = new Map<string, Set<string>>();
    for (let cFe = 0.08; cFe <= 0.12001; cFe += 0.0013)
      for (let added = 0; added <= 25; added += 0.35)
        for (const acid of [0, 1, 2, 5, 10]) {
          const eq = eqOf(cFe);
          const kind = acid < 2 ? 'acid' : added < eq - 0.02 ? 'before' : added > eq + 0.1 ? 'over' : 'end';
          const msg = reason(cFe, acid, added, Math.round(added * 100) + acid);
          // Lần thiếu acid nhưng mới nhỏ rất ít vẫn được nhắc thêm acid trước
          if (kind === 'end') expect(msg).toBeNull();
          else (all.get(kind) ?? all.set(kind, new Set()).get(kind)!).add(String(msg));
        }
    expect([...all.keys()].sort()).toEqual(['acid', 'before', 'over']);
    for (const [kind, set] of all) expect(set.size, kind).toBe(1);
    // Con số duy nhất được phép là mức acid tối thiểu đã ghi sẵn trong bước 3
    for (const set of all.values()) for (const m of set) expect((m.match(/\d+([.,]\d+)?/g) ?? []).filter((n) => n !== '2')).toEqual([]);
  });
});
