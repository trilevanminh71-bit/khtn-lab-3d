/**
 * utils/processSteps.ts — QUY TRÌNH THỰC HÀNH 5 BƯỚC của mỗi bài (hàm thuần, test được).
 * Đầu vào : tình trạng bài đang làm (đã nộp Pre-test chưa, bảo hộ, các bước mô phỏng, kết quả, Post-test)
 *           và các bước học sinh đã chủ động bỏ qua.
 * Đầu ra  : trạng thái từng bước (xong / bỏ qua / đang làm / chưa tới) và bước hiện tại — làm theo thứ tự 1 → 5,
 *           bước nào cũng bỏ qua được; bước đã bỏ qua vẫn quay lại làm được.
 * Ý nghĩa : 1) Pre-test kiểm tra kiến thức đầu vào → 2) PPE Gate kiểm tra trang bị bảo hộ → 3) Thực hành mô phỏng 3D
 *           → 4) Xử lí số liệu và tính sai số → 5) Post-test và xuất báo cáo PDF A4.
 */

export type ProcessStepId = 'pretest' | 'ppe' | 'simulate' | 'data' | 'report';
export type ProcessState = 'done' | 'skipped' | 'current' | 'todo';

export interface ProcessStepDef {
  id: ProcessStepId;
  short: string;
  title: string;
}

export const PROCESS_STEPS: ProcessStepDef[] = [
  { id: 'pretest', short: 'Pre-test', title: 'Pre-test – Kiểm tra kiến thức đầu vào' },
  { id: 'ppe', short: 'Bảo hộ', title: 'PPE Gate – Kiểm tra trang bị bảo hộ' },
  { id: 'simulate', short: 'Mô phỏng', title: 'Thực hành mô phỏng 3D' },
  { id: 'data', short: 'Số liệu', title: 'Xử lí số liệu và tính sai số' },
  { id: 'report', short: 'Báo cáo', title: 'Post-test và xuất báo cáo PDF A4' }
];

export interface ProcessInput {
  /** Bài có câu hỏi trước thí nghiệm không */
  hasPreQuiz: boolean;
  preSubmitted: boolean;
  /** Đã trả lời ít nhất một câu Pre-test (nộp mà không trả lời câu nào = bỏ qua) */
  preAnswered: boolean;
  /** Số món bảo hộ bài yêu cầu còn thiếu */
  missingPpe: number;
  /** Đã làm xong hết các bước mô phỏng */
  simDone: boolean;
  /** Đã ghi kết quả tính được */
  hasResult: boolean;
  submitted: boolean;
  hasPostQuiz: boolean;
  postSubmitted: boolean;
  /** Bước học sinh bấm "Bỏ qua" */
  skipped: ProcessStepId[];
}

/** Trạng thái thật của từng bước (chưa xét thứ tự) */
function finished(id: ProcessStepId, p: ProcessInput): 'done' | 'skipped' | null {
  switch (id) {
    case 'pretest':
      if (!p.hasPreQuiz) return 'done';
      if (p.preSubmitted) return p.preAnswered ? 'done' : 'skipped';
      break;
    case 'ppe':
      if (p.missingPpe === 0) return 'done';
      break;
    case 'simulate':
      if (p.simDone) return 'done';
      break;
    case 'data':
      if (p.hasResult || p.submitted) return 'done';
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
