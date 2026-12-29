/**
 * utils/dataGap.ts — Hàm chung cho `LabSolver.dataGap`.
 * Đầu vào: các lần đo hợp lệ, thông số đang chọn và đại lượng cần thay đổi. Đầu ra: khóa thông số cần đổi, hoặc null.
 * Ý nghĩa: đại lượng đang chọn đã có trong bảng thì đo lại không cho thêm điểm mới trên đồ thị.
 */
import type { TrialRecord } from '../types/lab';

export function needNewValue(trials: TrialRecord[], params: Record<string, number>, key: string): { key: string } | null {
  return trials.some((t) => Number(t.params[key]).toFixed(6) === Number(params[key]).toFixed(6)) ? { key } : null;
}
