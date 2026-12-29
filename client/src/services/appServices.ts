/**
 * services/appServices.ts — Dịch vụ dùng chung giữa các component (tránh import vòng với App.tsx).
 *  - reloadPlugins: nạp lại danh mục bài sau khi CMS / Wizard / Remote lưu bài.
 *  - currentApiUrl: URL backend hiện hành (Cài đặt hoặc tự dò máy chủ LAN).
 *  - apiFetch: fetch có thời gian chờ, trả JSON.
 *  - readAdminToken / saveAdminToken: mã quản trị máy chủ (chỉ giữ trong phiên của tab).
 *  - pushBackupToServer: gửi sao lưu bài nộp lên máy chủ (kèm mã quản trị nếu có).
 */
import { parseViNumber } from '../utils/viNumber';
import { useLabStore } from '../store/useLabStore';
import { db, listCustomPlugins } from '../offline/db';
import { mergePlugins } from '../plugins/pluginRegistry';
import { validatePluginDef } from '../plugins/pluginValidator';
import { SOLVER_IDS } from '../engines/solverRegistry';
import { resolveDefaultApiUrl } from '../config/appConfig';

export async function reloadPlugins(): Promise<void> {
  try {
    const custom = await listCustomPlugins();
    useLabStore.getState().setPlugins(mergePlugins(custom));
  } catch {
    /* IndexedDB không khả dụng → giữ bài mặc định */
  }
}

/** Bài tùy biến lưu trên máy nhưng sai cấu trúc nên không được nạp (vẫn giữ trong IndexedDB) — để báo cho giáo viên */
export async function brokenCustomPlugins(): Promise<Array<{ id: string; error: string }>> {
  const out: Array<{ id: string; error: string }> = [];
  for (const row of await db.customPlugins.toArray()) {
    const v = validatePluginDef(row.plugin, SOLVER_IDS);
    if (!v.ok) out.push({ id: row.id, error: v.errors[0] });
  }
  return out;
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
    if (!res.ok) {
      let detail: string | undefined;
      try {
        const body: unknown = await res.json();
        if (typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string') detail = body.detail;
      } catch {
        /* Phản hồi lỗi không phải JSON → vẫn báo mã HTTP */
      }
      throw new ApiError(res.status, detail);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('Hết thời gian chờ máy chủ.');
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    clearTimeout(timer);
  }
}

class ApiError extends Error {
  constructor(readonly status: number, readonly detail?: string) {
    super(`Máy chủ trả lỗi ${status}`);
    this.name = 'ApiError';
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

/** Kết quả máy chủ trả sau khi nhận sao lưu (máy chủ cũ chỉ trả "stored") */
export interface BackupResult {
  stored: number;
  duplicates?: number;
  rejected?: Array<{ uid: string; reasons: string[] }>;
}

export type BackupAuthFailure = 'server-unconfigured' | 'token-required' | 'token-invalid';

export class BackupAuthError extends Error {
  constructor(readonly reason: BackupAuthFailure) {
    super('Máy chủ yêu cầu mã quản trị.');
    this.name = 'BackupAuthError';
  }
}

/** Gửi sao lưu; phân biệt máy chủ chưa đặt mã với mã chưa nhập hoặc không đúng. */
export async function pushBackupToServer(submissions: unknown[], token: string): Promise<BackupResult> {
  const headers: Record<string, string> = token ? { 'X-Admin-Token': token } : {};
  try {
    return await apiFetch<BackupResult>('/api/backup', { method: 'POST', headers, body: JSON.stringify({ submissions }) }, 15000);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      if (e.detail?.includes('chưa đặt ADMIN_TOKEN')) throw new BackupAuthError('server-unconfigured');
      throw new BackupAuthError(token ? 'token-invalid' : 'token-required');
    }
    throw e;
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

export { parseViNumber };
