/**
 * utils/trialTable.ts — Mô hình bảng số liệu dùng chung cho HUD, phiếu báo cáo, phiếu in và biểu đồ.
 * Đầu vào: plugin + các lần đo. Đầu ra: danh sách cột (tham số → số đo → cột tự tính), lọc theo `showIf`,
 * và hàm đọc giá trị số / chữ của từng ô. Không làm thay đổi dữ liệu gốc.
 */
import type { LabPluginDef, ParamDef, ShowIf, SolveContext, SummaryLine, TrialRecord } from '../types/lab';
import { evaluateFormula } from '../engines/formulaEvaluator';
import { getSolver } from '../engines/solverRegistry';
import { columnLabel } from './columnLabels';

export interface TableColumn {
  key: string;
  label: string;
  unit: string;
  kind: 'param' | 'measure' | 'derived';
  decimals: number;
  showIf?: ShowIf;
  valueLabels?: Record<string, string>;
}

export function matchShowIf(cond: ShowIf | undefined, params: Record<string, number>): boolean {
  return !cond || cond.in.includes(Math.round(params[cond.key]));
}

/** Nhãn lựa chọn của tham số rời rạc (nếu có) */
export function optionLabel(p: ParamDef, value: number): string | undefined {
  return p.options?.find((o) => o.value === value)?.label;
}

/** Giá trị các cột tự tính của một lần đo; lỗi công thức → NaN (hiển thị "—") */
export function derivedValues(plugin: LabPluginDef, trial: TrialRecord, all: TrialRecord[]): Record<string, number> {
  const defs = plugin.derived ?? [];
  if (!defs.length) return {};
  let bySolver: Record<string, number> = {};
  try {
    bySolver = getSolver(plugin.solverId).derive?.(trial, all, plugin) ?? {};
  } catch {
    bySolver = {};
  }
  const out: Record<string, number> = {};
  for (const d of defs) {
    if (!matchShowIf(d.showIf, trial.params)) {
      out[d.key] = Number.NaN;
      continue;
    }
    if (d.expr) {
      try {
        out[d.key] = evaluateFormula(d.expr, { ...trial.params, ...trial.values, ...out });
      } catch {
        out[d.key] = Number.NaN;
      }
    } else out[d.key] = bySolver[d.key] ?? Number.NaN;
  }
  return out;
}

/** Cột hiển thị: cột có điều kiện chỉ hiện khi ít nhất một lần đo thỏa điều kiện */
export function buildColumns(plugin: LabPluginDef, trials: TrialRecord[]): TableColumn[] {
  const visible = (c: ShowIf | undefined): boolean => !c || trials.length === 0 || trials.some((t) => matchShowIf(c, t.params));
  const cols: TableColumn[] = [];
  for (const p of plugin.params) {
    if (!visible(p.showIf)) continue;
    const labels = p.options ? Object.fromEntries(p.options.map((o) => [String(o.value), o.label])) : undefined;
    cols.push({ key: p.key, label: columnLabel(p), unit: p.unit, kind: 'param', decimals: 3, showIf: p.showIf, valueLabels: labels });
  }
  for (const m of plugin.measurements) if (visible(m.showIf)) cols.push({ ...m, kind: 'measure' });
  for (const d of plugin.derived ?? []) if (visible(d.showIf)) cols.push({ ...d, kind: 'derived' });
  return cols;
}

/** Tiêu đề cột kèm đơn vị; cột không đơn vị không hiện ngoặc thừa với dữ liệu dạng chữ */
export function columnTitle(c: TableColumn): string {
  if (c.valueLabels && !c.unit) return c.label;
  return `${c.label} (${c.unit || '–'})`;
}

/** Giá trị số của một ô; không áp dụng → NaN */
export function cellNumber(c: TableColumn, trial: TrialRecord, derived: Record<string, number>): number {
  if (!matchShowIf(c.showIf, trial.params)) return Number.NaN;
  const v = c.kind === 'param' ? trial.params[c.key] : c.kind === 'measure' ? trial.values[c.key] : derived[c.key];
  return typeof v === 'number' ? v : Number.NaN;
}

/** Chữ hiển thị trong một ô */
export function cellText(c: TableColumn, trial: TrialRecord, derived: Record<string, number>): string {
  const v = cellNumber(c, trial, derived);
  if (!Number.isFinite(v)) return '—';
  const named = c.valueLabels?.[String(v)];
  if (named !== undefined) return named;
  return v.toLocaleString('vi-VN', { maximumFractionDigits: c.decimals });
}

/**
 * Bố cục bảng trên màn hình (khung bên hẹp): số đo và cột tự tính đứng trước, rồi đến thông số có thay đổi;
 * thông số giống nhau ở mọi lần đo được tách ra để ghi một lần phía trên bảng. Phiếu in không dùng hàm này.
 */
export function screenColumns(cols: TableColumn[], rows: TrialRecord[]): { shown: TableColumn[]; constant: TableColumn[] } {
  const isConstant = (c: TableColumn): boolean => {
    if (c.kind !== 'param' || !rows.length) return false;
    const first = cellNumber(c, rows[0], {});
    return Number.isFinite(first) && rows.every((t) => cellNumber(c, t, {}) === first);
  };
  const constant = cols.filter(isConstant);
  const results = cols.filter((c) => c.kind !== 'param');
  const varying = cols.filter((c) => c.kind === 'param' && !constant.includes(c));
  return { shown: [...results, ...varying], constant };
}

/** Một lần đo VÍ DỤ (thông số ẩn lấy giữa khoảng, không phải của học sinh) để minh họa cách ghi bảng */
export function exampleTrial(plugin: LabPluginDef, params: Record<string, number>): TrialRecord | null {
  try {
    const hidden = Object.fromEntries(plugin.hidden.map((h) => [h.key, Number(((h.min + h.max) / 2).toFixed(h.decimals))]));
    const r = getSolver(plugin.solverId).measure({ plugin, params, hidden, ppe: { goggles: true, gloves: true, labelCheck: true }, rng: () => 0.5 });
    return { index: 0, params: { ...params }, values: r.values, at: 0 };
  } catch {
    return null;
  }
}

/** Lí do một lần đo chưa đạt yêu cầu số đo (endpoint, số đọc 0) — null nếu đạt */
export function valueIssue(plugin: LabPluginDef, values: Record<string, number>): string | null {
  const v = plugin.validity;
  if (!v) return null;
  for (const [k, want] of Object.entries(v.requireEq ?? {})) {
    if (values[k] !== want) {
      const m = plugin.measurements.find((x) => x.key === k);
      return k === 'endpoint' ? 'Chưa đạt điểm cuối' : `${m?.label ?? k} ≠ ${want}`;
    }
  }
  for (const k of v.nonZero ?? []) {
    if (!values[k]) return `${plugin.measurements.find((x) => x.key === k)?.label ?? k} = 0`;
  }
  return null;
}

/** Câu báo cho học sinh khi lần đo chưa ghi được: lí do cụ thể của bộ giải → thông báo chung của bài → câu mặc định; null nếu đạt */
export function rejectionMessage(plugin: LabPluginDef, trial: TrialRecord, base: SolveContext): string | null {
  const issue = valueIssue(plugin, trial.values);
  if (!issue) return null;
  let reason: string | null = null;
  try {
    reason = getSolver(plugin.solverId).rejectionReason?.(trial, { ...base, params: trial.params }) ?? null;
  } catch {
    reason = null;
  }
  return reason ?? plugin.validity?.notReadyMessage ?? `Lần đo chưa đạt: ${issue}.`;
}

/** Lí do loại một lần đo khỏi tính toán — null nếu hợp lệ */
export function trialIssue(plugin: LabPluginDef, t: TrialRecord, trials: TrialRecord[]): string | null {
  if (t.flagged) return 'Đánh dấu đo lỗi';
  if (t.paramChanged) return 'Đổi thông số giữa chừng';
  const vi = valueIssue(plugin, t.values);
  if (vi) return vi;
  const fixed = plugin.validity?.fixedParams ?? [];
  if (fixed.length) {
    const ref = trials.find((x) => !x.flagged && !x.paramChanged && !valueIssue(plugin, x.values));
    if (ref && ref !== t) {
      const diff = fixed.filter((k) => ref.params[k] !== t.params[k]);
      if (diff.length) return `Khác thông số lần ${ref.index}: ${diff.map((k) => plugin.params.find((p) => p.key === k)?.label ?? k).join(', ')}`;
    }
  }
  return null;
}

/** Các lần đo hợp lệ (dùng cho trung bình, ước lượng, chấm điểm) */
export function validTrials(plugin: LabPluginDef, trials: TrialRecord[]): TrialRecord[] {
  return trials.filter((t) => !trialIssue(plugin, t, trials));
}

/**
 * Tiến độ của quy tắc validity.varyParam trên các lần đo HỢP LỆ: số giá trị khác nhau đã đo / cần đo.
 * Có `sameParam` → đếm riêng theo từng giá trị của thông số đó và lấy nhóm đủ nhất; `within` = nhãn thông số nhóm.
 * null = bài không có quy tắc (hoặc quy tắc trỏ tới thông số không tồn tại → bỏ qua để không khóa bài).
 */
export function varyProgress(plugin: LabPluginDef, valid: TrialRecord[]): { label: string; distinct: number; min: number; within?: string } | null {
  const rule = plugin.validity?.varyParam;
  const def = rule && plugin.params.find((p) => p.key === rule.key);
  if (!rule || !def) return null;
  // Làm tròn để sai số dấu phẩy động (0,1 + 0,2) không bị đếm thành một giá trị mới
  const group = rule.sameParam ? plugin.params.find((p) => p.key === rule.sameParam) : undefined;
  const id = (t: TrialRecord, key: string): string => Number(t.params[key]).toFixed(6);
  const groups = new Map<string, Set<string>>();
  for (const t of valid) {
    const g = group ? id(t, group.key) : '';
    groups.set(g, (groups.get(g) ?? new Set<string>()).add(id(t, rule.key)));
  }
  return { label: def.label, distinct: Math.max(0, ...[...groups.values()].map((s) => s.size)), min: rule.minDistinct, ...(group ? { within: group.label } : {}) };
}

/** Thông số phải giữ cố định đang khác lần đo hợp lệ đầu tiên (đo lúc này sẽ bị loại); `refIndex` = lần đo đó */
export function fixedMismatch(plugin: LabPluginDef, trials: TrialRecord[], params: Record<string, number>): { key: string; refIndex: number } | null {
  const ref = validTrials(plugin, trials)[0];
  const key = ref && plugin.validity?.fixedParams?.find((k) => ref.params[k] !== params[k]);
  return ref && key ? { key, refIndex: ref.index } : null;
}

/**
 * Quy tắc varyParam còn thiếu giá trị mà giá trị đang chọn ĐÃ có trong bảng → đo nữa cũng không thêm được giá trị mới.
 * Trả về thông số cần đổi và số giá trị khác nhau còn thiếu; null = đo tiếp được.
 */
export function repeatedVary(plugin: LabPluginDef, trials: TrialRecord[], params: Record<string, number>): { key: string; missing: number; grouped: boolean } | null {
  const valid = validTrials(plugin, trials);
  const vary = varyProgress(plugin, valid);
  const rule = plugin.validity?.varyParam;
  if (!rule || !vary || vary.distinct >= vary.min) return null;
  const same = (t: TrialRecord, key: string): boolean => Number(t.params[key]).toFixed(6) === Number(params[key]).toFixed(6);
  const group = rule.sameParam && plugin.params.some((p) => p.key === rule.sameParam) ? rule.sameParam : undefined;
  const taken = valid.some((t) => same(t, rule.key) && (!group || same(t, group)));
  return taken ? { key: rule.key, missing: vary.min - vary.distinct, grouped: !!group } : null;
}

/** Còn phải đo thêm bao nhiêu lần (`more`) và câu nhắc khi chưa đủ giá trị khác nhau (`varyMessage`, null nếu đủ / không có quy tắc) */
export function trialNeed(plugin: LabPluginDef, trials: TrialRecord[]): { more: number; varyMessage: string | null } {
  const valid = validTrials(plugin, trials);
  const vary = varyProgress(plugin, valid);
  const moreValues = vary ? Math.max(0, vary.min - vary.distinct) : 0;
  const moreTrials = plugin.minTrials - (plugin.validity ? valid.length : trials.length);
  return {
    more: Math.max(0, moreTrials, moreValues),
    varyMessage:
      !vary || moreValues === 0
        ? null
        : vary.within
          ? `Cần đo ở ít nhất ${vary.min} giá trị "${vary.label}" khác nhau với cùng một lựa chọn "${vary.within}" (đang có ${vary.distinct}).`
          : `Cần đo ở ít nhất ${vary.min} giá trị "${vary.label}" khác nhau (đang có ${vary.distinct}).`
  };
}

/**
 * Đáp án đúng (`truth`) và giá trị suy ra từ số liệu (`estimate`) của đại lượng kết quả — dùng chung cho HUD, phiếu báo cáo,
 * kiểm tra trước khi nộp và bảng Debug. Cả hai nhận cùng các lần đo hợp lệ và thông số của lần đo HỢP LỆ cuối
 * (không phụ thuộc thanh trượt chỉnh sau khi đo). Công thức bài lỗi → NaN thay vì ném lỗi.
 */
export function computeResult(plugin: LabPluginDef, trials: TrialRecord[], base: SolveContext): { truth: number; estimate: number } {
  const valid = validTrials(plugin, trials);
  const last = valid[valid.length - 1] ?? trials[trials.length - 1];
  const ctx = last ? { ...base, params: last.params } : base;
  const safe = (run: () => number): number => {
    try {
      return run();
    } catch {
      return Number.NaN;
    }
  };
  return {
    truth: safe(() => getSolver(plugin.solverId).trueResult(ctx, valid)),
    estimate: safe(() => getSolver(plugin.solverId).estimateFromTrials(valid, ctx))
  };
}

/** Xử lí số liệu tự động của bài; lỗi dữ liệu → danh sách rỗng */
export function safeSummary(plugin: LabPluginDef, trials: TrialRecord[]): SummaryLine[] {
  try {
    return getSolver(plugin.solverId).summarize?.(validTrials(plugin, trials), plugin) ?? [];
  } catch {
    return [];
  }
}

/** Số tham số thay đổi giữa hai lần đo liên tiếp (nguyên tắc: mỗi lần chỉ đổi một đại lượng) */
export function changedParams(plugin: LabPluginDef, a: TrialRecord, b: TrialRecord): string[] {
  return plugin.params
    .filter((p) => matchShowIf(p.showIf, a.params) && matchShowIf(p.showIf, b.params) && a.params[p.key] !== b.params[p.key])
    .map((p) => p.label);
}
