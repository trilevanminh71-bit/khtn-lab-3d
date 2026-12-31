/**
 * utils/submitCheck.ts — Kiểm tra bài trước khi cho nộp (chống nộp bài rỗng / bất thường).
 * Đầu vào: bài học, các lần đo, kết quả & kết luận học sinh nhập, thời điểm bắt đầu, câu trả lời Pre-Quiz.
 * Đầu ra: blockers (lí do KHÓA nút Nộp bài) và warnings (cảnh báo, vẫn cho nộp).
 * Ý nghĩa: không cho nộp khi chưa đủ lần đo hợp lệ, thiếu kết quả/kết luận, hoặc kết quả lệch bất thường so với chính số liệu đo.
 */
import type { LabPluginDef, SolveContext, TrialRecord } from '../types/lab';
import { parseViNumber } from '../services/appServices';
import { getSolver } from '../engines/solverRegistry';
import { computeResult, trialNeed, validTrials } from './trialTable';

/** Thời gian làm bài tối thiểu hợp lí (giây) — ngắn hơn thì cảnh báo */
export const MIN_REASONABLE_SEC = 180;
/** Kết quả nhập lệch quá mức này so với giá trị tính từ chính số liệu đo → coi là bất thường */
export const MAX_DATA_DEVIATION_PERCENT = 50;

/** Sai lệch tối đa để coi là "đúng độ lớn" khi đoán kiểu sai (ngược dấu, nhầm đơn vị) */
const SAME_SIZE = 0.1;
/** Nhầm đơn vị hay gặp: cm ↔ m (100), J ↔ kJ, mA ↔ A (1000), mm ↔ cm (10) */
const UNIT_SLIPS = [10, 100, 1000, 0.1, 0.01, 0.001];

/** Kết luận tối thiểu (kí tự) để được nộp */
export const MIN_CONCLUSION_CHARS = 15;

export interface SubmitCheck {
  blockers: string[];
  warnings: string[];
  validCount: number;
}

/**
 * Đưa nhãn đại lượng vào giữa câu ("Chưa nhập …"): chỉ hạ chữ cái ĐẦU, và giữ nguyên khi nhãn mở đầu bằng
 * công thức / kí hiệu hóa học hoặc chữ viết tắt in hoa (Fe²⁺, FeSO₄, KMnO₄, pH, R, U, ADN…) để không biến "Fe²⁺" thành "fe²⁺".
 */
export function labelInSentence(label: string): string {
  const first = label.split(/[\s(,:–—-]/)[0] ?? '';
  // Một chữ cái đứng riêng (R, U, I, v…) hoặc có chữ số / chỉ số / chữ hoa thứ hai → kí hiệu, công thức, viết tắt
  const symbolic = first.length === 1 || /[0-9₀-₉⁰-⁹⁺⁻]/.test(first) || /^.\S*[A-ZĐ]/u.test(first);
  if (!first || symbolic) return label;
  return label.charAt(0).toLocaleLowerCase('vi-VN') + label.slice(1);
}

/**
 * Số em nhập đã lệch quá xa số liệu đo → nói rõ kiểu sai nếu nhận ra được.
 * Đầu vào: số em nhập, giá trị tính từ chính số liệu đo (khác 0), khai báo đại lượng. Chỉ đổi lời báo,
 * không đổi việc khóa nộp; không in giá trị tính được.
 */
function farOffMessage(value: number, est: number, result: LabPluginDef['result']): string {
  const ratio = value / est;
  if (Math.abs(-ratio - 1) <= SAME_SIZE) {
    return result.key === 'dH'
      ? 'Em xem lại dấu: kết quả đang ngược dấu với số liệu em đã đo. Tỏa nhiệt thì ΔrH âm, thu nhiệt thì ΔrH dương.'
      : 'Em xem lại dấu: kết quả đang ngược dấu với số liệu em đã đo.';
  }
  if (result.unit && UNIT_SLIPS.some((k) => Math.abs(ratio / k - 1) <= SAME_SIZE)) return `Em kiểm tra lại đơn vị: ô này tính bằng ${result.unit}, nhớ đổi đơn vị trước khi gõ.`;
  return 'Kết quả em nhập lệch quá xa so với số liệu em đã đo — kiểm tra lại phép tính và đơn vị.';
}

/** Bộ giải cho biết còn thiếu loại phép đo nào; bộ giải không tồn tại (gói bài lỗi) → null */
function missingData(plugin: LabPluginDef, valid: TrialRecord[]): string | null {
  try {
    return getSolver(plugin.solverId).missingData?.(valid) ?? null;
  } catch {
    return null;
  }
}

export function checkSubmission(input: {
  plugin: LabPluginDef;
  trials: TrialRecord[];
  studentValue: string;
  conclusion: string;
  startedAt: number;
  preAnswers: number[];
  ctx: SolveContext;
  /** Đang ở chế độ Tự do thí nghiệm */
  sandbox?: boolean;
}): SubmitCheck {
  const { plugin, trials } = input;
  const valid = validTrials(plugin, trials);
  const blockers: string[] = [];
  const warnings: string[] = [];
  if (input.sandbox) blockers.push('Đang ở chế độ Tự do thí nghiệm — bấm "Quay lại bài" trước khi nộp.');
  if (valid.length < plugin.minTrials) blockers.push(`Cần ít nhất ${plugin.minTrials} lần đo hợp lệ (đang có ${valid.length}).`);
  const { varyMessage } = trialNeed(plugin, trials);
  if (varyMessage) blockers.push(varyMessage);
  const missing = missingData(plugin, valid);
  if (missing) blockers.push(missing);
  const value = parseViNumber(input.studentValue);
  if (!Number.isFinite(value))
    blockers.push(input.studentValue.trim() ? 'Chưa đọc được số ở ô kết quả — chỉ gõ số, không gõ đơn vị.' : `Chưa nhập ${labelInSentence(plugin.result.label)}.`);
  if (input.conclusion.trim().length < MIN_CONCLUSION_CHARS) blockers.push('Chưa viết kết luận (ít nhất một câu).');
  if (valid.length > 0 && Number.isFinite(value)) {
    const est = computeResult(plugin, trials, input.ctx).estimate;
    if (!Number.isFinite(est)) {
      if (!missing) blockers.push('Số liệu đo chưa đủ để tính kết quả — kiểm tra lại các lần đo.');
    } else if (est !== 0 && (Math.abs(value - est) / Math.abs(est)) * 100 > MAX_DATA_DEVIATION_PERCENT)
      blockers.push(farOffMessage(value, est, plugin.result));
  }
  const sec = (Date.now() - input.startedAt) / 1000;
  if (sec < MIN_REASONABLE_SEC) warnings.push(`Em mới làm ${Math.max(1, Math.round(sec / 60))} phút — thời gian ngắn bất thường, giáo viên sẽ thấy điều này.`);
  if (plugin.preQuiz.length > 0 && input.preAnswers.every((a) => a < 0)) warnings.push('Em đã bỏ qua câu hỏi trước thí nghiệm — phần "tiến bộ" sẽ ghi là chưa làm.');
  return { blockers, warnings, validCount: valid.length };
}
