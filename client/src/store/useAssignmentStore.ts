/**
 * store/useAssignmentStore.ts — Bài được giao mà học sinh mở bằng link, giữ trong phiên của tab (tải lại không mất).
 * Đầu vào: mã trong phần # của link. Đầu ra: bài đang chờ, link có hỏng không, đã tự mở bài chưa.
 * Máy dùng chung: chỉ tự mở bài cho người vừa đăng nhập hoặc vừa nhận đúng là tên mình; tên còn nhớ từ trước thì hỏi.
 */
import { create } from 'zustand';
import { decodeAssignment, encodeAssignment, type Assignment } from '../utils/assignment';

const KEY = 'atomix_assignment';

interface AssignmentState {
  pending: Assignment | null;
  broken: boolean;
  /** Đã đưa em vào bài một lần (tải lại trang không tự chuyển bài nữa) */
  opened: boolean;
  /** Tài khoản đã đăng nhập / nhận tên sau khi link tới (không nhớ qua lần tải lại) */
  confirmed: string | null;
  /** Em bấm đổi tài khoản trên thẻ: ô Họ tên ở sảnh để trống, không điền tên đang dùng */
  switching: boolean;
  switchAccount(): void;
  receive(code: string): void;
  markOpened(): void;
  /** Học sinh vừa đăng nhập hoặc bấm nhận đúng tên: đưa người này tới bài, dù người trước trên cùng tab đã mở */
  confirmAccount(account: string): void;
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
  confirmed: null,
  switching: false,
  switchAccount: () => set({ switching: true }),
  receive(code) {
    const pending = decodeAssignment(code);
    // Link hỏng mở sau một link tốt: chỉ báo, vẫn giữ bài đang chờ
    if (!pending && get().pending) {
      set({ broken: true });
      return;
    }
    save(pending, false);
    set({ pending, broken: !pending, opened: false, confirmed: null, switching: false });
  },
  markOpened() {
    save(get().pending, true);
    set({ opened: true });
  },
  confirmAccount(account) {
    save(get().pending, false);
    set({ opened: false, confirmed: account, switching: false });
  },
  dismiss() {
    save(null, false);
    set({ pending: null, broken: false, opened: false, confirmed: null, switching: false });
  }
}));

export type AssignmentStep = 'none' | 'unknown' | 'login' | 'mismatch' | 'confirm' | 'info' | 'open';

/** classCode = lớp của học sinh đang đăng nhập (null = chưa đăng nhập); known = máy này có bài đó; confirmed = người đang đăng nhập đã nhận tên */
export function assignmentStep(s: { pending: Assignment | null; classCode: string | null; known: boolean; opened: boolean; confirmed: boolean }): AssignmentStep {
  if (!s.pending) return 'none';
  if (!s.known) return 'unknown';
  if (s.classCode === null) return 'login';
  if (s.classCode !== s.pending.classCode) return 'mismatch';
  if (s.opened) return 'info';
  return s.confirmed ? 'open' : 'confirm';
}
