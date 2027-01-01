/**
 * store/useAssignmentStore.ts — Bài được giao mà học sinh mở bằng link, giữ trong phiên của tab (tải lại không mất).
 * Đầu vào: mã trong phần # của link. Đầu ra: bài đang chờ, link có hỏng không, đã tự mở bài chưa.
 */
import { create } from 'zustand';
import { decodeAssignment, encodeAssignment, type Assignment } from '../utils/assignment';

const KEY = 'atomix_assignment';

interface AssignmentState {
  pending: Assignment | null;
  broken: boolean;
  /** Đã đưa em vào bài một lần (tải lại trang không tự chuyển bài nữa) */
  opened: boolean;
  receive(code: string): void;
  markOpened(): void;
  /** Có học sinh vừa đăng nhập: người này chưa được đưa tới bài, dù người trước trên cùng tab đã mở */
  signedIn(): void;
  dismiss(): void;
}

function save(pending: Assignment | null, opened: boolean): void {
  try {
    if (pending) sessionStorage.setItem(KEY, JSON.stringify({ code: encodeAssignment(pending), opened }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* trình duyệt chặn bộ nhớ: chỉ mất khi tải lại trang */
  }
}

function load(): { pending: Assignment | null; opened: boolean } {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { code?: unknown; opened?: unknown } | null;
    const pending = typeof raw?.code === 'string' ? decodeAssignment(raw.code) : null;
    return { pending, opened: !!pending && raw?.opened === true };
  } catch {
    return { pending: null, opened: false };
  }
}

export const useAssignmentStore = create<AssignmentState>((set, get) => ({
  ...load(),
  broken: false,
  receive(code) {
    const pending = decodeAssignment(code);
    save(pending, false);
    set({ pending, broken: !pending, opened: false });
  },
  markOpened() {
    save(get().pending, true);
    set({ opened: true });
  },
  signedIn() {
    save(get().pending, false);
    set({ opened: false });
  },
  dismiss() {
    save(null, false);
    set({ pending: null, broken: false, opened: false });
  }
}));

export type AssignmentStep = 'none' | 'unknown' | 'login' | 'mismatch' | 'info' | 'open';

/** classCode = lớp của học sinh đang đăng nhập (null = chưa đăng nhập); known = máy này có bài đó */
export function assignmentStep(s: { pending: Assignment | null; classCode: string | null; known: boolean; opened: boolean }): AssignmentStep {
  if (!s.pending) return 'none';
  if (!s.known) return 'unknown';
  if (s.classCode === null) return 'login';
  if (s.classCode !== s.pending.classCode) return 'mismatch';
  return s.opened ? 'info' : 'open';
}
