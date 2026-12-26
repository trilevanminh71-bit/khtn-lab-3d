/**
 * Kiểm thử bàn phím ô nhập số: bàn phím "decimal" trên iPhone không có dấu trừ, nên bài nào có đáp số
 * hoặc số đo âm thì ô nhập phải dùng bàn phím đầy đủ.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { numberInputMode } from '../../services/appServices';
import { generateHiddenParams, mulberry32 } from '../../utils/randomizer';
import { getSolver } from '../solverRegistry';

describe('Ô nhập số âm trên điện thoại', () => {
  it('mọi bài có đáp số hoặc số đo âm đều có bàn phím gõ được dấu trừ', () => {
    for (const plugin of BUILTIN_PLUGINS) {
      const solver = getSolver(plugin.solverId);
      const hidden = generateHiddenParams(plugin.hidden, 5);
      const base = Object.fromEntries(plugin.params.map((x) => [x.key, x.default]));
      const variants = [base, ...plugin.params.flatMap((x) => (x.options?.map((o) => o.value) ?? [x.min, x.max]).map((v) => ({ ...base, [x.key]: v })))];
      for (const params of variants) {
        const ctx = { plugin, params, hidden, ppe: { goggles: true, gloves: true, labelCheck: true }, rng: mulberry32(2) };
        if (solver.trueResult(ctx) < 0) expect(numberInputMode(plugin.solverId, 'result'), `${plugin.id} đáp số`).toBe('text');
        if (Object.values(solver.measure(ctx).values).some((v) => v < 0)) expect(numberInputMode(plugin.solverId, 'row'), `${plugin.id} số đo`).toBe('text');
      }
    }
  });

  it('bài enthalpy và bài tự tạo gõ được số âm; bài chỉ có số dương giữ bàn phím số', () => {
    expect(numberInputMode('enthalpy-multi', 'result')).toBe('text');
    expect(numberInputMode('custom-formula', 'result')).toBe('text');
    expect(numberInputMode('free-fall-2gates', 'result')).toBe('decimal');
    expect(numberInputMode('free-fall-2gates', 'row')).toBe('decimal');
    // Đáp số luôn dương dù bảng số liệu có số âm
    expect(numberInputMode('membrane-transport', 'result')).toBe('decimal');
  });
});
