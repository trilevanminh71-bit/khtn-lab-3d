/**
 * services/appServices.ts — Dịch vụ dùng chung giữa các component (tránh import vòng với App.tsx).
 *  - reloadPlugins: nạp lại danh mục bài sau khi CMS / Wizard / Remote lưu bài.
 *  - currentApiUrl: URL backend hiện hành (Cài đặt hoặc tự dò máy chủ LAN).
 *  - apiFetch: fetch có thời gian chờ, trả JSON.
 */
import { useLabStore } from '../store/useLabStore';
import { listCustomPlugins } from '../offline/db';
import { mergePlugins } from '../plugins/pluginRegistry';
import { resolveDefaultApiUrl } from '../config/appConfig';

export async function reloadPlugins(): Promise<void> {
  try {
    const custom = await listCustomPlugins();
    useLabStore.getState().setPlugins(mergePlugins(custom));
  } catch {
    /* IndexedDB không khả dụng → giữ bài mặc định */
  }
}

export function currentApiUrl(): string {
  return (useLabStore.getState().settings.apiUrl || resolveDefaultApiUrl()).replace(/\/$/, '');
}

/** Gọi API với thời gian chờ (mặc định 8 giây). Ném lỗi tiếng Việt khi thất bại. */
export async function apiFetch<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${currentApiUrl()}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`Máy chủ trả lỗi ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('Hết thời gian chờ máy chủ.');
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    clearTimeout(timer);
  }
}

/** Định dạng số kiểu Việt Nam (dấu phẩy thập phân) */
export function fmtVi(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  return x.toLocaleString('vi-VN', { maximumFractionDigits: digits });
}

/** Bộ giải có đáp số có thể âm (ΔrH tỏa nhiệt; bài tự tạo do giáo viên đặt công thức) */
const SIGNED_RESULT = ['enthalpy-multi', 'enthalpy-zn-cuso4', 'custom-formula'];
/** Bộ giải có cột số đo có thể âm (ΔT, ΔV, chiều chuyển động, số oxi hóa) — dùng cho ô "Thêm hàng" */
const SIGNED_ROW = [...SIGNED_RESULT, 'membrane-transport', 'redox-balance', 'momentum-collision'];

/** Loại bàn phím ảo cho ô nhập số: bàn phím "decimal" trên iPhone không có dấu trừ → nơi cần số âm dùng "text" */
export function numberInputMode(solverId: string, field: 'result' | 'row'): 'decimal' | 'text' {
  return (field === 'result' ? SIGNED_RESULT : SIGNED_ROW).includes(solverId) ? 'text' : 'decimal';
}

/**
 * Đọc số người dùng nhập (chấp nhận dấu phẩy hoặc chấm thập phân).
 *  - Có cả "." và "," → dấu xuất hiện SAU CÙNG là dấu thập phân, dấu còn lại là phân cách hàng nghìn:
 *    "1.234,5" (kiểu Việt) = 1234,5; "1,234.5" (kiểu Anh) = 1234.5.
 *  - Chỉ có "," → dấu phẩy thập phân ("9,81"); nhiều dấu phẩy ("1,234,567") → phân cách hàng nghìn.
 *  - Chỉ có "." → dấu chấm thập phân ("9.81"); nhiều dấu chấm ("1.234.567") → phân cách hàng nghìn.
 * Chuỗi không phải số → NaN.
 */
export function parseViNumber(s: string): number {
  // Dấu trừ kiểu in ấn "−" / "–" (chép từ đề, bàn phím điện thoại) là dấu âm
  let t = s.trim().replace(/\s/g, '').replace(/^[−–]/, '-');
  if (!t) return Number.NaN;
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    t = t.split(thousands).join('');
    // Sau khi bỏ phân cách hàng nghìn, chỉ còn đúng một dấu thập phân mới hợp lệ
    if (t.split(decimal).length !== 2) return Number.NaN;
    t = t.replace(decimal, '.');
  } else if (lastComma >= 0) {
    t = t.split(',').length > 2 ? t.split(',').join('') : t.replace(',', '.');
  } else if (lastDot >= 0 && t.split('.').length > 2) {
    t = t.split('.').join('');
  }
  return Number(t);
}
