/**
 * services/appServices.ts — Dịch vụ dùng chung giữa các component (tránh import vòng với App.tsx).
 *  - reloadPlugins: nạp lại danh mục bài sau khi CMS / Wizard / Remote lưu bài.
 *  - currentApiUrl: URL backend hiện hành (Cài đặt hoặc tự dò máy chủ LAN).
 *  - apiFetch: fetch có thời gian chờ, trả JSON.
 *  - readAdminToken / saveAdminToken: mã quản trị máy chủ (chỉ giữ trong phiên của tab).
 *  - pushBackupToServer: gửi sao lưu bài nộp lên máy chủ (kèm mã quản trị nếu có).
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

const ADMIN_TOKEN_KEY = 'khtn-admin-token';

export function readAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveAdminToken(token: string): void {
  try {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } catch {
    /* trình duyệt chặn bộ nhớ phiên → vẫn dùng mã cho lần này */
  }
}

/** Gửi sao lưu (POST /api/backup). Lỗi chứa "401" nghĩa là máy chủ cần mã quản trị. */
export function pushBackupToServer(submissions: unknown[], token: string): Promise<{ stored: number }> {
  const headers: Record<string, string> = token ? { 'X-Admin-Token': token } : {};
  return apiFetch<{ stored: number }>('/api/backup', { method: 'POST', headers, body: JSON.stringify({ submissions }) }, 15000);
}

/** Định dạng số kiểu Việt Nam (dấu phẩy thập phân) */
export function fmtVi(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return '—';
  return x.toLocaleString('vi-VN', { maximumFractionDigits: digits });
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
  let t = s.trim().replace(/\s/g, '');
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
