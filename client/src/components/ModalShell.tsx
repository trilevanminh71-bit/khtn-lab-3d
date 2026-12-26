/**
 * components/ModalShell.tsx — Khung hộp thoại dùng chung: nền mờ, tiêu đề, nút đóng, phím Esc, khóa cuộn,
 * hỗ trợ trình đọc màn hình (role="dialog", aria-modal) và bàn phím:
 *  - Ngăn xếp hộp thoại cấp module: khi nhiều hộp thoại chồng nhau, CHỈ hộp trên cùng nhận phím Esc / Tab
 *    (Esc chỉ đóng hộp trên cùng, không đóng cả loạt).
 *  - Khóa cuộn trang nền theo bộ đếm: hộp thoại cuối cùng đóng mới trả lại trạng thái cuộn ban đầu.
 *  - Mở ra: đưa tiêu điểm vào phần tử bấm được đầu tiên (hoặc chính hộp thoại); Tab / Shift+Tab xoay vòng
 *    bên trong hộp trên cùng; đóng lại: trả tiêu điểm về phần tử đã có tiêu điểm trước khi mở.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  footer?: ReactNode;
  icon?: ReactNode;
  /** Hộp xác nhận: nằm TRÊN mọi hộp thoại khác (vd. xác nhận bỏ qua Post-test trong Phiếu báo cáo) */
  onTop?: boolean;
  /** Luôn nằm GIỮA màn hình (kể cả điện thoại) thay vì trượt lên từ đáy — dùng cho Pre-test để học sinh dễ thấy */
  center?: boolean;
}

/* ----------------------- Ngăn xếp hộp thoại (module) ----------------------- */
interface StackEntry {
  /** Thứ tự dựng (render): hộp cha dựng trước hộp con nên có số nhỏ hơn, kể cả khi hiệu ứng của con chạy trước */
  order: number;
  onTop: boolean;
}

const modalStack: StackEntry[] = [];
let renderSeq = 0;

/** Đang có ít nhất một ModalShell mở không (khung phụ như Trợ lý AI nhường phím Esc / Tab cho hộp này) */
export function hasOpenModal(): boolean {
  return modalStack.length > 0;
}

/** Hộp thoại đang ở trên cùng: ưu tiên hộp "onTop" (z-index cao hơn), sau đó hộp dựng sau cùng */
function topEntry(): StackEntry | undefined {
  let top: StackEntry | undefined;
  for (const e of modalStack) {
    if (!top || (e.onTop && !top.onTop) || (e.onTop === top.onTop && e.order > top.order)) top = e;
  }
  return top;
}

/* ------------------------ Khóa cuộn có bộ đếm ------------------------ */
let scrollLocks = 0;
let savedOverflow = '';

function lockScroll(): void {
  if (scrollLocks === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockScroll(): void {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = savedOverflow;
}

/* -------------------------- Tiêu điểm bàn phím -------------------------- */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/** Phần tử bấm/nhập được và đang hiển thị bên trong hộp thoại, theo thứ tự Tab */
export function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
}

export function ModalShell({ title, onClose, children, wide, footer, icon, onTop, center }: Props) {
  // Số thứ tự cấp lúc dựng lần đầu (không đổi suốt vòng đời hộp thoại)
  const [order] = useState(() => ++renderSeq);
  const cardRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const entryRef = useRef<StackEntry>({ order, onTop: !!onTop });
  entryRef.current.onTop = !!onTop;

  // Đăng kí vào ngăn xếp + khóa cuộn + tiêu điểm ban đầu; gỡ ra và trả tiêu điểm khi đóng
  useEffect(() => {
    const entry = entryRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalStack.push(entry);
    lockScroll();
    const card = cardRef.current;
    // Chỉ hộp trên cùng lấy tiêu điểm; nội dung đã tự đặt tiêu điểm (autoFocus) thì giữ nguyên
    if (card && topEntry() === entry && !card.contains(document.activeElement)) {
      const first = focusablesIn(card)[0];
      (first ?? card).focus({ preventScroll: true });
    }
    return () => {
      const i = modalStack.indexOf(entry);
      if (i >= 0) modalStack.splice(i, 1);
      unlockScroll();
      // Trả tiêu điểm khi nó đang nằm trong hộp vừa đóng (hoặc đã rơi về <body> do hộp bị gỡ khỏi trang)
      const active = document.activeElement;
      const lostFocus = !active || active === document.body || (card !== null && card.contains(active));
      if (previous && lostFocus && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  // Esc đóng hộp trên cùng; Tab / Shift+Tab xoay vòng trong hộp trên cùng
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (topEntry() !== entryRef.current) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const card = cardRef.current;
      if (!card) return;
      const items = focusablesIn(card);
      if (!items.length) {
        e.preventDefault();
        card.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && card.contains(active);
      if (e.shiftKey && (!inside || active === first || active === card)) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`modal-backdrop fixed inset-0 ${onTop ? 'z-[95]' : 'z-[80]'} flex justify-center bg-black/70 backdrop-blur-sm ${center ? 'items-center p-3' : 'items-end p-0 sm:items-center sm:p-4'}`} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div
        ref={cardRef}
        tabIndex={-1}
        className={`card modal-card flex w-full flex-col overflow-hidden outline-none ${center ? 'max-h-[88vh] max-h-[88dvh] rounded-xl' : 'max-h-[92vh] max-h-[92dvh] rounded-b-none sm:rounded-xl'} ${wide ? 'max-w-5xl' : 'max-w-xl'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center gap-2 border-b border-slate-700 px-4 py-3 max-sm:px-3 max-sm:py-2">
          {icon}
          <h2 className="min-w-0 flex-1 text-base font-bold text-slate-100 max-sm:text-sm max-sm:leading-snug">{title}</h2>
          <button className="btn-ghost min-h-0 p-1.5" onClick={onClose} aria-label="Đóng" title="Đóng (Esc)">
            <X size={18} />
          </button>
        </header>
        <div className={`flex-1 scroll-pt-4 overflow-y-auto px-4 py-3 ${!footer ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))]' : ''}`}>{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-700 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </div>
  );
}
