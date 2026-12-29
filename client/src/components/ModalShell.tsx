/**
 * components/ModalShell.tsx — Khung hộp thoại dùng chung: nền mờ, tiêu đề, nút đóng, phím Esc, khóa cuộn,
 * hỗ trợ trình đọc màn hình (role="dialog", aria-modal) và bàn phím:
 *  - Ngăn xếp hộp thoại cấp module: khi nhiều hộp thoại chồng nhau, CHỈ hộp trên cùng nhận phím Esc / Tab
 *    (Esc chỉ đóng hộp trên cùng, không đóng cả loạt).
 *  - Khóa cuộn trang nền theo bộ đếm: hộp thoại cuối cùng đóng mới trả lại trạng thái cuộn ban đầu.
 *  - Mở ra: đưa tiêu điểm vào phần tử bấm được đầu tiên (hoặc chính hộp thoại); Tab / Shift+Tab xoay vòng
 *    bên trong hộp trên cùng; đóng lại: trả tiêu điểm về phần tử đã có tiêu điểm trước khi mở.
 *  - useModalKeyboard: đúng các hành vi trên cho hộp thoại có khung riêng (OnboardingTour, SubmissionDrawer).
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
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
  /** Tầng xếp chồng: -1 tour hướng dẫn (dưới mọi hộp), 0 hộp thường, 1 hộp xác nhận */
  level: number;
  card: HTMLElement | null;
}

const modalStack: StackEntry[] = [];
let renderSeq = 0;

/** Đang có ít nhất một ModalShell mở không (khung phụ như Trợ lý AI nhường phím Esc / Tab cho hộp này) */
export function hasOpenModal(): boolean {
  return modalStack.length > 0;
}

/** Hộp thoại đang ở trên cùng: ưu tiên tầng cao hơn (z-index cao hơn), sau đó hộp dựng sau cùng */
function topEntry(): StackEntry | undefined {
  let top: StackEntry | undefined;
  for (const e of modalStack) {
    if (!top || e.level > top.level || (e.level === top.level && e.order > top.order)) top = e;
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

/** Vùng thông báo nổi nằm ngoài hộp thoại nhưng vẫn phải tới được bằng Tab (App.tsx, TeacherApp.tsx) */
const TOAST_REGION = '[data-toast-region]';

/**
 * Phần tử nhận tiêu điểm khi bấm Tab: vòng đi hết các phần tử trong hộp thoại (inCard phần tử đầu) rồi tới nút của thông báo nổi.
 * Trả về chỉ số cần chuyển tới, hoặc null để trình duyệt tự chuyển như bình thường.
 */
export function trapIndex(active: number, inCard: number, total: number, shift: boolean): number | null {
  if (total === 0) return null;
  if (active < 0) return shift ? total - 1 : 0;
  const insideCard = shift ? active > 0 && active < inCard : active < inCard - 1;
  if (insideCard) return null;
  return (active + (shift ? total - 1 : 1)) % total;
}

function focusFirst(card: HTMLElement): void {
  (card.querySelector<HTMLElement>('[data-autofocus]') ?? focusablesIn(card)[0] ?? card).focus({ preventScroll: true });
}

/**
 * Hành vi bàn phím của mọi hộp thoại: khóa cuộn, đưa tiêu điểm vào hộp, giữ Tab trong hộp trên cùng, Esc để đóng, trả tiêu điểm khi đóng.
 * Đầu vào: hàm đóng và tầng xếp chồng (-1 = nằm dưới mọi hộp khác, 0 = thường, 1 = hộp xác nhận). Đầu ra: ref gắn vào khung hộp (tabIndex -1).
 */
export function useModalKeyboard<T extends HTMLElement>(onClose: () => void, level = 0): RefObject<T> {
  // Số thứ tự cấp lúc dựng lần đầu (không đổi suốt vòng đời hộp thoại)
  const [order] = useState(() => ++renderSeq);
  const cardRef = useRef<T>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const entryRef = useRef<StackEntry>({ order, level, card: null });
  entryRef.current.level = level;

  // Đăng kí vào ngăn xếp + khóa cuộn + tiêu điểm ban đầu; gỡ ra và trả tiêu điểm khi đóng
  useEffect(() => {
    const entry = entryRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const card = cardRef.current;
    entry.card = card;
    modalStack.push(entry);
    lockScroll();
    // Chỉ hộp trên cùng lấy tiêu điểm; nội dung đã tự đặt tiêu điểm (autoFocus) thì giữ nguyên
    if (card && topEntry() === entry && !card.contains(document.activeElement)) focusFirst(card);
    return () => {
      const i = modalStack.indexOf(entry);
      if (i >= 0) modalStack.splice(i, 1);
      unlockScroll();
      // Trả tiêu điểm khi nó đang nằm trong hộp vừa đóng (hoặc đã rơi về <body> do hộp bị gỡ khỏi trang)
      const active = document.activeElement;
      const lostFocus = !active || active === document.body || (card !== null && card.contains(active));
      if (!lostFocus) return;
      const below = topEntry()?.card;
      // Còn hộp khác đang mở bên dưới mà chỗ cũ không nằm trong hộp đó → đưa tiêu điểm vào hộp đó
      if (below && !(previous && below.contains(previous))) focusFirst(below);
      else if (previous?.isConnected) previous.focus({ preventScroll: true });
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
      const inCard = focusablesIn(card);
      const items = [...inCard, ...Array.from(document.querySelectorAll<HTMLElement>(TOAST_REGION)).flatMap(focusablesIn)];
      if (!items.length) {
        e.preventDefault();
        card.focus({ preventScroll: true });
        return;
      }
      const active = document.activeElement;
      const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
      // Đang ở phần tử không nằm trong danh sách nhưng vẫn trong hộp (vd. vùng cuộn): để trình duyệt tự chuyển, trừ khi lùi từ chính khung hộp
      if (index < 0 && active instanceof Node && card.contains(active) && !(e.shiftKey && active === card)) return;
      const next = trapIndex(index, inCard.length, items.length, e.shiftKey);
      if (next === null) return;
      e.preventDefault();
      items[next].focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return cardRef;
}

export function ModalShell({ title, onClose, children, wide, footer, icon, onTop, center }: Props) {
  const cardRef = useModalKeyboard<HTMLDivElement>(onClose, onTop ? 1 : 0);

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
          <button className="btn-ghost -my-1 -mr-1.5 min-h-[40px] min-w-[40px] shrink-0 p-1.5" onClick={onClose} aria-label="Đóng" title="Đóng (Esc)">
            <X size={18} />
          </button>
        </header>
        <div className={`flex-1 scroll-pt-4 overflow-y-auto px-4 py-3 ${!footer ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))]' : ''}`}>{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-700 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </div>
  );
}
