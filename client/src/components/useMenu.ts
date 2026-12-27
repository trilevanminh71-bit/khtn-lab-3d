/**
 * components/useMenu.ts — Bàn phím cho menu thả xuống (role="menu"): mở ra đưa tiêu điểm vào mục đầu, ↑ ↓ Home End để chuyển mục,
 * Esc / Tab / chọn một mục thì đóng và trả tiêu điểm về nút mở menu; bấm ra ngoài thì chỉ đóng.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { focusablesIn } from './ModalShell';

/** Mục kế tiếp khi bấm phím trong menu có count mục; null nếu phím không dùng để chuyển mục */
export function menuIndex(key: string, current: number, count: number): number | null {
  if (count === 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (current + 1) % count;
  if (key === 'ArrowUp') return current <= 0 ? count - 1 : current - 1;
  return null;
}

interface MenuControl {
  open: boolean;
  toggle: () => void;
  /** Đóng menu rồi chạy mục đã chọn (hộp thoại mở sau đó sẽ trả tiêu điểm về nút mở menu) */
  pick: (run: () => void) => void;
  rootRef: RefObject<HTMLDivElement>;
  triggerRef: RefObject<HTMLButtonElement>;
  menuRef: RefObject<HTMLDivElement>;
}

export function useMenu(): MenuControl {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const items = (): HTMLElement[] => (menuRef.current ? focusablesIn(menuRef.current) : []);
    items()[0]?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent): void => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        // Tab: về nút mở menu trước, trình duyệt chuyển tiếp từ đó
        if (e.key === 'Escape') e.preventDefault();
        triggerRef.current?.focus({ preventScroll: true });
        setOpen(false);
        return;
      }
      const list = items();
      const next = menuIndex(e.key, list.indexOf(document.activeElement as HTMLElement), list.length);
      if (next === null) return;
      e.preventDefault();
      list[next].focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return {
    open,
    toggle: () => setOpen((o) => !o),
    pick: (run) => {
      triggerRef.current?.focus({ preventScroll: true });
      setOpen(false);
      run();
    },
    rootRef,
    triggerRef,
    menuRef
  };
}
