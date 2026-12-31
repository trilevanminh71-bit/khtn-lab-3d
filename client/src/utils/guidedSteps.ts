/**
 * utils/guidedSteps.ts — BỘ MÁY "Hướng dẫn từng bước" (hàm thuần, test được).
 * Đầu vào : danh sách bước nhỏ của bài (data/guidedSteps.ts) + trạng thái thật của bài đang làm (useLabStore).
 * Đầu ra  : trạng thái từng bước, bước hiện tại, thứ cần làm sáng, gợi ý 3 nấc, tiến độ lưu theo tài khoản.
 * Ý nghĩa : bước chỉ được đánh dấu xong khi học sinh THẬT SỰ làm (đeo bảo hộ, gắn dụng cụ, ghi số liệu…); không có nút
 *           "xong" giả. Bước thuộc giai đoạn đã bỏ qua / đã chốt trong quy trình 5 bước thì được lướt qua, nên hai thanh
 *           hướng dẫn luôn chỉ cùng một chỗ.
 * Lưu trữ : localStorage `atomix_guided:<tài khoản>:<bài>` — chế độ, bước thông số đã đạt, số gợi ý đã xem.
 */
import type { GuidedCondition, GuidedMode, GuidedStep, GuidedTarget, LabPluginDef, TrialRecord } from '../types/lab';
import { MIN_CONCLUSION_CHARS } from './submitCheck';
import { parseViNumber } from './viNumber';
import { processInputOf, processStatus, PROCESS_STEPS, type KeyValueStore, type ProcessSource } from './processSteps';
import { repeatedVary, validTrials } from './trialTable';

/** Trạng thái bài cần cho việc đánh giá điều kiện (một phần của useLabStore) */
export interface GuidedSource extends Omit<ProcessSource, 'plugin'> {
  plugin: LabPluginDef;
  params: Record<string, number>;
  trials: TrialRecord[];
  pendingTrial: TrialRecord | null;
  conclusion: string;
}

/** done = đã làm xong; passed = lướt qua (đã bỏ qua / đã chốt giai đoạn); current = cần làm ngay; todo = chưa tới */
export type GuidedStatus = 'done' | 'passed' | 'current' | 'todo';

export interface GuidedView {
  steps: GuidedStep[];
  states: GuidedStatus[];
  /** Vị trí bước hiện tại; −1 = đã đi hết */
  current: number;
}

const distinct = (trials: TrialRecord[], keys: string[]): number => new Set(trials.map((t) => keys.map((k) => t.params[k]).join('|'))).size;

/** Tiến độ đo của điều kiện 'trials': số lần đã có, số loại bố trí đã thử */
export function trialProgress(c: Extract<GuidedCondition, { kind: 'trials' }>, s: GuidedSource): { count: number; kinds: number; enough: boolean } {
  const where = c.where;
  const list = validTrials(s.plugin, s.trials).filter((t) => !where || t.params[where.key] === where.value);
  const kinds = c.vary ? distinct(list, c.vary.keys) : 0;
  return { count: list.length, kinds, enough: list.length >= c.min && (!c.vary || kinds >= c.vary.min) };
}

/** Điều kiện có đang đúng với trạng thái thật của bài không */
export function conditionMet(c: GuidedCondition, s: GuidedSource): boolean {
  switch (c.kind) {
    case 'phase':
      return processStatus(processInputOf(s)).states[PROCESS_STEPS.findIndex((x) => x.id === c.phase)] === 'done';
    case 'step':
      return s.completedSteps.includes(c.stepId);
    case 'param':
      return s.completedSteps.includes(c.byStep) || c.in.includes(s.params[c.key]);
    case 'trials':
      return trialProgress(c, s).enough && (!c.stepId || s.completedSteps.includes(c.stepId));
    case 'result':
      return Number.isFinite(parseViNumber(s.studentValue));
    case 'conclusion':
      return s.conclusion.trim().length >= MIN_CONCLUSION_CHARS;
    default:
      return false;
  }
}

/** Bước chưa làm nhưng được lướt qua vì giai đoạn của nó đã bỏ qua / đã chốt trong quy trình 5 bước */
function passed(step: GuidedStep, s: GuidedSource): boolean {
  if (s.submitted) return true;
  if (step.phase === 'ppe') {
    // Đã bỏ qua bảo hộ nhưng thao tác kế tiếp vẫn khóa vì thiếu bảo hộ → phải chỉ lại bước bảo hộ
    const missing = s.plugin.ppeRequired.some((k) => !s.ppe[k]);
    const next = s.plugin.steps.find((x) => !s.completedSteps.includes(x.id));
    return s.processSkipped.includes('ppe') && !(missing && next?.requiresPpe);
  }
  // Đã bắt tay vào thí nghiệm mà chưa làm bài đầu giờ: không giữ học sinh lại ở bước 1
  if (step.phase === 'pretest' && s.completedSteps.length > 0) return true;
  return s.processSkipped.includes(step.phase) || s.processMarked.includes(step.phase);
}

/** Trạng thái mọi bước. `stickyDone` = bước thông số đã đạt trước đó (đổi thông số tiếp không làm lùi bước) */
export function guidedView(steps: GuidedStep[], s: GuidedSource, stickyDone: string[] = []): GuidedView {
  let current = -1;
  const states = steps.map((step, i): GuidedStatus => {
    if (conditionMet(step.done, s) || (step.done.kind === 'param' && stickyDone.includes(step.id))) return 'done';
    if (passed(step, s)) return 'passed';
    if (current >= 0) return 'todo';
    current = i;
    return 'current';
  });
  return { steps, states, current };
}

/** Thứ cần làm sáng NGAY LÚC NÀY của bước (đang có số đo chờ ghi, hoặc đã đủ lần đo → nút chính của bảng điều khiển) */
export function activeTarget(step: GuidedStep, s: GuidedSource): GuidedTarget | null {
  if (step.phase === 'simulate') {
    if (s.pendingTrial) return 'ui:primary';
    if (step.done.kind === 'trials' && trialProgress(step.done, s).enough) return 'ui:primary';
    // Đo nữa sẽ trùng giá trị đã có: chỉ vào nút chính (nút đưa tới thanh trượt) thay vì dụng cụ đo
    if (step.done.kind === 'trials' && repeatedVary(s.plugin, s.trials, s.params)) return 'ui:primary';
    if (step.done.kind === 'phase') {
      const next = s.plugin.steps.find((x) => !s.completedSteps.includes(x.id));
      return next?.trigger ? `scene:${next.trigger}` : 'ui:primary';
    }
  }
  return step.targetId ?? null;
}

/* --------------------------------- Gợi ý 3 nấc --------------------------------- */

export const HINT_LEVELS = 3;

/** Các gợi ý đã mở (nấc 1 → level); màn hình cảm ứng thay nấc 3 bằng touchHint nếu có */
export function shownHints(step: GuidedStep, level: number, touch: boolean): string[] {
  const last = touch && step.touchHint ? step.touchHint : step.hintLevels[2];
  return [step.hintLevels[0], step.hintLevels[1], last].slice(0, Math.max(0, Math.min(HINT_LEVELS, level)));
}

/** Nhãn nút gợi ý: nấc SẼ mở khi bấm — "Gợi ý (1/3)" → "(2/3)" → "(3/3)" */
export function hintButtonLabel(level: number): string {
  return `Gợi ý (${Math.min(HINT_LEVELS, level + 1)}/${HINT_LEVELS})`;
}

/* --------------------------- Lưu theo tài khoản + bài --------------------------- */

/** Một lượt làm bài (nhận diện bằng startedAt như quy trình 5 bước) */
export interface GuidedRun {
  startedAt: number;
  /** Bước thông số đã đạt */
  done: string[];
  /** Số nấc gợi ý đã mở của từng bước */
  hints: Record<string, number>;
}

export interface GuidedRecord {
  mode: GuidedMode;
  runs: GuidedRun[];
}

/** Giữ vài lượt gần nhất: mở lại trang sinh lượt mới trước khi học sinh bấm "Làm tiếp" lượt cũ */
const MAX_RUNS = 3;

export function guidedKey(accountId: string, lessonId: string): string {
  return `atomix_guided:${accountId || 'khach'}:${lessonId}`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseRun(v: unknown): GuidedRun | null {
  if (!isObj(v) || typeof v.startedAt !== 'number') return null;
  const hints: Record<string, number> = {};
  if (isObj(v.hints)) for (const [k, n] of Object.entries(v.hints)) if (typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= HINT_LEVELS) hints[k] = n;
  return { startedAt: v.startedAt, done: Array.isArray(v.done) ? v.done.filter((x): x is string => typeof x === 'string') : [], hints };
}

/** Đọc bản ghi; chưa có / hỏng → lần đầu vào bài: bật Hướng dẫn */
export function loadGuided(store: KeyValueStore | null, accountId: string, lessonId: string): GuidedRecord {
  const first: GuidedRecord = { mode: 'guided', runs: [] };
  if (!store) return first;
  try {
    const raw: unknown = JSON.parse(store.getItem(guidedKey(accountId, lessonId)) ?? 'null');
    if (!isObj(raw)) return first;
    const runs = Array.isArray(raw.runs) ? raw.runs.map(parseRun).filter((r): r is GuidedRun => r !== null) : [];
    return { mode: raw.mode === 'self' ? 'self' : 'guided', runs };
  } catch {
    return first;
  }
}

export function saveGuided(store: KeyValueStore | null, accountId: string, lessonId: string, rec: GuidedRecord): void {
  try {
    store?.setItem(guidedKey(accountId, lessonId), JSON.stringify(rec));
  } catch {
    /* hết dung lượng / chế độ ẩn danh: trạng thái vẫn giữ trong phiên */
  }
}

/** Lượt làm ứng với startedAt; chưa có → lượt trống (chưa ghi vào kho) */
export function runOf(rec: GuidedRecord, startedAt: number): GuidedRun {
  return rec.runs.find((r) => r.startedAt === startedAt) ?? { startedAt, done: [], hints: {} };
}

/** Thay / thêm một lượt làm, chỉ giữ các lượt gần nhất */
export function withRun(rec: GuidedRecord, run: GuidedRun): GuidedRecord {
  return { ...rec, runs: [...rec.runs.filter((r) => r.startedAt !== run.startedAt), run].slice(-MAX_RUNS) };
}

/** Tổng số gợi ý đã mở trong lượt làm (in trên phiếu báo cáo) */
export function totalHints(run: GuidedRun): number {
  return Object.values(run.hints).reduce((a, b) => a + b, 0);
}

/** Dòng ghi trên Phiếu báo cáo A4 */
export function guidedReportLine(mode: GuidedMode, hints: number): string {
  return `${mode === 'guided' ? 'Hướng dẫn' : 'Tự thực hành'} · ${hints > 0 ? `đã dùng gợi ý ${hints} lần` : 'không dùng gợi ý'}`;
}
