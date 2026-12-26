/**
 * B7 — bài học JSON sai cấu trúc bị chặn ở bước kiểm tra, không làm sập ứng dụng khi nạp.
 * Bài mặc định và bài có trường tùy chọn để trống vẫn nạp được như cũ.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_PLUGINS, mergePlugins } from '../../plugins/pluginRegistry';
import { validatePluginDef } from '../../plugins/pluginValidator';
import { SOLVER_IDS } from '../solverRegistry';
import { useLabStore } from '../../store/useLabStore';
import type { LabPluginDef } from '../../types/lab';

const base = JSON.parse(JSON.stringify(BUILTIN_PLUGINS[1])) as Record<string, unknown>;
const check = (over: Record<string, unknown>) => validatePluginDef({ ...base, ...over }, SOLVER_IDS);

describe('B7: bài học sai cấu trúc', () => {
  it('mọi bài mặc định đi qua và không bị đổi nội dung', () => {
    for (const p of BUILTIN_PLUGINS) {
      const v = validatePluginDef(JSON.parse(JSON.stringify(p)), SOLVER_IDS);
      expect(v.ok ? [] : v.errors, p.id).toEqual([]);
      if (v.ok) expect(v.plugin).toEqual(p);
    }
  });

  const lists = ['params', 'hidden', 'measurements', 'steps', 'preQuiz', 'postQuiz', 'objectives', 'ppeRequired', 'chemicals', 'incidents', 'conclusionKeywords', 'tags', 'derived', 'charts', 'tables', 'tools'];
  for (const k of lists) {
    it(`${k}: phần tử null / sai kiểu hoặc không phải danh sách → báo lỗi có tên trường`, () => {
      for (const bad of [[null], [[]], [{}], 5, 'x', {}]) {
        const v = check({ [k]: bad });
        expect(v.ok, JSON.stringify(bad)).toBe(false);
      }
    });
  }

  it('đối tượng và số sai kiểu', () => {
    const bad: Array<Record<string, unknown>> = [
      { sceneOptions: 5 }, { sceneOptions: { a: {} } }, { validity: 5 }, { validity: { fixedParams: [1] } }, { validity: { varyParam: { key: 's' } } },
      { validity: { requireEq: { a: 'x' } } }, { minTrials: 'x' }, { minTrials: 1.5 }, { minTrials: -1 }, { version: 'x' }, { theory: 5 }, { conclusionPrompt: {} },
      { params: [{ ...(base.params as object[])[0], step: 0 }] }, { params: [{ ...(base.params as object[])[0], showIf: { key: 's' } }] },
      { measurements: [{ key: 't', label: 't', unit: 's', decimals: 1000 }] }, { result: { ...(base.result as object), decimals: 'x' } }, { postQuiz: [{ prompt: 'a', options: [null, 1], correctIndex: 0 }] },
      { postQuiz: [{ prompt: 'a', options: ['1', '2'], correctIndex: 0.5 }] }, { steps: [{ id: 'a', title: 'a', instruction: 'a', action: 'bay' }] }
    ];
    for (const b of bad) expect(check(b).ok, JSON.stringify(b)).toBe(false);
  });

  it('trường tùy chọn để trống hoặc null → dùng mặc định; nhãn hiển thị thiếu → chuỗi rỗng', () => {
    const v = check({ ppeRequired: null, chemicals: undefined, incidents: null, tags: null, charts: null, validity: null, minTrials: null, hidden: [{ key: 'g', min: 9, max: 10, decimals: 2 }] });
    expect(v.ok ? [] : v.errors).toEqual([]);
    if (v.ok) {
      expect(v.plugin).toMatchObject({ ppeRequired: [], chemicals: [], incidents: [], tags: [], minTrials: 3 });
      expect(v.plugin.charts).toBeUndefined();
      expect(v.plugin.hidden[0]).toMatchObject({ label: '', unit: '' });
    }
  });

  it('bài hỏng đã nằm trong máy bị bỏ qua khi nạp — bài mặc định cùng id vẫn dùng được', () => {
    const broken = ['hidden', 'steps', 'measurements'].map((k, i) => ({ ...base, id: i ? `bai-${i}` : base.id, [k]: [null] })) as unknown as LabPluginDef[];
    const list = mergePlugins([...broken, null as unknown as LabPluginDef, { ...base, id: 'bai-ppe', ppeRequired: 5 } as unknown as LabPluginDef]);
    expect(list.map((p) => p.id)).toEqual(BUILTIN_PLUGINS.map((p) => p.id));
    expect(() => useLabStore.getState().setPlugins(list)).not.toThrow();
    for (const p of list) expect(() => useLabStore.getState().loadPlugin(p.id)).not.toThrow();
  });
});
