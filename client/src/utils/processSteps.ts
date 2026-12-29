/**
 * utils/processSteps.ts — QUY TRÌNH THỰC HÀNH 5 BƯỚC của mỗi bài (hàm thuần, test được).
 * Đầu vào : tình trạng bài đang làm (đã nộp bài kiểm tra đầu giờ chưa, bảo hộ, các bước mô phỏng, kết quả, bài kiểm tra cuối giờ)
 *           và các bước học sinh đã chủ động bỏ qua.
 * Đầu ra  : trạng thái từng bước (xong / bỏ qua / đang làm / chưa tới) và bước hiện tại — làm theo thứ tự 1 → 5,
 *           bước nào cũng bỏ qua được; bước đã bỏ qua vẫn quay lại làm được.
 * Ý nghĩa : 1) bài kiểm tra đầu giờ kiểm tra kiến thức đầu vào → 2) PPE Gate kiểm tra trang bị bảo hộ → 3) Thực hành mô phỏng 3D
 *           → 4) Xử lí số liệu và tính sai số → 5) bài kiểm tra cuối giờ và xuất báo cáo PDF A4.
 * Lưu trữ: trạng thái bỏ qua / hoàn thành của từng bước được lưu riêng theo tài khoản + bài + lượt làm (startedAt)
 *          trong localStorage, để tải lại trang vẫn giữ và Phiếu báo cáo A4 ghi trung thực.
 */

import type { LabPluginDef, PpeState } from '../types/lab';
import { parseViNumber } from './viNumber';

export type ProcessStepId = 'pretest' | 'ppe' | 'simulate' | 'data' | 'report';
export type ProcessState = 'done' | 'skipped' | 'current' | 'todo';

export interface ProcessStepDef {
  id: ProcessStepId;
  short: string;
  title: string;
}

export const PROCESS_STEPS: ProcessStepDef[] = [
  { id: 'pretest', short: 'Đầu giờ', title: 'Kiểm tra đầu giờ' },
  { id: 'ppe', short: 'Bảo hộ', title: 'Kiểm tra đồ bảo hộ' },
  { id: 'simulate', short: 'Mô phỏng', title: 'Thực hành mô phỏng 3D' },
  { id: 'data', short: 'Số liệu', title: 'Xử lí số liệu và tính sai số' },
  { id: 'report', short: 'Báo cáo', title: 'Kiểm tra cuối giờ và in phiếu báo cáo' }
];

export interface ProcessInput {
  /** Bài có câu hỏi trước thí nghiệm không */
  hasPreQuiz: boolean;
  preSubmitted: boolean;
  /** Đã trả lời ít nhất một câu bài kiểm tra đầu giờ (nộp mà không trả lời câu nào = bỏ qua) */
  preAnswered: boolean;
  /** Số món bảo hộ bài yêu cầu còn thiếu */
  missingPpe: number;
  /** Đã làm xong hết các bước mô phỏng */
  simDone: boolean;
  /** Đã ghi kết quả tính được (phải là một con số, cùng điều kiện với nút Nộp bài) */
  hasResult: boolean;
  submitted: boolean;
  hasPostQuiz: boolean;
  postSubmitted: boolean;
  /** Bước học sinh bấm "Bỏ qua" */
  skipped: ProcessStepId[];
  /** Bước học sinh tự xác nhận xong (nút "Hoàn thành đo & sang Bước 4", "Tiếp tục sang Bước 5") */
  marked?: ProcessStepId[];
}

/** Trạng thái thật của từng bước (chưa xét thứ tự) */
function finished(id: ProcessStepId, p: ProcessInput): 'done' | 'skipped' | null {
  switch (id) {
    case 'pretest':
      if (!p.hasPreQuiz) return 'done';
      if (p.preSubmitted) return p.preAnswered ? 'done' : 'skipped';
      break;
    case 'ppe':
      // Đã bỏ qua PPE Gate rồi mới đeo (sau khi đã đo) vẫn ghi là bỏ qua — trung thực với phiếu báo cáo
      if (p.skipped.includes('ppe')) return 'skipped';
      if (p.missingPpe === 0) return 'done';
      break;
    case 'simulate':
      if (p.simDone || p.marked?.includes('simulate')) return 'done';
      break;
    case 'data':
      if (p.hasResult || p.submitted || p.marked?.includes('data')) return 'done';
      break;
    case 'report':
      if (p.submitted && (!p.hasPostQuiz || p.postSubmitted)) return 'done';
      break;
    default:
  }
  return p.skipped.includes(id) ? 'skipped' : null;
}

/** Trạng thái 5 bước: bước đầu tiên chưa xong (và chưa bỏ qua) là bước hiện tại */
export function processStatus(p: ProcessInput): { states: ProcessState[]; current: number } {
  let current = -1;
  const states = PROCESS_STEPS.map((s, i): ProcessState => {
    const f = finished(s.id, p);
    if (f) return f;
    if (current < 0) {
      current = i;
      return 'current';
    }
    return 'todo';
  });
  return { states, current };
}

/** Trạng thái bài đang làm (một phần của kho useLabStore) cần cho quy trình */
export interface ProcessSource {
  plugin: Pick<LabPluginDef, 'preQuiz' | 'postQuiz' | 'ppeRequired' | 'steps'>;
  ppe: PpeState;
  preSubmitted: boolean;
  preAnswers: number[];
  postSubmitted: boolean;
  studentValue: string;
  submitted: boolean;
  completedSteps: string[];
  processSkipped: ProcessStepId[];
  processMarked: ProcessStepId[];
}

/** Gom đầu vào quy trình từ trạng thái bài đang làm (dùng chung cho thanh 5 bước và Phiếu báo cáo) */
export function processInputOf(s: ProcessSource): ProcessInput {
  return {
    hasPreQuiz: s.plugin.preQuiz.length > 0,
    preSubmitted: s.preSubmitted,
    preAnswered: s.preAnswers.some((a) => a >= 0),
    missingPpe: s.plugin.ppeRequired.filter((k) => !s.ppe[k]).length,
    simDone: s.plugin.steps.every((st) => s.completedSteps.includes(st.id)),
    hasResult: Number.isFinite(parseViNumber(s.studentValue)),
    submitted: s.submitted,
    hasPostQuiz: s.plugin.postQuiz.length > 0,
    postSubmitted: s.postSubmitted,
    skipped: s.processSkipped,
    marked: s.processMarked
  };
}

/* --------------------------- Lưu theo tài khoản + bài --------------------------- */

export interface ProcessRecord {
  /** Lượt làm bài (thời điểm bắt đầu) — làm lại bài thì trạng thái cũ không còn áp dụng */
  startedAt: number;
  skipped: ProcessStepId[];
  marked: ProcessStepId[];
}

/** Kho lưu tối thiểu (localStorage hoặc bản giả trong kiểm thử) */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STEP_IDS = new Set<string>(PROCESS_STEPS.map((s) => s.id));
const asSteps = (x: unknown): ProcessStepId[] => (Array.isArray(x) ? (x.filter((v) => typeof v === 'string' && STEP_IDS.has(v)) as ProcessStepId[]) : []);

/** Khóa lưu: atomix_process:<mã tài khoản>:<mã bài> */
export function processKey(accountId: string, lessonId: string): string {
  return `atomix_process:${accountId || 'khach'}:${lessonId}`;
}

/** Đọc lượt làm gần nhất của tài khoản ở bài này (mở lại bài / tải lại trang); không có → null */
export function loadLatestProcess(store: KeyValueStore | null, accountId: string, lessonId: string): ProcessRecord | null {
  if (!store) return null;
  try {
    const raw = store.getItem(processKey(accountId, lessonId));
    if (!raw) return null;
    const d = JSON.parse(raw) as { startedAt?: unknown };
    return typeof d.startedAt === 'number' ? loadProcess(store, accountId, lessonId, d.startedAt) : null;
  } catch {
    return null;
  }
}

/** Đọc trạng thái quy trình của đúng lượt làm bài; khác lượt / hỏng dữ liệu → trạng thái trống */
export function loadProcess(store: KeyValueStore | null, accountId: string, lessonId: string, startedAt: number): ProcessRecord {
  const empty: ProcessRecord = { startedAt, skipped: [], marked: [] };
  if (!store) return empty;
  try {
    const raw = store.getItem(processKey(accountId, lessonId));
    if (!raw) return empty;
    const d = JSON.parse(raw) as { startedAt?: unknown; skipped?: unknown; marked?: unknown };
    if (d.startedAt !== startedAt) return empty;
    return { startedAt, skipped: asSteps(d.skipped), marked: asSteps(d.marked) };
  } catch {
    return empty;
  }
}

export function saveProcess(store: KeyValueStore | null, accountId: string, lessonId: string, rec: ProcessRecord): void {
  if (!store) return;
  try {
    store.setItem(processKey(accountId, lessonId), JSON.stringify(rec));
  } catch {
    /* hết dung lượng / chế độ ẩn danh: trạng thái vẫn giữ trong phiên */
  }
}

/** Dòng trạng thái từng bước in trên Phiếu báo cáo A4 (ví dụ "Kiểm tra đầu giờ: 2/3" hoặc "Kiểm tra đầu giờ: Đã bỏ qua") */
export function processReportLines(
  p: ProcessInput,
  scores: { pre: { score: number; max: number }; post: { score: number; max: number }; postSkipped: boolean; validTrials: number }
): { label: string; value: string; skipped: boolean }[] {
  const { states } = processStatus(p);
  const label = (i: number): string => `Bước ${i + 1} · ${PROCESS_STEPS[i].short}`;
  const st = (i: number): string => (states[i] === 'done' ? 'Hoàn thành' : states[i] === 'skipped' ? 'Đã bỏ qua' : 'Chưa làm');
  return PROCESS_STEPS.map((s, i) => {
    let value = st(i);
    if (s.id === 'pretest' && p.hasPreQuiz && states[i] === 'done') value = `${scores.pre.score}/${scores.pre.max}`;
    if (s.id === 'ppe' && states[i] === 'skipped') value = 'Đã bỏ qua (trừ điểm an toàn)';
    if (s.id === 'simulate') value += ` — ${scores.validTrials} lần đo hợp lệ`;
    if (s.id === 'report' && p.hasPostQuiz) value = scores.postSkipped ? 'Kiểm tra cuối giờ: Đã bỏ qua' : p.postSubmitted ? `Kiểm tra cuối giờ: ${scores.post.score}/${scores.post.max}` : `Kiểm tra cuối giờ: ${st(i)}`;
    return { label: label(i), value, skipped: states[i] === 'skipped' || value.includes('Đã bỏ qua') };
  });
}
