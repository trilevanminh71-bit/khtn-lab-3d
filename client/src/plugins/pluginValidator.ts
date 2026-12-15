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

const PPE_KEYS = ['goggles', 'gloves', 'labelCheck'];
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
  const r = raw;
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
  for (const k of arrays) if (!Array.isArray(r[k])) errors.push(`Trường "${k}" phải là danh sách.`);
  if (Array.isArray(r.params)) {
    r.params.forEach((p, i) => {
      if (!isObj(p) || !isStr(p.key) || !isNum(p.min) || !isNum(p.max) || !isNum(p.default) || !isNum(p.step)) {
        errors.push(`Tham số #${i + 1} thiếu key/min/max/step/default.`);
      } else if (p.min >= p.max) errors.push(`Tham số "${p.key}": min phải nhỏ hơn max.`);
      if (isObj(p) && p.options !== undefined && (!Array.isArray(p.options) || !p.options.every((o) => isObj(o) && isNum(o.value) && isStr(o.label)))) {
        errors.push(`Tham số #${i + 1}: danh sách lựa chọn (options) sai cấu trúc.`);
      }
    });
  }
  if (Array.isArray(r.steps) && r.steps.length === 0) errors.push('Bài học cần ít nhất 1 bước.');
  const checkQuiz = (q: unknown, label: string): void => {
    if (!Array.isArray(q)) return;
    q.forEach((item, i) => {
      if (!isObj(item) || !isStr(item.prompt) || !Array.isArray(item.options) || !isNum(item.correctIndex)) {
        errors.push(`${label} câu ${i + 1} sai cấu trúc.`);
      } else if (item.correctIndex < 0 || item.correctIndex >= item.options.length) {
        errors.push(`${label} câu ${i + 1}: đáp án đúng nằm ngoài danh sách lựa chọn.`);
      }
    });
  };
  checkQuiz(r.preQuiz, 'Câu hỏi trước');
  checkQuiz(r.postQuiz, 'Câu hỏi sau');
  if (!isObj(r.result) || !isStr(r.result.key) || !isNum(r.result.tolerancePercent)) {
    errors.push('Thiếu đại lượng kết quả (result.key, result.tolerancePercent).');
  }
  for (const k of ['derived', 'charts'] as const) if (r[k] !== undefined && !Array.isArray(r[k])) errors.push(`Trường "${k}" phải là danh sách.`);
  errors.push(...noteErrors(r));
  if (errors.length) return { ok: false, errors };
  // Chuẩn hóa các trường tùy chọn
  const plugin: LabPluginDef = { ...PLUGIN_DEFAULTS, ...(r as unknown as LabPluginDef) };
  if (!plugin.shortTitle) plugin.shortTitle = plugin.title;
  return { ok: true, plugin };
}
