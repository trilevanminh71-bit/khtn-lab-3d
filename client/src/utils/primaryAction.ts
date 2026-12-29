/**
 * utils/primaryAction.ts — NÚT CHÍNH "biết việc": từ trạng thái bài đang làm suy ra một việc duy nhất nên làm tiếp.
 * Đầu vào : bài, các bước đã làm, số liệu, thông số đang chọn, lần đo đang chờ, sự cố đang hiện.
 * Đầu ra  : loại hành động + chữ trên nút; `param` = thông số cần đổi (kind 'adjust'), `help` = câu chỉ cách làm.
 * Ý nghĩa : bấm đúng theo nút thì luôn tiến thêm, không ghi trùng vô ích và không lặp một lần đo đã biết là hỏng.
 *           Nút không tự chọn giá trị thay học sinh và không dùng thông số ẩn để gợi ý.
 */
import { getSolver } from '../engines/solverRegistry';
import type { LabPluginDef, SolveContext, TrialRecord } from '../types/lab';
import { labelInSentence } from './submitCheck';
import { fixedMismatch, matchShowIf, rejectionMessage, repeatedVary, trialNeed, validTrials } from './trialTable';

export type PrimaryKind = 'report' | 'session' | 'waiting' | 'commit' | 'remeasure' | 'measure' | 'step' | 'result' | 'adjust';

export interface PrimaryAction {
  kind: PrimaryKind;
  label: string;
  param?: string;
  help?: string;
}

export interface PrimaryInput {
  plugin: LabPluginDef;
  trials: TrialRecord[];
  params: Record<string, number>;
  completedSteps: string[];
  activeIncidents: string[];
  pendingTrial: TrialRecord | null;
  pendingReady: boolean;
  paused: boolean;
  submitted: boolean;
  hasSession: boolean;
  ctx: SolveContext;
}

/** Số liệu hợp lệ đang có đã đủ loại để tính kết quả chưa; chưa có lần nào / công thức lỗi → coi như không cần can thiệp */
function computable(i: PrimaryInput, valid: TrialRecord[]): boolean {
  if (!valid.length) return true;
  try {
    const solver = getSolver(i.plugin.solverId);
    return !solver.missingData?.(valid) && Number.isFinite(solver.estimateFromTrials(valid, i.ctx));
  } catch {
    return true;
  }
}

/** Thông số học sinh đổi được lúc này (đang hiện và bước hiện tại không khóa) */
function editable(i: PrimaryInput, key: string): { label: string; option?: string } | null {
  const def = i.plugin.params.find((p) => p.key === key);
  const step = i.plugin.steps.find((s) => !i.completedSteps.includes(s.id));
  if (!def || step?.lockParams?.includes(key) || !matchShowIf(def.showIf, i.params)) return null;
  return { label: def.label };
}

/** Đo với thông số đang chọn có ích không; không → việc phải chỉnh trước. null = cứ đo */
function beforeMeasure(i: PrimaryInput): PrimaryAction | null {
  const { plugin, trials, params } = i;
  // Sự cố nguy hiểm đã báo mà thông số vẫn gây ra → đo nữa chỉ lặp lại đúng cảnh báo đó
  const danger = i.activeIncidents.filter((id) => plugin.incidents.find((d) => d.id === id)?.severity === 'danger');
  if (danger.length) {
    let still = false;
    try {
      still = getSolver(plugin.solverId).incidents(i.ctx).some((id) => danger.includes(id));
    } catch {
      still = false;
    }
    if (still) return { kind: 'adjust', label: 'Chỉnh lại thông số rồi đo', help: 'Đọc hộp cảnh báo rồi chỉnh thông số cho đúng.' };
  }
  const fixed = fixedMismatch(plugin, trials, params);
  const fixedDef = fixed && editable(i, fixed.key);
  if (fixed && fixedDef) {
    return {
      kind: 'adjust',
      label: `Chỉnh ${labelInSentence(fixedDef.label)} như lần ${fixed.refIndex}`,
      param: fixed.key,
      help: 'Các lần đo phải giữ thông số này giống nhau thì mới được tính.'
    };
  }
  const repeated = repeatedVary(plugin, trials, params);
  const repeatedDef = repeated && editable(i, repeated.key);
  if (repeated && repeatedDef) {
    return {
      kind: 'adjust',
      label: `Đổi ${labelInSentence(repeatedDef.label)} rồi đo`,
      param: repeated.key,
      // Quy tắc theo nhóm (cùng một enzyme…) cần nói đủ câu, không chỉ con số
      help: repeated.grouped ? trialNeed(plugin, trials).varyMessage ?? undefined : `Giá trị này đã có trong bảng. Cần thêm ${repeated.missing} giá trị khác nhau.`
    };
  }
  const valid = validTrials(plugin, trials);
  if (computable(i, valid)) return null;
  const gap = getSolver(plugin.solverId).dataGap?.(valid, params);
  const gapDef = gap && editable(i, gap.key);
  if (!gap || !gapDef) return null;
  const option = plugin.params.find((p) => p.key === gap.key)?.options?.find((o) => o.value === gap.value)?.label;
  return option
    ? { kind: 'adjust', label: `Chọn lại ${labelInSentence(gapDef.label)} rồi đo`, param: gap.key, help: `Chọn “${option}” thì mới tính được kết quả.` }
    : { kind: 'adjust', label: `Đổi ${labelInSentence(gapDef.label)} rồi đo`, param: gap.key, help: 'Đo thêm ở một giá trị khác thì mới tính được kết quả.' };
}

/** Lần đo đang chờ đã bị từ chối */
function rejected(i: PrimaryInput, pending: TrialRecord): PrimaryAction {
  // Đã đổi thông số → đo lại là có nghĩa; chưa đổi thì đo nữa cũng bị từ chối y như vậy
  const changed = i.plugin.params.some((p) => pending.params[p.key] !== i.params[p.key]);
  if (changed) return beforeMeasure(i) ?? { kind: 'remeasure', label: 'Đo lại' };
  let key: string | null = null;
  try {
    key = getSolver(i.plugin.solverId).retryParam?.(pending, { ...i.ctx, params: pending.params }) ?? null;
  } catch {
    key = null;
  }
  const def = key ? editable(i, key) : null;
  return key && def ? { kind: 'adjust', label: `Chỉnh ${labelInSentence(def.label)} rồi đo`, param: key } : { kind: 'adjust', label: 'Chỉnh lại thông số rồi đo' };
}

export function primaryAction(i: PrimaryInput): PrimaryAction {
  const { plugin, trials, pendingTrial } = i;
  if (i.submitted) return { kind: 'report', label: 'Xem phiếu báo cáo' };
  if (!i.hasSession) return { kind: 'session', label: 'Nhập tên và lớp để bắt đầu' };
  if (pendingTrial) {
    if (!i.pendingReady) return { kind: 'waiting', label: i.paused ? 'Đang tạm dừng…' : 'Đang đo…' };
    return rejectionMessage(plugin, pendingTrial, i.ctx) ? rejected(i, pendingTrial) : { kind: 'commit', label: 'Ghi vào bảng' };
  }
  const step = plugin.steps.find((s) => !i.completedSteps.includes(s.id));
  const measureLabel = step?.trigger === 'ball' ? 'Thả bi' : 'Đo';
  if (step?.action === 'measure') return beforeMeasure(i) ?? { kind: 'measure', label: measureLabel };
  if (!step || step.action === 'record') {
    const { more } = trialNeed(plugin, trials);
    // Hết việc trên bàn mà số liệu còn thiếu (đã xóa bớt / đánh dấu đo lỗi) → vẫn phải đo tiếp
    if (more > 0) return beforeMeasure(i) ?? { kind: 'measure', label: `${measureLabel} tiếp (còn ${more} lần)` };
    if (getSolver(plugin.solverId).dataGap && !computable(i, validTrials(plugin, trials))) return beforeMeasure(i) ?? { kind: 'measure', label: 'Đo thêm lần nữa' };
    return step ? { kind: 'step', label: 'Đủ số lần đo – sang bước sau' } : { kind: 'result', label: 'Ghi kết quả của em' };
  }
  return { kind: 'step', label: step.action === 'adjust' ? 'Chỉnh xong – sang bước sau' : 'Làm bước này' };
}
