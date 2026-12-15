/**
 * Kiểm thử chú thích đồ bảo hộ & dụng cụ: validator chấp nhận/từ chối trường mới, mọi mục ppeRequired
 * có giải thích chung, Bài 19 có đủ chú thích viết tay, hàm danh sách dụng cụ (có dự phòng theo tủ dụng cụ).
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { validatePluginDef } from '../../plugins/pluginValidator';
import { SOLVER_IDS } from '../solverRegistry';
import { PPE_INFO } from '../../data/ppeInfo';
import { equipmentLinesFor } from '../../data/equipmentNotes';

const base = BUILTIN_PLUGINS.find((p) => p.id === 'vl10-luc-can-luc-nang')!;
const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(base)) as Record<string, unknown>;

describe('validator: ppeNotes / equipmentNotes', () => {
  it('chấp nhận trường hợp lệ và khi vắng mặt', () => {
    expect(validatePluginDef(clone(), SOLVER_IDS).ok).toBe(true);
    const r = clone();
    delete r.ppeNotes;
    delete r.equipmentNotes;
    expect(validatePluginDef(r, SOLVER_IDS).ok).toBe(true);
  });
  it('từ chối sai kiểu, khóa lạ và quá dài', () => {
    const a = clone();
    a.ppeNotes = { goggles: 5 };
    expect(validatePluginDef(a, SOLVER_IDS).ok).toBe(false);
    const b = clone();
    b.ppeNotes = { helmet: 'x' };
    expect(validatePluginDef(b, SOLVER_IDS).ok).toBe(false);
    const c = clone();
    c.equipmentNotes = [{ name: 'Ống', role: 1, purpose: 'x' }];
    expect(validatePluginDef(c, SOLVER_IDS).ok).toBe(false);
    const d = clone();
    d.equipmentNotes = [{ name: 'Ống', role: 'a', purpose: 'b'.repeat(601) }];
    expect(validatePluginDef(d, SOLVER_IDS).ok).toBe(false);
    const e = clone();
    e.equipmentNotes = 'không phải danh sách';
    expect(validatePluginDef(e, SOLVER_IDS).ok).toBe(false);
  });
});

describe('đồ bảo hộ', () => {
  it('mọi mục ppeRequired của các bài đều có giải thích chung đầy đủ', () => {
    for (const p of BUILTIN_PLUGINS) {
      for (const k of p.ppeRequired) {
        const info = PPE_INFO[k];
        expect(info, `${p.id}:${k}`).toBeDefined();
        expect(info.function.length).toBeGreaterThan(20);
        expect(info.protectsFrom.length).toBeGreaterThan(0);
        expect(info.howTo.length).toBeGreaterThan(0);
      }
    }
  });
  it('mỗi bài có ppeRequired đều có ppeNotes cho từng mục', () => {
    for (const p of BUILTIN_PLUGINS) for (const k of p.ppeRequired) expect(p.ppeNotes?.[k], `${p.id}:${k}`).toBeTruthy();
  });
});

describe('Bài 19 và danh sách dụng cụ', () => {
  it('có chú thích kính và 9 dụng cụ viết tay', () => {
    expect(base.ppeNotes?.goggles).toContain('glycerol');
    expect(base.equipmentNotes).toHaveLength(9);
    const lines = equipmentLinesFor(base);
    expect(lines).toHaveLength(9);
    expect(lines[3].name).toBe('Đồng hồ bấm giây');
    expect(lines[3].caution).toContain('đo lặp');
    expect(lines[1].caution).toBeUndefined();
  });
  it('dự phòng theo tủ dụng cụ khi bài không có equipmentNotes', () => {
    const kmno4 = BUILTIN_PLUGINS.find((p) => p.id === 'hh10-chuan-do-permanganate')!;
    expect(kmno4.equipmentNotes).toBeUndefined();
    const lines = equipmentLinesFor(kmno4);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some((l) => l.name.includes('Burette'))).toBe(true);
    expect(lines.find((l) => l.name.includes('permanganate'))?.ppe).toContain('goggles');
  });
  it('ưu tiên equipmentNotes riêng của bài', () => {
    const custom = { ...base, equipmentNotes: [{ name: 'A', role: 'r', purpose: '' }] };
    expect(equipmentLinesFor(custom)).toEqual([{ name: 'A', role: 'r', purpose: undefined, caution: undefined, ppe: [] }]);
  });
});
