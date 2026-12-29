/**
 * plugins/pluginValidator.ts — Kiểm tra một bài học JSON (từ CMS, No-Code Wizard, file nhập
 * hoặc gói Remote) trước khi nạp, để dữ liệu sai không làm hỏng ứng dụng.
 * Đầu vào: giá trị `unknown` (đã JSON.parse). Đầu ra: danh sách lỗi tiếng Việt + plugin đã chuẩn hóa.
 */
import type { LabPluginDef, SceneTemplateId, SubjectId } from '../types/lab';
import { checkFormula } from '../engines/formulaEvaluator';

const SUBJECTS: SubjectId[] = ['physics', 'chemistry', 'biology'];
const TEMPLATES: SceneTemplateId[] = ['track', 'circuit', 'beaker', 'titration', 'microscope', 'force', 'airtrack', 'molecule', 'cell', 'membrane', 'signal'];

/** Giá trị mặc định cho các trường tùy chọn của bài tự tạo */
const PLUGIN_DEFAULTS: Omit<LabPluginDef, 'id' | 'title' | 'subject' | 'sceneTemplate' | 'solverId' | 'params' | 'hidden' | 'measurements' | 'result' | 'steps' | 'preQuiz' | 'postQuiz' | 'objectives'> = {
  version: 1,
  shortTitle: '',
  sgkRef: 'Bài tự tạo',
  chapter: 'Mở rộng',
  grade: 10,
  durationMin: 20,
  theory: '',
  sceneOptions: {},
  minTrials: 3,
  ppeRequired: [],
  chemicals: [],
  incidents: [],
  meniscusSkill: false,
  conclusionPrompt: 'Nêu kết luận rút ra từ thí nghiệm.',
  conclusionKeywords: [],
  tags: [],
  source: 'cms'
};

export type ValidationResult = { ok: true; plugin: LabPluginDef } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isCount = (v: unknown): boolean => isNum(v) && Number.isInteger(v) && v >= 0;
/** Số chữ số thập phân: ngoài khoảng này toFixed / toLocaleString ném lỗi */
const isDecimals = (v: unknown): boolean => isCount(v) && (v as number) <= 10;

type Check = (v: unknown) => boolean;
const opt = (c: Check): Check => (v) => v === undefined || c(v);
const oneOf = (list: readonly string[]): Check => (v) => isStr(v) && list.includes(v);
const listOf = (c: Check): Check => (v) => Array.isArray(v) && v.every(c);
const mapOf = (c: Check): Check => (v) => isObj(v) && Object.values(v).every(c);
const shape = (fields: Record<string, Check>): Check => (v) => isObj(v) && Object.entries(fields).every(([k, c]) => c(v[k]));

const showIf = opt(shape({ key: isStr, in: listOf(isNum) }));
/** Nhãn chỉ để hiển thị: thiếu thì điền chuỗi rỗng (fillLabels) thay vì từ chối cả bài */
const label = opt(isStr);
const column = { key: isStr, label, unit: label, decimals: isDecimals, showIf, valueLabels: opt(mapOf(isStr)) };

const PPE_KEYS = ['goggles', 'gloves', 'labelCheck'];
/** Cấu trúc TỪNG PHẦN TỬ của mọi trường danh sách: một phần tử null cũng đủ làm sập ứng dụng khi nạp bài */
const ITEM_CHECKS: Record<string, { what: string; ok: Check }> = {
  params: { what: 'key, min, max, step (> 0), default', ok: shape({ key: isStr, label, unit: label, min: isNum, max: isNum, default: isNum, step: (v) => isNum(v) && v > 0, description: label, showIf }) },
  hidden: { what: 'key, min, max, decimals', ok: shape({ key: isStr, label, unit: label, min: isNum, max: isNum, decimals: isDecimals }) },
  measurements: { what: 'key, decimals (0–10)', ok: shape(column) },
  derived: { what: 'key, decimals (0–10)', ok: shape({ ...column, expr: label }) },
  steps: {
    what: 'id, title, action',
    ok: shape({ id: isStr, title: isStr, instruction: label, action: oneOf(['click', 'snap', 'adjust', 'measure', 'observe', 'record']), trigger: label, requiresPpe: opt(isBool), hint: label, lockParams: opt(listOf(isStr)) })
  },
  objectives: { what: 'chuỗi', ok: isStr },
  ppeRequired: { what: 'goggles, gloves hoặc labelCheck', ok: oneOf(PPE_KEYS) },
  chemicals: { what: 'name', ok: shape({ name: isStr, formula: label, concentration: label, hazards: opt(listOf(isStr)) }) },
  incidents: { what: 'id, title, message, severity (info, warning, danger)', ok: shape({ id: isStr, title: isStr, message: label, severity: oneOf(['info', 'warning', 'danger']) }) },
  conclusionKeywords: { what: 'chuỗi', ok: isStr },
  tags: { what: 'chuỗi', ok: isStr },
  tools: { what: 'mc964 hoặc oxidation', ok: oneOf(['mc964', 'oxidation']) },
  tables: { what: 'title, showIf', ok: shape({ title: isStr, showIf: (v) => v !== undefined && showIf(v) }) },
  charts: {
    what: 'id, kind (line, scatter, bar), x, y',
    ok: shape({ id: isStr, title: label, kind: oneOf(['line', 'scatter', 'bar']), x: isStr, y: isStr, xLabel: label, yLabel: label, groupBy: label, refLine: opt(shape({ value: isNum, label })), showIf, fit: opt(oneOf(['linear'])) })
  }
};

/** Trường đơn (không phải danh sách). Đều tùy chọn vì có giá trị mặc định */
const FIELD_CHECKS: Record<string, { what: string; ok: Check }> = {
  version: { what: 'số nguyên ≥ 0', ok: isCount },
  grade: { what: 'số', ok: isNum },
  durationMin: { what: 'số', ok: isNum },
  minTrials: { what: 'số nguyên ≥ 0', ok: isCount },
  meniscusSkill: { what: 'true hoặc false', ok: isBool },
  sceneOptions: { what: 'đối tượng gồm chuỗi, số hoặc true/false', ok: mapOf((v) => isStr(v) || isNum(v) || isBool(v)) },
  validity: {
    what: 'đối tượng quy tắc lần đo hợp lệ',
    ok: shape({
      requireEq: opt(mapOf(isNum)),
      nonZero: opt(listOf(isStr)),
      fixedParams: opt(listOf(isStr)),
      varyParam: opt(shape({ key: isStr, minDistinct: isCount })),
      notReadyMessage: label,
      noManualRows: opt(isBool),
      requireValidToSubmit: opt(isBool),
      hideHintUntilSubmit: opt(isBool)
    })
  },
  ...Object.fromEntries(['shortTitle', 'sgkRef', 'chapter', 'theory', 'equation', 'conclusionPrompt'].map((k) => [k, { what: 'chuỗi', ok: isStr }]))
};

/** Báo lỗi mọi trường danh sách / trường đơn sai cấu trúc. Trường vắng mặt được bỏ qua (kiểm ở chỗ khác nếu bắt buộc) */
function structureErrors(r: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const [k, { what, ok }] of Object.entries(ITEM_CHECKS)) {
    const list = r[k];
    if (list === undefined) continue;
    if (!Array.isArray(list)) out.push(`Trường "${k}" phải là danh sách.`);
    else list.forEach((x, i) => !ok(x) && out.push(`Trường "${k}", mục #${i + 1} sai cấu trúc (cần ${what}).`));
  }
  for (const [k, { what, ok }] of Object.entries(FIELD_CHECKS)) if (r[k] !== undefined && !ok(r[k])) out.push(`Trường "${k}" phải là ${what}.`);
  return out;
}

/** Nhãn hiển thị còn thiếu → chuỗi rỗng, để giao diện không in "undefined" và không lỗi khi xử lí chuỗi */
function fillLabels(p: LabPluginDef): LabPluginDef {
  const fill = <T extends object>(list: T[], blank: Partial<T>): T[] => list.map((x) => ({ ...blank, ...x }));
  const names = { label: '', unit: '' };
  return {
    ...p,
    params: fill(p.params, names),
    hidden: fill(p.hidden, names),
    measurements: fill(p.measurements, names),
    steps: fill(p.steps, { instruction: '' }),
    chemicals: fill(p.chemicals, { formula: '', concentration: '', hazards: [] }),
    incidents: fill(p.incidents, { message: '' }),
    preQuiz: fill(p.preQuiz, { explanation: '' }),
    postQuiz: fill(p.postQuiz, { explanation: '' }),
    result: fill([p.result], { ...names, decimals: 2, hint: '' })[0],
    ...(p.derived ? { derived: fill(p.derived, names) } : {}),
    ...(p.charts ? { charts: fill(p.charts, { title: '', xLabel: '', yLabel: '' }) } : {})
  };
}

/** Lấy danh sách khóa (key) của mảng tham số / thông số ẩn; phần tử sai cấu trúc bị bỏ qua (đã báo lỗi ở chỗ khác) */
function keysOf(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((x): x is Record<string, unknown> => isObj(x) && isStr(x.key)).map((x) => x.key as string) : [];
}

/**
 * Kiểm tra các biểu thức của bài No-Code bằng chính bộ tính an toàn (checkFormula) với đúng bảng biến lúc chạy:
 *  - biểu thức đo, kết quả, hoạt cảnh: tham số chỉnh + thông số ẩn (giống varsOf trong solverRegistry);
 *  - biểu thức ước lượng: tham số chỉnh + "m" (giá trị đo mỗi lần — học sinh không biết thông số ẩn).
 * Đầu ra: danh sách lỗi tiếng Việt (rỗng nếu hợp lệ). Biểu thức lỗi bị chặn ngay từ lúc nạp bài,
 * thay vì làm sập phiếu báo cáo khi học sinh nộp.
 */
export function customFormulaErrors(f: Record<string, unknown>, paramKeys: string[], hiddenKeys: string[]): string[] {
  const out: string[] = [];
  const runVars = [...paramKeys, ...hiddenKeys];
  const checks: Array<[string, unknown, string[]]> = [
    ['Biểu thức đo', f.measureExpr, runVars],
    ['Biểu thức kết quả', f.resultExpr, runVars],
    ['Biểu thức ước lượng từ số liệu', f.estimateExpr, [...paramKeys, 'm']]
  ];
  // Biểu thức hoạt cảnh là tùy chọn (trống → dùng hằng số mặc định)
  if (isStr(f.visualExpr) && f.visualExpr.trim()) checks.push(['Biểu thức hoạt cảnh', f.visualExpr, runVars]);
  for (const [label, expr, vars] of checks) {
    if (!isStr(expr) || !expr.trim()) {
      out.push(`${label} đang trống.`);
      continue;
    }
    const err = checkFormula(expr, vars);
    if (err) out.push(`${label}: ${err}`);
  }
  return out;
}

const NOTE_MAX = 600;

/** Kiểm tra các trường chú thích tùy chọn: ppeNotes (mục bảo hộ → lí do) và equipmentNotes (danh sách dụng cụ) */
export function noteErrors(r: Record<string, unknown>): string[] {
  const out: string[] = [];
  if (r.ppeNotes !== undefined) {
    if (!isObj(r.ppeNotes)) out.push('Trường "ppeNotes" phải là đối tượng {mục bảo hộ: lời giải thích}.');
    else {
      for (const [k, v] of Object.entries(r.ppeNotes)) {
        if (!PPE_KEYS.includes(k)) out.push(`ppeNotes: mục bảo hộ "${k}" không hợp lệ (goggles, gloves hoặc labelCheck).`);
        else if (!isStr(v) || v.length > NOTE_MAX) out.push(`ppeNotes.${k} phải là chuỗi tối đa ${NOTE_MAX} ký tự.`);
      }
    }
  }
  if (r.equipmentNotes !== undefined) {
    if (!Array.isArray(r.equipmentNotes)) out.push('Trường "equipmentNotes" phải là danh sách.');
    else if (r.equipmentNotes.length > 30) out.push('equipmentNotes tối đa 30 dụng cụ.');
    else {
      r.equipmentNotes.forEach((n, i) => {
        if (!isObj(n) || !isStr(n.name) || !n.name.trim() || n.name.length > 160 || !isStr(n.role) || n.role.length > NOTE_MAX || !isStr(n.purpose) || n.purpose.length > NOTE_MAX) {
          out.push(`Chú thích dụng cụ #${i + 1} cần name, role, purpose là chuỗi (name tối đa 160, role/purpose tối đa ${NOTE_MAX} ký tự).`);
        } else if (n.caution !== undefined && (!isStr(n.caution) || n.caution.length > NOTE_MAX)) {
          out.push(`Chú thích dụng cụ #${i + 1}: "caution" phải là chuỗi tối đa ${NOTE_MAX} ký tự.`);
        } else if (n.trigger !== undefined && (!isStr(n.trigger) || n.trigger.length > 80 || !/^[a-z0-9_-]+(,[a-z0-9_-]+)*$/i.test(n.trigger))) {
          out.push(`Chú thích dụng cụ #${i + 1}: "trigger" phải là thẻ vật thể 3D (chữ, số, gạch), nhiều thẻ cách nhau dấu phẩy, tối đa 80 ký tự.`);
        }
      });
    }
  }
  return out;
}

export function validatePluginDef(raw: unknown, knownSolvers: string[]): ValidationResult {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['Dữ liệu bài học không phải đối tượng JSON.'] };
  // Trường để null = không khai báo → dùng giá trị mặc định
  const r = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null && v !== undefined));
  if (!isStr(r.id) || !/^[a-z0-9-]{3,60}$/.test(r.id)) errors.push('Mã bài (id) phải gồm chữ thường, số, gạch ngang (3–60 ký tự).');
  if (!isStr(r.title) || r.title.trim().length < 3) errors.push('Thiếu tên bài thí nghiệm.');
  if (!SUBJECTS.includes(r.subject as SubjectId)) errors.push('Môn học phải là physics, chemistry hoặc biology.');
  if (!TEMPLATES.includes(r.sceneTemplate as SceneTemplateId)) errors.push('Template 3D không hợp lệ.');
  if (!isStr(r.solverId) || !knownSolvers.includes(r.solverId)) errors.push(`Bộ giải "${String(r.solverId)}" không tồn tại.`);
  if (r.solverId === 'custom-formula') {
    const f = r.formula;
    if (!isObj(f) || !isStr(f.measureExpr) || !isStr(f.resultExpr) || !isStr(f.estimateExpr) || !isStr(f.measureKey)) {
      errors.push('Bài No-Code cần đủ biểu thức đo, biểu thức kết quả và biểu thức ước lượng.');
    } else {
      errors.push(...customFormulaErrors(f, keysOf(r.params), keysOf(r.hidden)));
    }
  }
  const arrays = ['params', 'hidden', 'measurements', 'steps', 'preQuiz', 'postQuiz', 'objectives'] as const;
  for (const k of arrays) if (r[k] === undefined || (!(k in ITEM_CHECKS) && !Array.isArray(r[k]))) errors.push(`Trường "${k}" phải là danh sách.`);
  errors.push(...structureErrors(r));
  if (Array.isArray(r.params)) {
    r.params.forEach((p, i) => {
      if (isObj(p) && isNum(p.min) && isNum(p.max) && p.min >= p.max) errors.push(`Tham số "${String(p.key)}": min phải nhỏ hơn max.`);
      if (isObj(p) && p.options !== undefined && (!Array.isArray(p.options) || !p.options.every((o) => isObj(o) && isNum(o.value) && isStr(o.label)))) {
        errors.push(`Tham số #${i + 1}: danh sách lựa chọn (options) sai cấu trúc.`);
      }
    });
  }
  if (Array.isArray(r.steps) && r.steps.length === 0) errors.push('Bài học cần ít nhất 1 bước.');
  const checkQuiz = (q: unknown, label: string): void => {
    if (!Array.isArray(q)) return;
    q.forEach((item, i) => {
      if (!isObj(item) || !opt(isStr)(item.id) || !isStr(item.prompt) || !Array.isArray(item.options) || !item.options.every(isStr) || !isCount(item.correctIndex) || !opt(isStr)(item.explanation) || !opt(isStr)(item.misconceptionId)) {
        errors.push(`${label} câu ${i + 1} sai cấu trúc.`);
      } else if ((item.correctIndex as number) >= item.options.length) {
        errors.push(`${label} câu ${i + 1}: đáp án đúng nằm ngoài danh sách lựa chọn.`);
      }
    });
  };
  checkQuiz(r.preQuiz, 'Câu hỏi trước');
  checkQuiz(r.postQuiz, 'Câu hỏi sau');
  if (!isObj(r.result) || !isStr(r.result.key) || !isNum(r.result.tolerancePercent)) {
    errors.push('Thiếu đại lượng kết quả (result.key, result.tolerancePercent).');
  } else if (!shape({ label, unit: label, hint: label, decimals: opt(isDecimals), exact: opt(isBool) })(r.result)) {
    errors.push('Đại lượng kết quả (result) sai cấu trúc: label, unit, hint là chuỗi; decimals là số nguyên 0–10.');
  }
  errors.push(...noteErrors(r));
  if (errors.length) return { ok: false, errors };
  // Chuẩn hóa các trường tùy chọn
  const plugin = fillLabels({ ...PLUGIN_DEFAULTS, ...(r as unknown as LabPluginDef) });
  if (!plugin.shortTitle) plugin.shortTitle = plugin.title;
  return { ok: true, plugin };
}
