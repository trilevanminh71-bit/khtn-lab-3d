/**
 * Kiểm thử các bản sửa sau đợt rà soát mã:
 *  - Công thức bài No-Code lỗi: bị chặn khi nạp bài (pluginValidator) và không làm sập trueResult (trả NaN).
 *  - Bộ tính biểu thức không coi thuộc tính prototype ("constructor", "toString") là biến/hàm.
 *  - Thống kê KHKT không để NaN lọt ra khi thiếu dữ liệu / phương sai bằng 0.
 *  - Đọc số kiểu Việt có phân cách hàng nghìn ("1.234,5").
 *  - Hàng đợi đồng bộ: chia lô ≤ 50 bài, phân loại lỗi 4xx vĩnh viễn.
 *  - Store: nạp lại danh mục không xóa bài đang làm; nháp lưu bộ đếm lần đo; đăng xuất dọn sạch trạng thái.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { checkFormula, evaluateFormula, FormulaError } from '../formulaEvaluator';
import { customFormulaSolver, SOLVER_IDS } from '../solverRegistry';
import { cohenD, welchTTest } from '../statistics';
import { customFormulaErrors, validatePluginDef } from '../../plugins/pluginValidator';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';
import { parseViNumber } from '../../services/appServices';
import { chunkList, isPermanentHttpError, SYNC_CHUNK_SIZE } from '../../offline/db';
import { useLabStore } from '../../store/useLabStore';
import { mulberry32 } from '../../utils/randomizer';
import type { LabPluginDef } from '../../types/lab';

/** Kho giả thay localStorage (môi trường Node không có) */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v)
  };
}

/** Bài No-Code mẫu dựa trên bài mặc định đầu tiên: tham số "d", thông số ẩn "v" */
function customPlugin(formula: Partial<NonNullable<LabPluginDef['formula']>> = {}): LabPluginDef {
  const base = BUILTIN_PLUGINS[0];
  return {
    ...base,
    id: 'bai-tu-tao-kiem-thu',
    solverId: 'custom-formula',
    source: 'wizard',
    params: [{ key: 'd', label: 'Quãng đường', unit: 'm', min: 1, max: 10, step: 0.5, default: 5 }],
    hidden: [{ key: 'v', label: 'Tốc độ', unit: 'm/s', min: 1, max: 2, decimals: 3 }],
    measurements: [{ key: 't', label: 'Thời gian', unit: 's', decimals: 3 }],
    formula: { measureExpr: 'd / v', measureKey: 't', resultExpr: 'v', estimateExpr: 'd / m', noise: 0.01, visualExpr: 'd / 10', ...formula }
  } as LabPluginDef;
}

describe('Công thức bài No-Code lỗi', () => {
  it('bài có công thức hợp lệ qua được bộ kiểm tra', () => {
    const v = validatePluginDef(customPlugin(), SOLVER_IDS);
    expect(v.ok).toBe(true);
  });

  it('chặn biểu thức sai cú pháp / dùng biến chưa khai báo', () => {
    const bad = validatePluginDef(customPlugin({ resultExpr: 'v * (2' }), SOLVER_IDS);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join(' ')).toContain('Biểu thức kết quả');
    const unknownVar = validatePluginDef(customPlugin({ measureExpr: 'd / tocdo' }), SOLVER_IDS);
    expect(unknownVar.ok).toBe(false);
  });

  it('biểu thức ước lượng chỉ được dùng tham số chỉnh và m (không dùng thông số ẩn)', () => {
    expect(customFormulaErrors({ measureExpr: 'd / v', resultExpr: 'v', estimateExpr: 'v + m', visualExpr: '' }, ['d'], ['v'])).toHaveLength(1);
    expect(customFormulaErrors({ measureExpr: 'd / v', resultExpr: 'v', estimateExpr: 'd / m', visualExpr: '' }, ['d'], ['v'])).toHaveLength(0);
  });

  it('trueResult của bài lỗi trả NaN thay vì ném lỗi', () => {
    const plugin = customPlugin({ resultExpr: 'v +' });
    const ctx = { plugin, params: { d: 5 }, hidden: { v: 1.5 }, ppe: { goggles: false, gloves: false, labelCheck: false }, rng: mulberry32(1) };
    expect(Number.isNaN(customFormulaSolver.trueResult(ctx))).toBe(true);
    expect(customFormulaSolver.trueResult({ ...ctx, plugin: customPlugin() })).toBeCloseTo(1.5);
  });
});

describe('Bộ tính biểu thức an toàn', () => {
  it('không coi thuộc tính prototype là biến hoặc hàm', () => {
    expect(() => evaluateFormula('constructor', {})).toThrow(FormulaError);
    expect(() => evaluateFormula('toString(1)', {})).toThrow(FormulaError);
    expect(checkFormula('hasOwnProperty + 1', [])).not.toBeNull();
    expect(evaluateFormula('sqrt(x) + PI * 0', { x: 9 })).toBe(3);
  });
});

describe('Thống kê KHKT không để lọt NaN', () => {
  it('welchTTest: thiếu dữ liệu hoặc phương sai bằng 0', () => {
    expect(welchTTest([1], [2, 3])).toEqual({ t: 0, df: 0, p: 1 });
    expect(welchTTest([], [])).toEqual({ t: 0, df: 0, p: 1 });
    expect(welchTTest([2, 2, 2], [2, 2])).toEqual({ t: 0, df: 3, p: 1 });
    const diff = welchTTest([3, 3, 3], [1, 1]);
    expect(diff.p).toBe(0);
    expect(diff.t).toBe(Number.POSITIVE_INFINITY);
    const normal = welchTTest([1, 2, 3, 4], [2, 3, 4, 5]);
    expect(Number.isFinite(normal.t) && Number.isFinite(normal.p)).toBe(true);
  });

  it('cohenD: nhóm rỗng / một phần tử / độ lệch gộp bằng 0 → 0', () => {
    expect(cohenD([], [1, 2])).toBe(0);
    expect(cohenD([1], [2])).toBe(0);
    expect(cohenD([2, 2], [2, 2])).toBe(0);
    expect(cohenD([1, 2, 3], [2, 3, 4])).toBeCloseTo(-1);
  });
});

describe('Đọc số kiểu Việt Nam', () => {
  it.each([
    ['9,81', 9.81],
    ['9.81', 9.81],
    ['1.234,5', 1234.5],
    ['1,234.5', 1234.5],
    ['1.234.567', 1234567],
    ['1,234,567', 1234567],
    [' -0,5 ', -0.5],
    ['12', 12]
  ])('"%s" → %d', (raw, expected) => {
    expect(parseViNumber(raw)).toBeCloseTo(expected);
  });

  it('chuỗi rỗng hoặc sai định dạng → NaN', () => {
    expect(Number.isNaN(parseViNumber(''))).toBe(true);
    expect(Number.isNaN(parseViNumber('abc'))).toBe(true);
    expect(Number.isNaN(parseViNumber('1,2.3,4'))).toBe(true);
  });
});

describe('Hàng đợi đồng bộ', () => {
  it('chia lô ≤ 50 bài, giữ thứ tự', () => {
    const items = Array.from({ length: 123 }, (_, i) => i);
    const chunks = chunkList(items, SYNC_CHUNK_SIZE);
    expect(chunks.map((c) => c.length)).toEqual([50, 50, 23]);
    expect(chunks.flat()).toEqual(items);
    expect(chunkList([], SYNC_CHUNK_SIZE)).toEqual([]);
  });

  it('phân loại lỗi 4xx vĩnh viễn (trừ 408/429) và lỗi tạm thời', () => {
    expect(isPermanentHttpError(422)).toBe(true);
    expect(isPermanentHttpError(413)).toBe(true);
    expect(isPermanentHttpError(408)).toBe(false);
    expect(isPermanentHttpError(429)).toBe(false);
    expect(isPermanentHttpError(500)).toBe(false);
  });
});

describe('Store: giữ bài làm dở và dọn trạng thái', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage(), configurable: true, writable: true });
  });
  const st = useLabStore.getState;
  const plugin = BUILTIN_PLUGINS[0];
  const fakeTrial = { index: 1, params: {}, values: { x: 1 }, at: 1 };

  it('nạp lại danh mục với object mới cùng nội dung không xóa số liệu đang làm', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(plugin.id);
    useLabStore.setState({ trials: [fakeTrial] });
    const startedAt = st().startedAt;
    st().setPlugins(BUILTIN_PLUGINS.map((p) => JSON.parse(JSON.stringify(p)) as LabPluginDef));
    expect(st().trials).toHaveLength(1);
    expect(st().startedAt).toBe(startedAt);
  });

  it('bài bị sửa thật (đổi phiên bản) → mở lại theo định nghĩa mới', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(plugin.id);
    useLabStore.setState({ trials: [fakeTrial] });
    st().setPlugins(BUILTIN_PLUGINS.map((p) => (p.id === plugin.id ? { ...p, version: p.version + 1 } : p)));
    expect(st().trials).toHaveLength(0);
    expect(st().plugin.version).toBe(plugin.version + 1);
  });

  it('nháp lưu bộ đếm lần đo; khôi phục lấy max(số lần đo, bộ đếm đã lưu)', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(plugin.id);
    useLabStore.setState({ trials: [fakeTrial], measureSeq: 4 });
    const draft = st().getDraft();
    expect(draft.measureSeq).toBe(4);
    st().loadPlugin(plugin.id);
    expect(st().measureSeq).toBe(0);
    expect(st().restoreDraft(draft)).toBe(true);
    expect(st().measureSeq).toBe(4);
    const { measureSeq: _old, ...legacy } = draft;
    expect(_old).toBe(4);
    expect(st().restoreDraft({ ...legacy, trials: [fakeTrial, { ...fakeTrial, index: 2 }] })).toBe(true);
    expect(st().measureSeq).toBe(2);
  });

  it('màn hình đôi: mở bài trùng bài bên phải → bài bên phải đổi sang bài khác', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS });
    st().loadPlugin(plugin.id);
    const other = BUILTIN_PLUGINS.find((p) => p.id !== plugin.id) as LabPluginDef;
    st().setSplitScreen(true, other.id);
    st().loadPlugin(other.id);
    expect(st().comparePluginId).not.toBe(other.id);
    expect(st().comparePluginId).not.toBeNull();
    st().setSplitScreen(false);
  });

  it('đăng xuất dọn bàn tự do, KHKT, màn hình đôi, trợ lý; giáo viên đăng nhập thì bỏ phiên học sinh', () => {
    useLabStore.setState({ plugins: BUILTIN_PLUGINS, sandboxItems: ['beaker'], sandboxSel: 0, khktMode: true, splitScreen: true, comparePluginId: BUILTIN_PLUGINS[1].id, tutorOpen: true });
    st().logout();
    expect(st().sandboxItems).toEqual([]);
    expect(st().sandboxSel).toBeNull();
    expect(st().khktMode).toBe(false);
    expect(st().splitScreen).toBe(false);
    expect(st().tutorOpen).toBe(false);

    st().setSession({ studentName: 'An', classCode: '10A1', studentCode: 'HS001', seed: 1 });
    localStorage.setItem('khtn-lab-session', '{"x":1}');
    st().loginTeacher({ role: 'teacher', name: 'Cô Lan', savedAt: 1 });
    expect(st().session).toBeNull();
    expect(localStorage.getItem('khtn-lab-session')).toBeNull();
  });
});
